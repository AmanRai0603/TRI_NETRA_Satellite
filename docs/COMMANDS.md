# Commands

> Generated from `docs/commands.toml` by `python3 tools/trinetra.py docs`; never edited by hand.
> `python3 tools/trinetra.py explain <command>` prints one of these, and `dry-run <command>` says it
> as what would happen and runs nothing (`--dry-run` on `engine.py` and `pipeline.py` too).

| command | what it does |
|---|---|
| [`adcs run`](#adcs-run) | Fly one scenario on one case: the plant, the environment and the POP orbit in Rust, the flight software (C or Rust, or a virtual OBC) behind the byte HAL, then the metrics and their verdicts. |
| [`adcs campaign`](#adcs-campaign) | Monte Carlo and edge campaigns without Python: every run's dispersions drawn as the Python campaign draws them (the same generator, order, distributions and seeds, so run k is the same run), the runs flown on --jobs workers, the store written as `engine.py campaign` writes it, and summary.json (statistics, per-run metrics and draws, the ECSS interpretations). The definitions, cases and scenarios come from the design database when TRINETRA_DESIGN is set, else from the data folder. |
| [`adcs replay`](#adcs-replay) | Replay a link recording (adcs run --record) on an OBC, soft OILS by default, and check that every answer equals the recorded one; the same answers to the same inputs reproduce the recorded verdict. Exit status 1 when an answer differs. |
| [`adcs params`](#adcs-params) | The flight software's parameter blob (adcs-fswcfg/1) for a scenario, as an OBC boots from it. |
| [`adcs size`](#adcs-size) | The demand survey on the case's orbit, then every actuator option sized to it (magnetorquers, fluid loop, RCS, wheels, CMG, VSCMG). |
| [`adcs parity`](#adcs-parity) | Fly the same scenario with two flight-software targets and report the largest difference in attitude and rate; bit-identical is the expected answer for C and Rust, and any difference exits with status 1. |
| [`adcs results`](#adcs-results) | The results store: every run with its provenance, one line each; one run in full; runs kept (pinned) or thinned to their manifest when old; a run as one share file, and back; any read-only question to its SQLite index; the runs another engine or other inputs flew; a fine-pointing run's pointing error budget; a stored run flown again with what changed. |
| [`adcs design`](#adcs-design) | The design's methods a tool asks for, so the tool keeps no relation of its own (docs/S7_INVENTORY.md S7.15): a datasheet catalogue model's derived block (catalogue's method, for tools/catalogue.py), and any method generated into adcs-design or adcs-sim called by its name (the design loop's rules, for tools/pipeline_design.py and pipeline_verify.py; the Floquet certificate, for tools/floquet.py, S7.15b; the case's orbit period, env_case_orbit's caseorbit::dispersed_period, for the tools that size a run by it, S7.19b). |
| [`adcs figures`](#adcs-figures) | A run's figures, the same for an engine run and a MATLAB twin run (both keep manifest.json and channels.csv with the same columns): attitude, disturbance torques, actuators and power, the Sun spin when the run spun up, and with --full the environment, ground track and mode timeline. Drawn by adcs-plot, the one plotting module, as SVG or PDF. |
| [`adcs report`](#adcs-report) | A run's report: what it flew (scenario, case, product, flight software, seed, duration, engine, result id, input fingerprints), every metric against its requirement with the verdict, and every figure of `adcs figures --full`; as HTML with the figures inline (a print stylesheet, so a browser prints it to PDF) and as PDF. |
| [`adcs plot`](#adcs-plot) | Figures described as JSON (panels stacked or in a grid; line, step, scatter, histogram and horizontal-bar series; reference lines, notes, legends; linear or log axes), drawn by adcs-plot. The report tools describe every campaign, comparison, trade and solution figure this way; the schema is in engine/crates/adcs-plot/src/lib.rs. |
| [`adcs oem`](#adcs-oem) | States written as a CCSDS 502.0-B-3 Orbit Ephemeris Message (OEM, keyword-value form, version 3.0), frame ICRF (S13.11, DR-env-012). STATES is a CSV with the header epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms and epochs YYYY-MM-DDThh:mm:ss[.f]; the states are written as given, never rotated. The export comes first; the import and the OPM later. |
| [`orbit_validation.py orbit-validation`](#orbit_validationpy-orbit-validation) | The orbit validation readers (S13.11, P13, DR-vv-010), ported from matlab_sils/pop/06_validation: read_sp3 (an SP3-a/b/c/d file's epochs, ECEF positions in m and velocities in m/s), rtn_project and rtn_stats (a series in the radial, along-track, cross-track triad of the orbit). The command prints what an SP3 file holds. The ITSG metrics and the TLE reader are not ported. |
| [`referents.py referents`](#referentspy-referents) | The referents' ledger (S13.12, TS12-BSK, TS12-OREKIT, VAL; DR-vv-009, DR-vv-010): runs the tests that compare the engine with Basilisk (bsk 2.12.2: four attitude scenarios) and Orekit (orekit-jpype 13.1.9.0: GCRF to ITRF, the forces one at a time, a 7-day orbit, the OEM through its parser) and writes what each measured, its bound and its verdict, with the referents that could not be run and why. |
| [`engine.py build`](#enginepy-build) | Build and test everything that flies: the C flight software, the Rust flight software (host and Cortex-M), the virtual OBC firmware and the Rust engine. |
| [`engine.py run`](#enginepy-run) | Fly scenarios on the engine in parallel (every scenario when none is named). |
| [`engine.py mc`](#enginepy-mc) | A seed sweep of one scenario: the same scenario flown with N sensor-noise seeds. |
| [`engine.py fsw-parity`](#enginepy-fsw-parity) | C against Rust flight software on the same loop, same bytes, scenario by scenario. |
| [`engine.py twin-parity`](#enginepy-twin-parity) | The engine's metrics against the MATLAB twin's, scenario by scenario and metric by metric. |
| [`engine.py vobc`](#enginepy-vobc) | The flight software as a separate process and as Cortex-M4 firmware in QEMU, over adcs-link/1, compared with the in-process builds. |
| [`engine.py dispatch`](#enginepy-dispatch) | The recommended solution's flight configuration for each case, and a mission check of it on the engine. |
| [`engine.py campaign`](#enginepy-campaign) | Every Monte Carlo and edge campaign (or those named) on the engine, with the twin's draws: the same dispersions, bounds, run count and per-run seeds. |
| [`engine.py twosample`](#enginepy-twosample) | Fly the same dispersion draws on the engine and the twin and file a two-sample test per metric for the campaign ledger (S11.10, A2). |
| [`engine.py campaign-ledger`](#enginepy-campaign-ledger) | Rewrite the engine-vs-twin campaign ledger from the stored summaries, without flying anything. |
| [`engine.py oils`](#enginepy-oils) | SILS and soft OILS side by side: the flight software as Cortex-M4F firmware, with exact instruction timing and command latency; every soft-OILS run judged on overruns and on its worst-case latency against the deadline; --cpi flies a CPI sweep. |
| [`engine.py oils-ledger`](#enginepy-oils-ledger) | Rewrite the soft-OILS ledger from the stored runs, without flying anything. |
| [`engine.py solutions`](#enginepy-solutions) | The customer-case solution matrix on the engine: every mission mode x option x seed, with the sized products. |
| [`pipeline.py pipeline`](#pipelinepy-pipeline) | The design loop, node by node: from a customer case to a selected, dispatched, verified ADCS (docs/DESIGN_LOOP.md). |
| [`report.py report`](#reportpy-report) | The results report from the filed runs: figures, verdict tables, the summary and the results documents. It reads; it never flies. |
| [`vv_report.py vv-report`](#vv_reportpy-vv-report) | The downloadable V&V report: the template filled from the filed results, as self-contained HTML and as a PDF. |
| [`pack_matlab.py pack-matlab`](#pack_matlabpy-pack-matlab) | The downloadable MATLAB SILS zip, deterministic (sorted files, fixed timestamps), with its SHA-256 manifest; with --bin, each system's engine and tndb in bin/<system>/ (the release passes all four), so the unpacked twin runs without ADCS_BIN. |
| [`pack_flight.py pack-flight`](#pack_flightpy-pack-flight) | The flight software and Rust engine zip, in the repository's layout so it builds as unpacked. |
| [`gen_fsw_params.py gen-fsw-params`](#gen_fsw_paramspy-gen-fsw-params) | The flight software's parameter and table sources, C and Rust, from their one definition, and the MATLAB twin's decoder of the same adcs-fswcfg/1 blob (asils.fsw.params_decode). --check says which generated file is stale, and changes nothing. |
| [`fsw_stack.py fsw-stack`](#fsw_stackpy-fsw-stack) | The flight software's deepest stack on the Cortex-M4 firmware, from GCC's call graph, against the stack the linker script reserves. Recursion and unbounded frames are refused; a library routine is charged a fixed frame and named. |
| [`design_rows.py design-rows`](#design_rowspy-design-rows) | Every row of the ADCS tree, from the spec package: 734 rows (133 in layer 1, 194 in layer 2, 368 in the subsystem layers, 39 closures), each with its short id, the id its node file carries, its layer, kind, branch and label. Fails when the counts SPEC.md states do not hold or an id repeats. |
| [`groups.py groups`](#groupspy-groups) | The group map (design/groups.toml) against every row of the tree: each row in exactly one of the 20 discipline groups, each group holding the rows it states, each stage inside its group, every override and boundary naming real rows and groups. --row says where one row goes and why. |
| [`tndb.py tndb`](#tndbpy-tndb) | The design files (node, group, release, design database), from design/schema.toml: check a file's format, version and every table; dump it as canonical JSON; print the SQL that makes a kind; write or check the files made from the schema (design/ddl.sql, design/js/tndb_schema.js). An older file is upgraded with a copy kept; a newer one is refused. |
| [`tndb read`](#tndb-read) | The MATLAB twin's inputs from a design database (docs/S7_INVENTORY.md S7.18), printed as one JSON array of {path, body}: every engine input (data/scenarios, products, parts, algorithms, the catalogue, the classes, the stated values, ...) and every case (cases/<id>.csv, its lines under the one header): the same bytes tools/from_design.py exports to matlab_sils/data and matlab_sils/cases, and the engine reads from the database. trinetra.open reads it over system() and jsondecode. |
| [`tndb health`](#tndb-health) | What a design is and how it stands, as JSON, for trinetra.open to show: its id, kind, version, toolbox and the application it needs; its content fingerprint (from_design.py's); its nodes by behaviour and the built-in count by group (tools/health.py's); its groups' releases and its signatures; its inputs by folder, each held to its fingerprint; its cases. |
| [`tndb build-matlab`](#tndb-build-matlab) | Every MATLAB function the twin flies, from a design, in one call (docs/S7_INVENTORY.md S7.18; what trinetra.build runs): the engine's models (every method block an engine target names, with what its code.uses names, in turn; the toolbox compiled in) as +asils/+models, the relations (the design's library and the groups' wiring DIR, each relation once) as +asils/+relations, the flight software's algorithms (the toolbox and the design's fsw/pseudocode 02-09) as +asils/+alg with their identity (alg_id.m: sha256 over their C and Rust translations), and the language's runtime as +asils/+pc; byte for byte what tools/engine_build.py and tools/flight_build.py write into matlab_sils/+asils, by the same translator (trinetra-pcode). Every file is read-only; OUTDIR/index.json names each file's node, its group's release, the revision its text carries and the design text it came from (trinetra.which). Without --groups the relations are not built, and the index says so. |
| [`+trinetra open`](#trinetra-open) | Open a design database for the MATLAB twin and show its health: its version and toolbox, its nodes by behaviour and the built-in count, its groups' releases and signatures, its inputs (each held to its fingerprint) and whether its generated code is built and is this design's. Reads it through the library's command (tndb health, tndb read: JSON over system(), no toolbox). |
| [`+trinetra build`](#trinetra-build) | Generate every MATLAB function the twin flies from the opened design into generated/ beside the user's copy (tndb build-matlab: +asils/+models, +relations, +alg, +pc, read-only, with index.json), and put it on the path ahead of the install's own copies. The groups' wiring is the repository's design/groups when the twin sits in one. |
| [`+trinetra run`](#trinetra-run) | Fly one scenario of the opened design with its generated code: the twin's runner (asils.run) over the design's inputs and code (trinetra.use: the generated folder first on the path, the design's inputs in place of matlab_sils/data and cases, the engine's blob from the same design), and file it in the user's copy, results/<scenario>/: channels, manifest (naming the design it was flown from), rec.mat, the case, its figures and report (adcs figures, adcs report). |
| [`+trinetra campaign`](#trinetra-campaign) | Fly a campaign of the opened design (Monte Carlo or edge cases) with its generated code, as trinetra.run flies a scenario: asils.campaign.run over the design's inputs and code, its runs, summary and figures in results/<campaign>/. A run already filed is not flown again. |
| [`+trinetra which`](#trinetra-which) | Name the node a generated function came from: its node, its group's release, the revision its text carries and the design text it was translated from (generated/index.json); or that it is the runtime, the toolbox or the translator's dispatcher (code). |
| [`convert_2_0.py convert-2-0`](#convert_2_0py-convert-2-0) | The design leaves the repository (docs/PLAN_2_0.md S3): the one conversion of the 1.0.0 design (the seeded and carried node and group files) and the repository's library data (catalogue, KPIs, units, the flight software's algorithms, parameters and IGRF table, the cases, scenarios, campaigns and trades) into the 2.0.0 layout of the shared drive: 21 group folders with their nodes and a baseline release 0.1 each, the cases, and readable copies with Conversion.csv placing every field. Writes a new folder only; the same inputs give the same bytes. |
| [`design_build.py design-build`](#design_buildpy-design-build) | Today's design (docs/PLAN_2_0.md S4): the one database every program reads, built from every group's newest sealed release that passes its checks on the shared drive (or a converted folder). Holds the releases used, every node as released, the wires, the catalogue of outputs, the cases the engine flies line by line and every engine input file, each generated from the design's own blocks and case files; names its toolbox and the application it needs. With --export, writes the same inputs as a data folder for the MATLAB twin and the Python tools. |
| [`health.py health`](#healthpy-health) | The health map of a design for a case (docs/OPERATING_2_0.md §6): every node's health with why (fails, refused, blocked, open, unproven, tight, closes; worst first), rolled up group by group to the ADCS; each closure's answer, its range verdict (closes for the whole range, for part of it, or fails for all of it) and its tornado from the case's edge campaigns; and trace to cause for every closure that does not close; and the built-in count, the nodes whose relation is still compiled code, by group (docs/PLAN_2_0.md S7 lowers it to zero; --built-in prints only that). Every value comes from tools/evaluate.py on the design; nothing here computes one of its own. |
| [`boundary.py boundary`](#boundarypy-boundary) | The database/code boundary (docs/PLAN_2_0.md S7 done-when, docs/CODE_ARCHITECTURE.md §1): every source file of the code is either generated from the design (and says so) or classified in tools/boundary.toml as toolbox, reader, core, runtime, rig, translator, library, application, cli, tools, test or vendored, with no class for a relation or a published model; every classified file but a test is searched for the marks of a relation or a published model (published constants, the shapes of a gravity or drag law, a coefficient table), and a find passes only by an allowance with its reason. A relation still in code is a declared exception with what removes it, printed on every run. |
| [`fsw_firmware.py fsw-firmware`](#fsw_firmwarepy-fsw-firmware) | Hold the virtual OBC's firmware under fsw/build (default obc_qemu.elf and insn_count.so) to its sources and to the parameter-blob layout (fsw/include/adcs_params.h): rebuild what is older, or refuse by name. A firmware older than the blob the engine writes would refuse it as a bad size or CRC. The parity gate calls it before it flies the firmware (--oils), and the tests that fly it refuse by name. |
| [`engine_fresh.py engine-fresh`](#engine_freshpy-engine-fresh) | Hold the engine binary engine/target/release/adcs to its sources: refuse by name, giving the rebuild command, when it is missing or older than a source it is built from (the crates adcs-cli depends on, the flight software's sources, the files the crates include, Cargo.lock; the design reaches it through the generated sources). A stale binary answers with the old code's rules and fails tests with errors that are not the change. The tools that call the binary (engine.py, golden.py, design_call.py, catalogue.py, flight_build.py, oils_gate.py, parity_2_0.py, pointing_budget.py, report_base.py, floquet.py) call it before the first call. |
| [`device_map.py device-map`](#device_mappy-device-map) | Hold the rig's device map (default fsw/devices/example_3u.toml) equal to the HAL header fsw/include/adcs_devices.h, which is the truth (design/decisions/DR-oils-001.toml): every bus, address, chip select, UART and CAN identifier in the map is the header's number. |
| [`oils_gate.py oils-gate`](#oils_gatepy-oils-gate) | The soft-OILS deadline gate: fly the scenarios named in results/oils_deadline_min.json for its duration on the firmware in QEMU with --oils, and fail when a worst-case deadline margin is below its stored minimum, a run overran, or a run was not timed by the instruction-count plugin. With --set, measure and store the minima, recording how. |
| [`parity_2_0.py parity-2-0`](#parity_2_0py-parity-2-0) | The parity gate (docs/PLAN_2_0.md S4): today's design, read alone by the engine (an empty data folder), gives the repository's own inputs, flight parameter table, parameter blobs, stored scenario runs, stored campaign runs and evaluation; optionally soft OILS on QEMU and the MATLAB twin flown from the design's export. |
| [`from_design.py from-design`](#from_designpy-from-design) | The design in the repository (docs/PLAN_2_0.md S4): the repository holds no design data of its own, only the regression copy (tests/regression/design.tndb). Every file the code still reads that is design is generated from it and never edited: the engine's input files and cases (matlab_sils/data, matlab_sils/cases), the flight parameter table (fsw/params/params.toml) and the flight algorithms (fsw/pseudocode/03-09). Tools read the rest of 1.0.0's plan from the design by its 1.0.0 path (from_design.text). |
| [`drive.py drive`](#drivepy-drive) | The shared drive, Trinetra Database (docs/OPERATING_2_0.md §15, docs/PLAN_2_0.md S4): pack zip 1 (the design converted into the 2.0.0 layout: groups with their baseline releases, cases, readable copies, the empty folders with a note each, the guides, START HERE, and MANIFEST.json with every file's size, SHA-256 and MD5), and check a drive's folder, or a listing of it, against that manifest. |
| [`translators.py translators`](#translatorspy-translators) | The translators held to the interpreter (docs/PLAN_2_0.md S5): every package of pseudocode (the relations, the language's self-test, the flight software's algorithms, each group's code) translated to Rust, C and MATLAB, built, and run on every vector the interpreter drew; an exact function (no transcendental) bit for bit, any other within 1e-12 relative. |
| [`engine_build.py engine-build`](#engine_buildpy-engine-build) | The engine build (docs/PLAN_2_0.md S7; docs/S7_INVENTORY.md S7.3-S7.16): the time engine's published models and relations written from the design (time, frames, the field; the atmosphere and space weather, DE440, gravity, the tides, relativity; the disturbance torques, the fast Sun, Moon and shadow, the eclipse fraction; the plant's rate and momentum; the fast orbit's forces and start, the precision orbit's spacecraft force models, force set and sum; the actuators; the sensors and what they see of the sky, the rotors' telemetry, the star tracker and its image chain; the truth plant, the case's orbit and epoch and the plant's state at the start of a run; the device emulators' scaling, from the flight software's drivers; the flight software's parameters, the values of its configuration blob; the power system, the rotors' jitter and the pointing budget; the metrics; the sizing, the catalogue's derive rule and the design loop's rules; the Floquet certificate). Every method block whose code.generate names a target (adcs-sim-core, adcs-pop, adcs-sim, adcs-design), with the modules its code.uses names in turn (env's data tables, env's onboard frames and field, the physics' tables, the toolbox), (a bare name, as the flight algorithms name theirs, beside its user) is translated by the library's translator (tndb translate rust; the JavaScript one when it is not built) into a module of the crate: engine/crates/adcs-sim-core/src/gen (maths from crate::pm, no_std), engine/crates/adcs-pop/src/gen, engine/crates/adcs-sim/src/gen and engine/crates/adcs-design/src/gen (std maths; the sizing's and the set-up's with the translator's dispatcher, which `adcs design call` serves to the tools). The engine's core (step order, recorder, integrators, the file readers) stays code and calls them. It writes, too, the relations crate (S7.16): the design's relations (spec/physics, its lib_spec_physics nodes) and every group's computing rows (design/groups, tools/groupcode.py wire), each relation once (a group's item the library holds word for word is the library's), as one generated crate, engine/crates/adcs-relations (with the translator's dispatcher, its WebAssembly face for the groups' test apps and its tests: the interpreter's vectors of both packages and the nodes' own test vectors), and one MATLAB package, +asils/+relations. `modules` lists what each target takes. |
| [`readers.py readers`](#readerspy-readers) | The readers of published data (the boundary: code reads files' formats and loads published data into the design, never a model of its own). Each reads one format and gives its tables as the pseudocode's data items: igrf13 (IAGA's igrf13coeffs.txt: the epochs and Gauss coefficients), matlab_matrix (the numeric matrices and numbers a MATLAB file assigns: the Octave POP's leap-second, IERS tidal, Kp-ap and default-field tables), matlab_cell (the rows of a MATLAB cell array: the ocean tides' main lines), xys06 (the IAU 2006/2000A series exported from xys06_tables.mat), text_table (refgen's DTM2020 coefficient exports), solfsmy and dtcfile (Space Environment Technologies' JB2008 index files), fes_bin (refgen's FES2004 export), de440_slice (a DAF/SPK kernel's Sun, Earth-Moon barycentre, Earth and Moon records over a span of TDB dates). The developer's revisions (design/revisions_2_0.toml, [[revision.data]]) name the reader, the file and the publication; tools/convert_2_0.py runs it. On the command line it prints what a reader reads from a file. |
| [`flight_build.py flight-build`](#flight_buildpy-flight-build) | The flight build (docs/PLAN_2_0.md S6): the flight software's algorithms written from the design (the flight algorithm blocks, fsw/pseudocode/03-09, with the toolbox 01 and env's published models 02, all but 01 written from the design by tools/from_design.py) by the library's translators (tndb translate; the JavaScript ones when it is not built): C99 into fsw/alg/ and Rust, a module of the no_std flight crate, into fsw-rs/src/alg/; beside them the algorithms' identity (sha256 over those sources, 16 hex), which both build ids end with (`... alg <id>`), and the translators' vector dispatchers for the vector tests (test code, never in an image); and MATLAB into matlab_sils/+asils/+alg/, the flight software the twin flies (outside the identity and the seal, with the identity beside it in alg_id.m). The runtime (the tick, the HAL, the C interface, the parameter blob, the targets) stays code. --design writes from another design's flight algorithm blocks and --out under another folder (a test's). |
| [`flight_build.py flight-seal`](#flight_buildpy-flight-seal) | Seal one target's build of the flight software as a flight image (design/schema.toml formats.flight_image, design-<design version>.<target>.tnfsw): the design it came from (version, content hash), the runtime version (the build id the binary carries), the toolchain, every generated source, the binary and the configuration blob of every scenario (made by the engine from the design), each with its sha256, and the checks made on it. Unsigned: the developer's build. |
| [`flight_build.py flight-verify`](#flight_buildpy-flight-verify) | Reopen a sealed flight image, recheck the hash of every file it holds and of its image, and say whether today's tree is it: the generated sources, the binary in the build folder and (with the engine built) every scenario's blob made again from the design. |
| [`flight_build.py flight-which`](#flight_buildpy-flight-which) | The sealed flight image a result flew: its manifest's fsw.build_id (which ends with the algorithms' identity) against each image's runtime version, the target from fsw.impl (in-process C and Rust: the same sources the engine compiles into itself; QEMU: the firmware, and whether the one the engine loads today is the sealed one). A result flown before the build ids named their algorithms names no image, and is said so. |
| [`flight_parity.py flight-parity`](#flight_paritypy-flight-parity) | The flight build's parity (docs/PLAN_2_0.md S6): the stored campaign summaries and soft-OILS runs of the flight software built from the design against those of the software it replaces, flown with the same commands; it flies nothing. Campaigns and SILS must be identical (1e-12 relative) with the same verdicts; soft OILS must keep every deadline and verdict, its instruction counts and metric differences shown. |
| [`seed_design.py seed-design`](#seed_designpy-seed-design) | Seeds the design files from the spec: a group file for each of the 20 groups, a node file for each of the 734 rows (the 82 the spec seeds with their content, the rest as shells), and the starting design database. Never overwrites; --check seeds into a temporary folder and checks every file. |
| [`version.py version`](#versionpy-version) | One version for the repository: VERSION is the source, and the engine's Cargo workspace, the Rust flight software's Cargo package and the C flight software's build id follow it; the Rust build ids are built from their Cargo version. --check fails on any drift; --set writes a new version everywhere. |
| [`mutation.py mutation`](#mutationpy-mutation) | Mutation testing of the flight software's guidance, control and estimation (fsw-rs/src/guid.rs, ctl.rs, est.rs) with cargo-mutants: each small deliberate fault in turn, and whether the Rust flight software's tests catch it. Writes the kill rate per function and the missed mutants; --check fails under the floor the tool states. |
| [`trace.py trace`](#tracepy-trace) | The requirements traceability matrix: every requirement a case states, what checks it (a flown scenario's metric, the design loop's budget or mode flights, the reference slew's profile) and what the latest stored result says. --check refuses a metric that neither judges nor says why it only reports, a requirement key the case lacks, and a stated requirement nothing checks; it writes nothing. A refusal or a requirement not met that the owner keeps open by name (docs/OPEN_FINDINGS.toml) still reads REFUSED or not met, with the entry beside it, and does not fail --check; an entry that names nothing trace finds (stale) does. |
| [`pointing_budget.py pointing-budget`](#pointing_budgetpy-pointing-budget) | The absolute pointing error budget (SPEC rows gp_0 to gp_5) of each fine-pointing scenario: knowledge and control from the scenario's Monte Carlo campaign where one flew it (its stored summary, by the interpretation the requirement is read by), else from one flight on today's engine, payload alignment from the product, thermal distortion from the case, rotor jitter from the engine, added by their error classes against req.ape (biases linearly, random terms in quadrature, periodic terms at their peak; S13.6, DR-pnt-001), the room req.ape leaves for alignment and thermal, and the RPE row where the case states req.rpe and its window. A term nobody states keeps the budget incomplete and is named with what would state it (DR-pnt-002). |
| [`export_catalogue.py export-catalogue`](#export_cataloguepy-export-catalogue) | The catalogue, scenarios, campaigns and trades from TOML to the JSON the MATLAB twin and the engine read. --check says which JSON has drifted from its TOML, and changes nothing. |
| [`nodes_doc.py nodes-doc`](#nodes_docpy-nodes-doc) | docs/NODES.md and docs/CATALOGUE.md from the node registry and the datasheet catalogue. |
| [`components_doc.py components-doc`](#components_docpy-components-doc) | docs/COMPONENTS.md: every sensor and actuator, the model the SILS flies, and its processing chain. |
| [`catalogue.py catalogue`](#cataloguepy-catalogue) | Re-derive each bought wheel's and CMG's modelling block from its datasheet numbers (never guessed), by the catalogue's method through the engine (adcs design derive), then the catalogue document. --check says which file's block is not what its datasheet gives, and writes nothing. |
| [`verify_nodes.py verify-nodes`](#verify_nodespy-verify-nodes) | Node-by-node verification of the design loop: each decision recomputed from the node's stored inputs, not trusted from its verdict. A failing check the owner keeps open by name (docs/OPEN_FINDINGS.toml) still reads FAIL, with the entry beside it, and does not fail the run; an entry that names no failing check (stale) does. |
| [`open_findings.py open-findings`](#open_findingspy-open-findings) | The open-findings register (docs/OPEN_FINDINGS.toml): the failures the owner has decided to release with, each named exactly by its check and text, with the requirement, the stated and measured values, the diagnosis, the owner, the date and words of the decision and the ways to improve it. Lists the register; --check refuses an entry that is not well formed. trace and verify-nodes read it. |
| [`rescore.py rescore`](#rescorepy-rescore) | Re-judge stored runs against the case files as they are now: a changed requirement changes a verdict, not a trajectory. |
| [`floquet.py floquet`](#floquetpy-floquet) | Floquet multipliers of the coils-only nadir loop: the certificate that the periodic magnetic control is stable. The certificate is ctl's method (ctl_floquet_certificate, docs/S7_INVENTORY.md S7.15b), which the tool asks the engine for: it reads the inputs and writes the answers. |
| [`margins.py margins`](#marginspy-margins) | The gain, phase, modulus and delay margins of each mode's closed loop (detumble, nadir hold, fine hold, slew), axis by axis, from the loop's linearisation with the flight software's gains, its rate filter and its sampling delay (S13.7, T1, DR-ctl-002, the developer's proposal, unsigned). The margins are ctl's method (ctl_margin_loops), which the tool asks the engine for; a mode with no linear loop is refused by name; the magnetic pointing loops are the Floquet certificate's. Reported, never judged or tuned. |
| [`sensitivity.py sensitivity`](#sensitivitypy-sensitivity) | Which dispersions drive each requirement an edge campaign judges, and the corner of the dispersions' box most adverse to it (S13.9, T2 then A9, DR-vv-006, the developer's proposal, unsigned). Morris screening (r trajectories on p levels), the Sobol indices when Morris ranks more than the stated number of factors (flown only with --sobol), and a seeded search within a budget of runs from a sign table, each flown on the campaign's own adverse run; the sample sizes are the design's stated parameters (vv_param_*) and the statistics its method (vv_sensitivity_search). The corners found are stated in the edge campaigns by a design revision, never written by the tool. Reported, never tuned. |
| [`attribution.py attribution`](#attributionpy-attribution) | The failing runs of the Monte Carlo campaigns, attributed (S13.10, S1). Each failing run of a stored campaign is flown again as drawn, once with each dispersion at nominal (its settings dropped, the run's stream and every other draw unmoved) and once with every dispersion at nominal; the named driver of a requirement the run fails is the dispersion whose reset makes it pass, else 'no single driver', or 'fails at nominal' when the nominal run fails it too. A seeded control run (mc_slew_cmg run 1 with its residual dipole forced) is attributed first and must name its forced cause. Reported, never tuned. |
| [`stat_regression.py stat-regression`](#stat_regressionpy-stat-regression) | Statistical regression and convergence of the Monte Carlo campaigns (S13.10, TS10). baseline persists every stored Monte Carlo campaign's per-run values of each judged metric with its percentiles and Clopper-Pearson bounds; check holds the stored campaigns to it by the two-sample Kolmogorov-Smirnov and Anderson-Darling tests at the stated level (a move fails unless declared in the baseline); reduced is the nightly reduced Monte Carlo (the first vv_param_reduced_runs runs of each campaign flown on this engine against the baseline); convergence shows the running 99.73rd percentile against the exact bootstrap interval of the percentile. Every statistic is the design's (vv_statistical_regression). |
| [`credibility.py credibility`](#credibilitypy-credibility) | The credibility of each model the simulator flies (S13.13, T3/A13, DR-vv-007, the developer's proposal, unsigned), in the manner of NASA-STD-7009B: verification, validation, input pedigree, uncertainty and robustness, each a level from 0 to 4 read from the repository's evidence only, the overall level the minimum. No validation above 1 without an independent referent (results/referents.json); a comparison that fails its bound lifts nothing; a level whose evidence file is missing, or whose model names a row the file does not have, is refused by name. Every level is the design's (vv_credibility); which evidence belongs to which model is the tool's stated table (MODELS). --check holds the committed table to the evidence and writes nothing. Flies nothing. |
| [`run_matrix.py run-matrix`](#run_matrixpy-run-matrix) | The whole MATLAB-twin test matrix in GNU Octave on N workers, longest jobs first; campaigns and trades collected at the end. |
| [`twin_refly.py twin-refly`](#twin_reflypy-twin-refly) | The MATLAB twin's stored runs flown again by the twin of today (docs/S7_INVENTORY.md S7.17): every scenario and every campaign the store holds, each staged and then put in place of the old one (never two full copies). Resumable: a run already swapped in or staged is skipped, a run cut short goes on from its checkpoint. status says what is flown, staged, running and left. |
| [`tokens.py tokens`](#tokenspy-tokens) | The token ledger (docs/PLAN_2_0.md "Working economy"): what each piece of work cost, on which model tier, and whether it ran on the tier .claude/model_policy.toml gives its kind of work. report reads this project's Claude Code transcripts: the main session by tier and day, its context size and cold wakes, and every agent; record keeps the agents in the committed ledger, since transcripts go with the container. |
| [`verify_work.py verify-work`](#verify_workpy-verify-work) | A piece of work checked by the files it changed (docs/PLAN_2_0.md "Working economy"): the checks .claude/model_policy.toml [[paths]] gives each changed file, the checks of its kind of work, and the parity gate when the design, a generator or the engine moved. How a light or standard agent's work is proven before anyone reads it. |
| [`fswcfg.py fswcfg`](#fswcfgpy-fswcfg) | Decode and check a flight-software parameter blob (adcs-fswcfg/1) and print every field as JSON. |
| [`trinetra.py explain`](#trinetrapy-explain) | This registry: every command, what it does before it does it; `why` names the command that writes a file; `status` puts the evidence debt first (unconfirmed algorithms, synthetic parts, unselectable catalogue models, engine-twin disagreements, failing design-loop checks); `docs` writes docs/COMMANDS.md. |
| [`carry_over.py carry_over`](#carry_overpy-carry_over) | Carries everything the repository already says into a seeded design folder's node files (docs/RELEASE_PLAN.md P8): the spec's seed content into the nodes' own fields, each physics relation as pseudocode with what it calls and where it runs, the case keys and suppliers of declared values, the KPIs' senses and metrics, the algorithms' parameters, the tree's notes; names the internal layer-3 rows and adds the rows a discipline had no node for, from design/carry.toml. Each item is marked with its origin; a field already written is never replaced; what is still missing is listed in each node (status.gaps) with its owner team. --check seeds and carries into a temporary folder and checks every file and rule. |
| [`check_all.py check-all`](#check_allpy-check-all) | Every check the repository has, one line each with a verdict: the Python tests, the generated files, the C and Rust flight software, the engine, the specification package and the stored design loop; --octave adds the MATLAB twin's suites. |
| [`kit.py kit`](#kitpy-kit) | The tool as a team member gets it: the programs beside exactly the files they read (data, cases, the ephemeris), with VERSION and the first-run documents; --files-only leaves the programs out, for the Python package. |
| [`make_icon.py make-icon`](#make_iconpy-make-icon) | Draw the desktop app's icon (three eyes on an orbit) as PNG, ICO and ICNS; run only to change it. |
| [`macapp.py macapp`](#macapppy-macapp) | The macOS desktop app, TRI-NETRA ADCS.app, from a macOS kit: the app program in Contents/MacOS, the kit's data in Contents/Resources, the icon, Info.plist and PkgInfo. The release workflow signs it and zips it. |
| [`build_wheel.py build-wheel`](#build_wheelpy-build-wheel) | One Python package for every computer: the front end (python/trinetra_adcs), the engine and the desktop app for each system given, and the data; it installs trinetra-adcs and trinetra-adcs-app and compiles nothing. |
| [`adcs-sim scenario-schema`](#adcs-sim-scenario-schema) | The scenario schema for the MATLAB twin: every scenario key the engine reads, with its type, written from the engine's own table so the twin refuses exactly what the engine refuses. |
| [`pcode.py pcode`](#pcodepy-pcode) | Pseudocode v2 (docs/PSEUDOCODE_V2.md): check a file (units, types, every output set, no recursion), run a function in the interpreter, and write or check everything it makes of itself: the language's self-test as a Rust crate and a MATLAB package with test vectors from the interpreter, the flight algorithms (fsw/pseudocode/*.pc) as test vectors for the C and Rust flight software, the MATLAB runtime, and the browser checker page. gen --check also holds the physics (spec/physics/*.pc, whose code tools/engine_build.py writes into adcs-relations) to spec/plan/physics.toml; fixtures runs the seeded, sourced test vectors of the physics rows. |
| [`pages.py pages`](#pagespy-pages) | The offline page: the application as a page (apps/TRI-NETRA.html, the shell; the 1.0 pages TRI-NETRA Files, Node and Group were removed in S8.16b), one HTML file that runs from disk, with SQLite in WebAssembly, the fonts and the component set inside it and nothing loaded from anywhere. check builds it into a scratch folder and refuses a vendored file that is not the pinned one, a page that makes its own controls or styles, and anything that would load from an outside host. |
| [`groupcode.py groupcode`](#groupcodepy-groupcode) | Each group's code, wired from its nodes (docs/RELEASE_PLAN.md P10, docs/GENERATORS.md): wire puts every computing row's pseudocode into a module per group (design/groups/, with shared.pc for what several groups call alike, and a wire file naming each row's function and its own test vectors), from a design folder's design.tndb or from the design as seeded and carried (the test apps that deliver built were removed in S8.16). The code itself is generated from the wiring by tools/engine_build.py gen (engine/crates/adcs-relations and +asils/+relations, folded with the design's relations, each relation once; S7.16) and tested by cargo test -p adcs-relations. |
| [`engine_wasm.py engine-wasm`](#engine_wasmpy-engine-wasm) | The engine in the page (docs/S8_INVENTORY.md S8.14, decision D2): the time engine with the Rust flight software (engine/crates/adcs-web) built for wasm32-unknown-unknown, with the same toolchain as the relations crate's WebAssembly (cargo and rustup's target; a missing target is refused by name); page writes every offline page (tools/pages.py build) with the engine in the shell, apps/TRI-NETRA.html, gzip-compressed and base64-encoded in its place (<script id="tn-engine-wasm">), so the page flies a case of the design it has open from disk, with no installed application. The installed application's copy of the shell keeps the place empty (it flies the native engine). What the page flies is held to the native engine by tests/test_engine_wasm.py (DR-vv-003: a run on another libm). |
| [`done_when.py done-when`](#done_whenpy-done-when) | S8's done-when, line by line (docs/S8_INVENTORY.md S8.15): docs/S8_DONE_WHEN.toml names, for every done-when line of the plan (S8), every workflow W1-W16, every row of bringing data in (section 7), every ease-of-use point (section 8), every workspace (section 4) and every capability step S8.3-S8.14, the tests that drive it installed (through trinetra-app) and as a page (apps/TRI-NETRA.html, file://) and on which data. check refuses, by name, a source line the ledger lacks, a line no source holds, a test that does not exist, a mode with no test and no reason (D2's page refusals name their test), a line on one data alone without why; a line owed is said by name (--strict fails on it). run runs every Python test the ledger names and fails one that is skipped (CI's done-when job). |
| [`group.py group`](#grouppy-group) | The structure of a design folder (structure/ and nodes/, as tools/seed_design.py writes it and the group app changes it), checked from Python: every node in exactly one group with its node file saying the same group, stage, label and state; every edge kept by the group of the node that reads, from a node that exists and is not archived; every author, contract and stage owner about the group's own nodes and people; no structure action left unfinished. The same rules as the group app's own check (design/js/structure.js), written a second time. verify checks every group's latest sealed release (tools/release.py) and that it is still the group's; impact lists who reads a node, across groups. |
| [`evaluate.py evaluate`](#evaluatepy-evaluate) | Every row of the design evaluated for a case, or shown as not computed and why; every KPI closure answered or blocked by name (docs/RELEASE_PLAN.md P13). A row's value is stated by the case (from design.tndb, in SI) or by the design (a stated block's value.number in its output's unit, or value.list), computed by its pseudocode in the interpreter (with the modules it uses) from the rows its inputs name (an element of an array, one output of a supplier's function, in the unit the function takes), or supplied as evidence by the selected design's Monte Carlo; a row computed during a run (its inputs the run's, code.run_inputs) says so; a closure compares its requirement with its evidence or its analysis row in the requirement's sense. |
| [`end_to_end.py end-to-end`](#end_to_endpy-end-to-end) | Both cases through everything from the design database (docs/RELEASE_PLAN.md P13, docs/END_TO_END.md): the design loop and the case's campaigns with every engine run reading its inputs from design.tndb alone (TRINETRA_DESIGN), every number held to the one stored before, every row and closure evaluated, the traceability. |
| [`release_notes.py release-notes`](#release_notespy-release-notes) | The release notes' generated part (docs/RELEASE_PLAN.md P14): every finding the owner keeps open at the release, from docs/OPEN_FINDINGS.toml, and every known gap from docs/ADCS_GAPS.md, written into docs/RELEASE_NOTES.md between its markers. (The 1.0 shipping table, from tools/delivery.py ship, is no longer made: the delivery path was removed in S8.16.) |
| [`manual.py manual`](#manualpy-manual) | The application's manual (design/manual/: the journey of a node, the guides for developers and users, the glossary, the guide to the application and to bringing data in, and the tours in tours.toml) written as design/js/manual.js, which the application opens in place with Help, and the journey diagram as design/manual/journey.svg. --check says whether both are current and holds the rules: every page starts with its one line (the explanation standard), every tour target is in its app, every field, choice and set of checks in the apps has help beside it. |
| [`node_catalog.py node_catalog`](#node_catalogpy-node_catalog) | The node app's catalogue (design/js/node_catalog.js), written from the spec: the units and the quantities each measures, the physics relations, the sources, the evidence metrics and rungs, the provenance and belief words, the tags and every row of the tree with its label, kind, quantity, unit and layer. The node app offers these as its choices, so they are never typed by hand. --check says whether the committed file is current. |
| [`evidence_files.py evidence`](#evidence_filespy-evidence) | The evidence files the closures and the health map read outside the design database, for the cases, as one JSON ({files: {path: JSON}}): the design loop's Monte Carlo and its selection, the campaigns' summaries and the definition of each edge campaign, the metric kinds, and the sensitivity studies. The page computes from this as tools/evaluate.py and tools/health.py do from the same files; the installed app serves the same at /v1/evidence. A file that is not there is not in it. |
| [`evidence_files.py toolbox`](#evidence_filespy-toolbox) | The toolbox's pseudocode (fsw/pseudocode/01_*.pc) as design/js/toolbox.js, which the page carries so that it runs the methods that use it as the tools do. --check says whether the committed file is current. |
| [`release.py release`](#releasepy-release) | Sealed group releases (releases/<group>-<version>.tnrel, as the group app seals them), checked from Python: each file passes tools/tndb.py check and is named for its group and version; every node's fingerprint, body fingerprint and the release's fingerprint are the SHA-256 of what they cover; its nodes are the group's as sealed, each confirmed or unconfirmed with why; a confirmed node was checked by someone other than its author and, when it computes, has a test vector from outside the code; the lead's seal names the version and the fingerprint. The same rules as design/js/release.js, written a second time. |
| [`drive_pack.py drive-pack`](#drive_packpy-drive-pack) | The Drive pack: the application (apps/TRI-NETRA.html, with the engine in WebAssembly) beside the repository's design converted into a 2.0 drive (tools/convert_2_0.py, laid out as tools/drive.py packs it: 21 groups with their baseline releases 0.1, the cases, readable CSVs, guides) and today's design built from it (design.tndb, tools/design_build.py), so the page opens the drive with nothing installed; proposals/ with its NOTE.txt and 3.0.0's guides (docs/OPERATING_3_0.md §15); START HERE.txt and a manifest. Not the example group (its test keys' passphrases are published) and no 1.0 page. --verify checks a Drive folder against the manifest. CI builds it on every push as the trinetra-drive-pack artifact. |
| [`verify_pack.py verify-pack`](#verify_packpy-verify-pack) | The Drive pack's standalone verifier: it ships with the release's drive pack and needs nothing but Python 3 (no repository). It checks a pack folder against its MANIFEST.json: every file present with its size and SHA-256, nothing the rules forbid, nothing else but what the application or Drive writes, and every .tndb a sound SQLite file. tools/drive_pack.py --verify runs the same checks and the design schema's on top. |
| [`golden.py golden write`](#goldenpy-golden-write) | Re-fly the scenarios on the engine (C flight software, the stored seed) and write the golden table: every metric's value and verdict, the algorithms each run names, the toolchain fingerprint and a relative tolerance per metric. A tolerance already in the table is kept. |
| [`golden.py golden check`](#goldenpy-golden-check) | Re-fly the scenarios and compare with results/golden.json: bit for bit when the toolchain fingerprint is the table's, otherwise each metric within its relative tolerance; a verdict or the algorithms named never has a tolerance. A difference names the scenario, the metric, the stored value and the new one; exit 1 on any. |
| [`example_group.py example-group`](#example_grouppy-example-group) | The example group (docs/S8_INVENTORY.md D5): the small drive in tests/fixtures/example_group/ that CI drives the editing workflows on, cut from the converted design: one branch (the group fdir with its frame, mount and three nodes with methods), the flight software's parameter-table block, the case ais_3u, a baseline release sealed by tools/convert_2_0.py, and three TEST keys (an owner, a node engineer, a second person) registered as member keys, their passphrases in the fixture's README. gen writes it, check says whether the committed folder is what gen would make, keys makes the keys that are missing. |

## adcs run

Fly one scenario on one case: the plant, the environment and the POP orbit in Rust, the flight software (C or Rust, or a virtual OBC) behind the byte HAL, then the metrics and their verdicts.

    adcs run <scenario> [--case F] [--fsw c|rust|obc-posix|qemu|...] [--seed N] [--out DIR] [--set k=v]... [--oils] [--record FILE] [--quiet]

**Steps**

1. check the scenario id, the case and every --set (refused by name, never guessed)
2. build the configuration: case + scenario + product, the flight-software parameters
3. fly the closed loop for the scenario's duration
4. derive the metrics and judge them against the case's requirements
5. keep the case and scenario files it flew, once each by fingerprint, in the store's inputs/
6. write channels.csv, then manifest.json with the run's provenance (engine source, case, scenario and product fingerprints)
7. apply the store's retention when the run went into the store (a kit: time series older than 30 days, pinned runs aside; TRINETRA_RETENTION_DAYS)

- **Reads:** `matlab_sils/data/scenarios/<scenario>.json`; `matlab_sils/cases/<case>.csv`; `matlab_sils/data/products, parts, algorithms`; `matlab_sils/pop/.../de440s.bsp`
- **Writes:** `matlab_sils/store/results_engine/<scenario>/ (or --out): channels.csv, manifest.json`; `matlab_sils/store/inputs/ (or <out>/inputs/)`
- **Starts:** nothing
- **Checks:** the scenario id, the case keys and every --set exist and are in range (refused by name, never guessed); the metrics against the case's requirements
- **Undo:** Delete the run folder it wrote (the store's index forgets it at the next `adcs results list`); the inputs it kept by fingerprint are shared and harmless to leave.
- **Code:** `engine/crates/adcs-cli/`

## adcs campaign

Monte Carlo and edge campaigns without Python: every run's dispersions drawn as the Python campaign draws them (the same generator, order, distributions and seeds, so run k is the same run), the runs flown on --jobs workers, the store written as `engine.py campaign` writes it, and summary.json (statistics, per-run metrics and draws, the ECSS interpretations). The definitions, cases and scenarios come from the design database when TRINETRA_DESIGN is set, else from the data folder.

    adcs campaign [id ...] [--fsw c|rust] [--jobs N] [--runs N] [--out DIR] [--keep-runs] [--draws-only]

**Steps**

1. read every campaign, its case and its scenario (the design database or the data folder); refuse a stream two campaigns share, a flight shorter than a requirement it judges, an edge campaign whose run count is not its dispersions' and corners'
2. draw each run's dispersions (the realisable inertia and the Kp to ap table are the design's)
3. fly each run (`adcs run`'s flight: in-process; the C flight software, which keeps its state in statics, one process a run when --jobs is above 1)
4. keep each run's manifest and interp.csv, in place of channels.csv
5. summarise: per-metric statistics, the reliability a claim shows (kpistats' kpi_cp_lower), the ECSS interpretations over the metric windows (kpistats' kpi_window, kpi_statistic)
6. write summary.json; keep run_0001 and every failing run, remove the other runs' folders

- **Reads:** `matlab_sils/data/campaigns/<id>.json (or the design database)`; `matlab_sils/cases/<case>.csv`; `matlab_sils/data/scenarios/<scenario>.json`; as `adcs run`
- **Writes:** `matlab_sils/store/results_engine/campaigns/<id>/ (or --out): summary.json, run_NNNN/manifest.json, interp.csv`; `matlab_sils/store/inputs/`
- **Starts:** adcs run
- **Checks:** a dispersion whose distribution is not stated sensibly, a campaign short of its requirement, a stream shared with another campaign: refused by name before any run is flown; engine/crates/adcs-campaign and tests/test_engine_campaign_rs.py (the draws and the summary equal the Python campaign's, field by field)
- **Undo:** Delete the campaign folders it wrote (--out, or <store>/results_engine/campaigns/<id>); the inputs it kept by fingerprint are shared and harmless to leave.
- **Code:** `engine/crates/adcs-cli/`

## adcs replay

Replay a link recording (adcs run --record) on an OBC, soft OILS by default, and check that every answer equals the recorded one; the same answers to the same inputs reproduce the recorded verdict. Exit status 1 when an answer differs.

    adcs replay <recording> [--fsw qemu|qemu-rs|obc-posix|...]

**Steps**

1. read the recording (adcs-rec/1: every frame of the link, both ways, with its wall time, and the recorded run's verdict)
2. start the OBC and send it each recorded engine frame
3. compare each answer with the recorded one (an OUT without its timing trailer, a CONFIG ACK by its code)
4. print the frames, the differences and the recorded verdict

- **Reads:** the recording
- **Writes:** nothing
- **Starts:** qemu-system-arm (or the OBC process the --fsw names)
- **Checks:** tests/test_record_replay.py: a recording of a short soft-OILS scenario replays with no difference and its verdict; one with an altered answer is not reproduced
- **Undo:** It writes nothing.
- **Code:** `engine/crates/adcs-cli/`

## adcs params

The flight software's parameter blob (adcs-fswcfg/1) for a scenario, as an OBC boots from it.

    adcs params <scenario> [--case F] [--set k=v]... --out blob.bin

**Steps**

1. build the configuration as `adcs run` does
2. encode the parameters with their CRC-32

- **Reads:** the scenario, the case, the product
- **Writes:** the --out file
- **Starts:** nothing
- **Checks:** the scenario, case and product exist; the blob's CRC-32
- **Undo:** Delete the --out file.
- **Code:** `engine/crates/adcs-cli/`

## adcs size

The demand survey on the case's orbit, then every actuator option sized to it (magnetorquers, fluid loop, RCS, wheels, CMG, VSCMG).

    adcs size <case> [--knobs k.json] [--out DIR]

**Steps**

1. check the case id
2. fly the one-orbit survey to find the disturbance torque and momentum demand
3. size every option with the knobs, pick bought wheels and CMGs from the datasheet catalogue
4. write the sized parts, products and the summary

- **Reads:** `matlab_sils/cases/<case>.csv`; `matlab_sils/data/catalogue, parts, families.json`
- **Writes:** `matlab_sils/store/design/<case>/sized/ (or --out): parts/, products/, sizing.json`
- **Starts:** nothing
- **Checks:** the case id; every bought part against the datasheet catalogue
- **Undo:** Delete the sized/ folder it wrote.
- **Code:** `engine/crates/adcs-cli/`

## adcs parity

Fly the same scenario with two flight-software targets and report the largest difference in attitude and rate; bit-identical is the expected answer for C and Rust, and any difference exits with status 1.

    adcs parity <scenario> [--fsw A --against B] [--set k=v]...

**Steps**

1. fly the loop with target A
2. fly it with target B
3. compare every recorded step

- **Reads:** as `adcs run`
- **Writes:** nothing
- **Starts:** the virtual OBC or QEMU, when a target names one
- **Checks:** the two flight-software targets give the same attitude and rate within the stated tolerance
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `engine/crates/adcs-cli/`

## adcs results

The results store: every run with its provenance, one line each; one run in full; runs kept (pinned) or thinned to their manifest when old; a run as one share file, and back; any read-only question to its SQLite index; the runs another engine or other inputs flew; a fine-pointing run's pointing error budget; a stored run flown again with what changed.

    adcs results list [DIR] | show <run> | pin|unpin <run> | thin --older-than DAYS [DIR] [--dry-run] | export <run> --out F.trinetra | import F.trinetra --out DIR | query --sql SELECT [DIR] | stale [DIR] | budget <run> [--flown ID] [--knowledge ID] [--jitter ID] [--rpe ID] [--flown-deg DEG] [--knowledge-deg DEG] | refly <run> [--out DIR] [--fsw T]

**Steps**

1. list: find every manifest.json (adcs-rec/1) under the folder, reading only those new or changed since its index (.adcs-index.sqlite), then bring the index to exactly what is there
2. show: print the run's provenance and requirement metrics and the command that flies it again, from the inputs it kept
3. pin: mark a run to keep; thin: remove the bulk (channels.csv, the twin's rec.mat and run_*.mat) of unpinned runs older than DAYS, keeping every manifest
4. export: write README, manifest, channels and the kept inputs into one zip
5. import: check every entry's name and checksum, then write them into the folder
6. query: bring the index up to date, then run one read-only SQL statement on its runs and metrics tables
7. stale: compare every run's engine source, case, scenario and product fingerprints, and the design it flew (when one was in use), with today's and name what differs; exit 1 when any run is stale
8. budget: read the run's metrics (or a campaign's flown APE and AKE, --flown-deg and --knowledge-deg), its case and its product, and print its pointing error budget as pnt's methods give it (the terms gp_0 to gp_4 and their error classes, the total by the classes: biases linearly, random terms in quadrature, periodic terms at their peak, the room req.ape leaves for alignment and thermal, the verdict, every term not stated named with what would state it, a rotor part that states no imbalance among them, and the RPE row: the case's req.rpe over its window meta.window.req.rpe against the metric --rpe) as JSON
9. refly: fly the run again from its kept inputs into <store>/refly/<run> and print every metric stored against now

- **Reads:** `matlab_sils/store/results_engine/ (or DIR)`; the case, scenario and product files the runs name (stale, budget); the run's kept inputs (refly)
- **Writes:** `list, query, stale: <folder>/.adcs-index.sqlite; pin: <run>/PINNED; thin: removes the bulk files; export: the .trinetra file; import: the folder; refly: <store>/refly/<run>/ (or --out)`
- **Starts:** nothing
- **Checks:** each stored run's provenance against the engine and inputs that made it (stale when they changed)
- **Undo:** list/query/stale: nothing (the index is rebuilt from the runs). pin: delete <run>/PINNED. thin: a thinned time series is gone; fly the run again.
- **Code:** `engine/crates/adcs-cli/`

## adcs design

The design's methods a tool asks for, so the tool keeps no relation of its own (docs/S7_INVENTORY.md S7.15): a datasheet catalogue model's derived block (catalogue's method, for tools/catalogue.py), and any method generated into adcs-design or adcs-sim called by its name (the design loop's rules, for tools/pipeline_design.py and pipeline_verify.py; the Floquet certificate, for tools/floquet.py, S7.15b; the case's orbit period, env_case_orbit's caseorbit::dispersed_period, for the tools that size a run by it, S7.19b).

    adcs design derive FILE... | call MODULE::FUNCTION

**Steps**

1. derive: read each datasheet file (adcs-datasheet/1) and the numbers its supply and dimensions name, run catalogue_datasheet_derive's method, print one JSON line a file: selectable, what it misses, the derived block, what was assumed and the rule's constants
2. call: read the method's inputs from stdin as numbers (a buffer its length, then its elements), call it through the translator's dispatcher, print its outputs and its changed inputs one a line, exactly (shortest round trip)

- **Reads:** the datasheet files named (derive); stdin (call)
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** derive: a file that is not a datasheet is refused by name; call: a method the sizing does not carry, or the wrong count of inputs, is refused by name
- **Undo:** Nothing: it only prints.
- **Code:** `engine/crates/adcs-cli/`

## adcs figures

A run's figures, the same for an engine run and a MATLAB twin run (both keep manifest.json and channels.csv with the same columns): attitude, disturbance torques, actuators and power, the Sun spin when the run spun up, and with --full the environment, ground track and mode timeline. Drawn by adcs-plot, the one plotting module, as SVG or PDF.

    adcs figures RUN_DIR --out DIR [--format svg|pdf] [--full] [--prefix P]

**Steps**

1. read the run's manifest.json and channels.csv (a thinned run is refused with how to fly it again)
2. build each figure, with the case's requirement lines from the manifest's metrics
3. thin long series to the smallest and largest sample per pixel column
4. write <prefix>_<n>_<name>.svg (or .pdf) into DIR and print each file

- **Reads:** `RUN_DIR/manifest.json`; `RUN_DIR/channels.csv`
- **Writes:** `DIR/<prefix>_<n>_<name>.svg|pdf (prefix: the run folder's name)`
- **Starts:** nothing
- **Checks:** the run folder holds manifest.json and channels.csv (a thinned run is refused with `adcs results refly`); every figure is well-formed SVG or PDF
- **Undo:** Delete the files it wrote into DIR; the run is only read.
- **Code:** `engine/crates/adcs-cli/`

## adcs report

A run's report: what it flew (scenario, case, product, flight software, seed, duration, engine, result id, input fingerprints), every metric against its requirement with the verdict, and every figure of `adcs figures --full`; as HTML with the figures inline (a print stylesheet, so a browser prints it to PDF) and as PDF.

    adcs report RUN_DIR [--out DIR]

**Steps**

1. read the run as `adcs figures` does
2. draw the full figure set
3. write report.html (figures inline as SVG) and report.pdf (a page of provenance and verdicts, then a page per figure)

- **Reads:** `RUN_DIR/manifest.json`; `RUN_DIR/channels.csv`
- **Writes:** `DIR (default RUN_DIR)/report.html`; `DIR (default RUN_DIR)/report.pdf`
- **Starts:** nothing
- **Checks:** as for figures; the verdict table is the manifest's own metrics, nothing recomputed
- **Undo:** Delete report.html and report.pdf from the run folder (or --out); the run is only read.
- **Code:** `engine/crates/adcs-cli/`

## adcs plot

Figures described as JSON (panels stacked or in a grid; line, step, scatter, histogram and horizontal-bar series; reference lines, notes, legends; linear or log axes), drawn by adcs-plot. The report tools describe every campaign, comparison, trade and solution figure this way; the schema is in engine/crates/adcs-plot/src/lib.rs.

    adcs plot SPEC.json --out FILE.svg|FILE.pdf

**Steps**

1. read the description; an unknown kind, scale or layout is refused by name
2. lay out the panels, ticks and series
3. write one SVG (several figures: FILE_1.svg, FILE_2.svg, ...) or one PDF with a page per figure

- **Reads:** `SPEC.json`
- **Writes:** the --out file
- **Starts:** nothing
- **Checks:** the JSON description: every kind, scale, layout, limit and grid named and valid (anything else refused with exit 2, by name)
- **Undo:** Delete the --out file(s).
- **Code:** `engine/crates/adcs-cli/`

## adcs oem

States written as a CCSDS 502.0-B-3 Orbit Ephemeris Message (OEM, keyword-value form, version 3.0), frame ICRF (S13.11, DR-env-012). STATES is a CSV with the header epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms and epochs YYYY-MM-DDThh:mm:ss[.f]; the states are written as given, never rotated. The export comes first; the import and the OPM later.

    adcs oem STATES.csv --out FILE.oem --creation-date EPOCH --object-id ID --time-system UTC [--originator O] [--object-name N] [--center EARTH] [--frame ICRF]

**Steps**

1. read the states; a header that does not name the units, a short line or a value that is not a number is refused
2. check the frame (ICRF only), the time system (the standard's names), the epochs (the standard's form, strictly increasing) and that every state is finite
3. write the message: header, one META block with START_TIME and STOP_TIME the first and last epochs, one line per state

- **Reads:** `STATES.csv`
- **Writes:** the --out file
- **Starts:** nothing
- **Checks:** a frame other than ICRF, a time system the standard does not name, epochs that do not increase, a state that is not finite: refused with exit 2, by name, and nothing is written (engine/crates/adcs-pop/tests/oem.rs; tests/test_oem.py reads the file back with a hand-written reader and with the oem package)
- **Undo:** Delete the --out file.
- **Code:** `engine/crates/adcs-cli/`

## orbit_validation.py orbit-validation

The orbit validation readers (S13.11, P13, DR-vv-010), ported from matlab_sils/pop/06_validation: read_sp3 (an SP3-a/b/c/d file's epochs, ECEF positions in m and velocities in m/s), rtn_project and rtn_stats (a series in the radial, along-track, cross-track triad of the orbit). The command prints what an SP3 file holds. The ITSG metrics and the TLE reader are not ported.

    python3 tools/orbit_validation.py sp3 FILE [SAT]

**Steps**

1. read the file; one that is not SP3, whose header epoch count the data does not keep, with no EOF, with epochs that do not increase, or with several satellites when none is named, is refused
2. print the satellite, its epochs and ECEF positions

- **Reads:** FILE (SP3)
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** tests/test_orbit_validation.py: the printed digits of an SP3-c file, the sp3 package (1.1.1) as the independent parser, the textbook rotation for the RTN triad
- **Undo:** It writes nothing.
- **Code:** `tools/orbit_validation.py`

## referents.py referents

The referents' ledger (S13.12, TS12-BSK, TS12-OREKIT, VAL; DR-vv-009, DR-vv-010): runs the tests that compare the engine with Basilisk (bsk 2.12.2: four attitude scenarios) and Orekit (orekit-jpype 13.1.9.0: GCRF to ITRF, the forces one at a time, a 7-day orbit, the OEM through its parser) and writes what each measured, its bound and its verdict, with the referents that could not be run and why.

    python3 tools/referents.py

**Steps**

1. run cargo test --release on engine/crates/adcs-sim-core/tests/basilisk_reference.rs and engine/crates/adcs-pop/tests/orekit_reference.rs with their printed lines
2. run tests/test_referents.py's OEM-through-Orekit test
3. write each test's verdict (its outcome; an expected failure is named as a finding) and its printed line, and the blocked referents

- **Reads:** `tests/data/basilisk_reference.txt`; `tests/data/orekit_reference.txt`
- **Writes:** `results/referents.json`; `results/REFERENTS.md`
- **Starts:** cargo test; python3 -m unittest test_referents
- **Checks:** the comparisons are the tests themselves; tests/test_referents.py holds each committed fixture to what its package writes today (python3 tests/data/basilisk_reference_make.py --check, tests/data/orekit_reference_make.py --check)
- **Undo:** git checkout results/referents.json results/REFERENTS.md
- **Code:** `tools/referents.py`

## engine.py build

Build and test everything that flies: the C flight software, the Rust flight software (host and Cortex-M), the virtual OBC firmware and the Rust engine.

    python3 tools/engine.py build

**Steps**

1. make clean, make test and make check in fsw/ (the C flight software's checks)
2. cargo test the Rust flight software
3. build its C-ABI library for the host and for thumbv7em-none-eabihf
4. make obc: the virtual OBC firmware (process and QEMU) and the instruction plugin
5. cargo test and cargo build --release the engine

- **Reads:** `fsw/, fsw-rs/, engine/`
- **Writes:** `fsw/build/, fsw-rs/target/, engine/target/`
- **Starts:** make; gcc; arm-none-eabi-gcc; cargo
- **Checks:** every build with warnings as errors; the flight software's tests
- **Undo:** Delete the build folders (fsw/build/, fsw-rs/target/, engine/target/); nothing else changes.
- **Code:** `tools/engine.py`

## engine.py run

Fly scenarios on the engine in parallel (every scenario when none is named).

    python3 tools/engine.py run [scenario ...] [--fsw c|rust] [--jobs N] [--seed S]

**Steps**

1. one `adcs run` per scenario, on --jobs processes
2. print each run's verdicts

- **Reads:** `matlab_sils/data/scenarios/`
- **Writes:** `matlab_sils/store/results_engine/<scenario>/`
- **Starts:** adcs run
- **Checks:** as `adcs run`, for each scenario
- **Undo:** Delete the run folder it wrote (the store's index forgets it at the next `adcs results list`); the inputs it kept by fingerprint are shared and harmless to leave.
- **Code:** `tools/engine.py`

## engine.py mc

A seed sweep of one scenario: the same scenario flown with N sensor-noise seeds.

    python3 tools/engine.py mc <scenario> --seeds N [--fsw c|rust] [--jobs N]

**Steps**

1. one `adcs run` per seed
2. summarise every metric over the seeds

- **Reads:** the scenario and its case
- **Writes:** `matlab_sils/store/results_engine/mc_<scenario>/summary.json`
- **Starts:** adcs run
- **Checks:** the seed sweep's spread against the scenario's requirements
- **Undo:** Delete matlab_sils/store/results_engine/mc_<scenario>/.
- **Code:** `tools/engine.py`

## engine.py fsw-parity

C against Rust flight software on the same loop, same bytes, scenario by scenario.

    python3 tools/engine.py fsw-parity [scenario ...] [--duration S]

**Steps**

1. fly each scenario with the C and the Rust flight software (`adcs parity`)
2. print the largest differences

- **Reads:** the scenarios
- **Writes:** nothing
- **Starts:** adcs parity
- **Checks:** the C and Rust flight software give the same numbers, bit for bit where stated
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `tools/engine.py`

## engine.py twin-parity

The engine's metrics against the MATLAB twin's, scenario by scenario and metric by metric.

    python3 tools/engine.py twin-parity

**Steps**

1. read each scenario's engine and twin manifests and pair their metrics
2. tabulate verdict agreement and ratios, and write the ledger

- **Reads:** `matlab_sils/store/results_engine/`; `matlab_sils/store/results/`
- **Writes:** `results/ENGINE_PARITY.md`; `results/engine_parity.json`
- **Starts:** nothing
- **Checks:** the engine's metrics against the MATLAB twin's, within each metric's tolerance
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/engine.py`

## engine.py vobc

The flight software as a separate process and as Cortex-M4 firmware in QEMU, over adcs-link/1, compared with the in-process builds.

    python3 tools/engine.py vobc [scenario ...] [--duration S]

**Steps**

1. build the virtual OBC firmware (make obc)
2. fly each scenario in-process and on each virtual OBC with `adcs parity`, which compares the trajectories
3. write results/VIRTUAL_OBC.md

- **Reads:** the scenarios; `fsw/build/ (the OBC firmware)`
- **Writes:** `results/VIRTUAL_OBC.md`
- **Starts:** adcs parity; qemu-system-arm
- **Checks:** the flight software as a process and as QEMU firmware against the in-process run
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/engine.py`

## engine.py dispatch

The recommended solution's flight configuration for each case, and a mission check of it on the engine.

    python3 tools/engine.py dispatch [case ...]

**Steps**

1. read the case's recommended solution
2. write the mission scenario, the parameter blob and its decoded JSON
3. fly the mission with C and with Rust, and write the check and the build notes

- **Reads:** `matlab_sils/store/pipeline/<case>/`
- **Writes:** `dist/dispatch/<case>/<family>/fsw/`
- **Starts:** adcs params; adcs run
- **Checks:** the dispatched configuration flies its mission on the engine
- **Undo:** Delete dist/dispatch/<case>/.
- **Code:** `tools/engine.py`

## engine.py campaign

Every Monte Carlo and edge campaign (or those named) on the engine, with the twin's draws: the same dispersions, bounds, run count and per-run seeds.

    python3 tools/engine.py campaign [campaign ...] [--fsw c|rust] [--jobs N] [--runs N] [--reuse] [--keep-runs] [--rust]

**Steps**

1. draw each run's dispersions (the Kp -> ap table included)
2. one `adcs run` per run
3. summarise the campaign
4. rewrite the engine-vs-twin campaign ledger

- **Reads:** `matlab_sils/data/campaigns/`; `matlab_sils/store/results/<campaign>/summary.json (the twin)`
- **Writes:** `matlab_sils/store/results_engine/campaigns/<campaign>/`; `results/ENGINE_CAMPAIGNS.md`; `results/engine_campaigns.json`
- **Starts:** adcs run
- **Checks:** each campaign's statistics against the twin's
- **Undo:** Delete the campaign folders it wrote; It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/engine.py`

## engine.py twosample

Fly the same dispersion draws on the engine and the twin and file a two-sample test per metric for the campaign ledger (S11.10, A2).

    python3 tools/engine.py twosample <campaign> [--draws 100] [--jobs N] [--duration-s S] [--out FILE]

**Steps**

1. draw the campaign's dispersions once (draws.json)
2. fly every draw on the engine
3. fly the same draws on the twin
4. compare the two samples per metric and write the result

- **Reads:** the campaign's definition; `the design (tests/regression/design.tndb)`
- **Writes:** `results/engine_twosample.json`
- **Starts:** `engine/target/release/adcs`; `octave (matlab_sils/tools/run_draws.m)`
- **Checks:** both sides flew every draw; fewer than 100 draws is labelled not a result
- **Undo:** It writes a generated file only: `git checkout -- results/engine_twosample.json` puts back the committed one.
- **Code:** `tools/engine.py`

## engine.py campaign-ledger

Rewrite the engine-vs-twin campaign ledger from the stored summaries, without flying anything.

    python3 tools/engine.py campaign-ledger

**Steps**

1. read every campaign summary, engine and twin
2. write the ledger

- **Reads:** `matlab_sils/store/results_engine/campaigns/`; `matlab_sils/store/results/`
- **Writes:** `results/ENGINE_CAMPAIGNS.md`; `results/engine_campaigns.json`
- **Starts:** nothing
- **Checks:** the stored summaries are complete
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/engine.py`

## engine.py oils

SILS and soft OILS side by side: the flight software as Cortex-M4F firmware, with exact instruction timing and command latency; every soft-OILS run judged on overruns and on its worst-case latency against the deadline; --cpi flies a CPI sweep.

    python3 tools/engine.py oils [scenario ...] [--fsw qemu|qemu-rs] [--duration S] [--cpi C ...] [--jobs N]

**Steps**

1. build the virtual OBC firmware (make obc)
2. fly each scenario in SILS and with --oils on QEMU (and at each --cpi)
3. tabulate latency, CPU load, the worst-case deadline margin, the sweep and the metric differences

- **Reads:** the scenarios; `fsw/build/ (the firmware)`
- **Writes:** `matlab_sils/store/results_engine/soft_oils/`; `results/SOFT_OILS.md`; `results/soft_oils.json`
- **Starts:** adcs run --oils; qemu-system-arm
- **Checks:** every tick within its deadline; soft OILS against SILS
- **Undo:** Delete matlab_sils/store/results_engine/soft_oils/; It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/engine.py`

## engine.py oils-ledger

Rewrite the soft-OILS ledger from the stored runs, without flying anything.

    python3 tools/engine.py oils-ledger

**Steps**

1. read the stored SILS and OILS runs
2. write the ledger

- **Reads:** `matlab_sils/store/results_engine/soft_oils/`
- **Writes:** `results/SOFT_OILS.md`; `results/soft_oils.json`
- **Starts:** nothing
- **Checks:** the stored runs are complete
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/engine.py`

## engine.py solutions

The customer-case solution matrix on the engine: every mission mode x option x seed, with the sized products.

    python3 tools/engine.py solutions [case ...] [--seeds 1,2] [--fsw c|rust] [--jobs N]

**Steps**

1. write each case's mode x option scenarios
2. fly every mode, option and seed
3. tabulate feasibility and budgets

- **Reads:** `matlab_sils/cases/`; `matlab_sils/data/modes/`
- **Writes:** `matlab_sils/store/solutions_engine/`; `results/ENGINE_SOLUTIONS.md`
- **Starts:** adcs size; adcs run
- **Checks:** every mode and option flown, judged against the case
- **Undo:** Delete matlab_sils/store/solutions_engine/; It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/engine.py`

## pipeline.py pipeline

The design loop, node by node: from a customer case to a selected, dispatched, verified ADCS (docs/DESIGN_LOOP.md).

    python3 tools/pipeline.py [case ...] [--seeds 1,2] [--max-iter 5] [--jobs N] [--mc-runs 12] [--no-oils]

**Steps**

1. size: the demand survey and every option sized
2. matrix: every mode x option x seed flown with the sized products
3. assess: each failing requirement classed (performance, knowledge, power, propellant)
4. select: the lightest solution family (then power, then volume) that passes every mode within the mass and volume budget
5. converge: resize or upgrade what failed, and repeat from size until nothing is left to change
6. faults: each solution family's mission flown once per single fault its hardware can carry; select counts the faults it does not survive
7. dispatch: the selected family's flight configuration, checked with C and Rust
8. mc: a Monte Carlo of the dispatched mission
9. robust: a requirement the Monte Carlo breaks sends the loop back to size with more margin
10. family_missions: every solution family's mission flown (SILS C and Rust, and a Monte Carlo)
11. certify: the Floquet certificate of each magnetic pointing law
12. soft_oils: the dispatched mission on the Cortex-M4F firmware (unless --no-oils)
13. ledger: the design ledger and its JSON

- **Reads:** `matlab_sils/cases/<case>.csv`; `matlab_sils/data/`
- **Writes:** `matlab_sils/store/pipeline/<case>/<node>.json`; `dist/dispatch/<case>/`
- **Starts:** adcs size; adcs run; adcs params; adcs design call; qemu-system-arm
- **Checks:** each node's inputs, outputs and rules (matlab_sils/data/pipeline/nodes.json); each decision recomputable; converge, robust and the spare ring are the design's rules (design_loop_*, design/looprules.pc), asked through the engine
- **Undo:** Delete matlab_sils/store/pipeline/<case>/ and dist/dispatch/<case>/.
- **Code:** `tools/pipeline.py`

## report.py report

The results report from the filed runs: figures, verdict tables, the summary and the results documents. It reads; it never flies.

    python3 tools/report.py

**Steps**

1. read every filed run, campaign and trade
2. draw each run's figures with `adcs figures`, and each campaign, comparison, trade and solution figure from its JSON description with `adcs plot` (SVG)
3. write the page, the summary and the documents

- **Reads:** `matlab_sils/store/results/`; `matlab_sils/store/trades/`
- **Writes:** `results/figures/*.svg`; `results/index.html`; `results/summary.json`; `docs/RESULTS.md`; `docs/SELECTION.md`
- **Starts:** adcs figures; adcs plot
- **Checks:** every filed run it reads exists and is current
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/report.py`

## vv_report.py vv-report

The downloadable V&V report: the template filled from the filed results, as self-contained HTML and as a PDF.

    python3 tools/vv_report.py

**Steps**

1. collect every source that exists (a missing one is named, never invented)
2. draw its figures with `adcs plot`, inlined as SVG
3. fill tools/templates/vv_report.html
4. print it to PDF with headless Chromium

- **Reads:** `matlab_sils/store/pipeline/`; `matlab_sils/store/results_engine/`; `matlab_sils/store/results/`; `results/*.json`
- **Writes:** `results/vv/TRINETRA_ADCS_VV_report.html`; `results/vv/vv_artifact.html`; `dist/TRINETRA_ADCS_VV_report.pdf`
- **Starts:** adcs plot; chromium (headless)
- **Checks:** every section of the template is filled from a filed result
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/vv_report.py`

## pack_matlab.py pack-matlab

The downloadable MATLAB SILS zip, deterministic (sorted files, fixed timestamps), with its SHA-256 manifest; with --bin, each system's engine and tndb in bin/<system>/ (the release passes all four), so the unpacked twin runs without ADCS_BIN.

    python3 tools/pack_matlab.py [--bin SYSTEM=DIR ...]

**Steps**

1. collect matlab_sils/ (not a local bin/) and the documents
2. add each --bin system's adcs and tndb as bin/<system>/, executable
3. write the zip beside its name, then rename it into place

- **Reads:** `matlab_sils/`; `docs/`; each --bin DIR
- **Writes:** `dist/TRINETRA_ADCS_SILS_matlab_<version>.zip`
- **Starts:** nothing
- **Checks:** the zip is deterministic: its SHA-256 manifest
- **Undo:** Delete the zip from dist/.
- **Code:** `tools/pack_matlab.py`

## pack_flight.py pack-flight

The flight software and Rust engine zip, in the repository's layout so it builds as unpacked.

    python3 tools/pack_flight.py

**Steps**

1. collect fsw/, fsw-rs/, engine/, the data and the tools
2. write the zip beside its name, then rename it into place

- **Reads:** `fsw/`; `fsw-rs/`; `engine/`; `matlab_sils/data`; `tools/`
- **Writes:** `dist/TRINETRA_ADCS_flight_engine_<version>.zip`
- **Starts:** nothing
- **Checks:** the zip builds as unpacked
- **Undo:** Delete the zip from dist/.
- **Code:** `tools/pack_flight.py`

## gen_fsw_params.py gen-fsw-params

The flight software's parameter and table sources, C and Rust, from their one definition, and the MATLAB twin's decoder of the same adcs-fswcfg/1 blob (asils.fsw.params_decode). --check says which generated file is stale, and changes nothing.

    python3 tools/gen_fsw_params.py [--check]

**Steps**

1. read fsw/params/params.toml and the IGRF table
2. write the C header and source, the Rust module and the twin's MATLAB decoder

- **Reads:** `fsw/params/params.toml`; `matlab_sils/data/igrf13coeffs.txt`
- **Writes:** `fsw/include/adcs_params.h`; `fsw/src/adcs_params.c`; `fsw-rs/src/params.rs`; `matlab_sils/+asils/+fsw/params_decode.m`; `matlab_sils/data/igrf13.json`; `fsw-rs/src/igrf13.rs`; `fsw/pseudocode/02_igrf13.pc`
- **Starts:** nothing
- **Checks:** --check: every generated parameter file is its definition
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/gen_fsw_params.py`

## fsw_stack.py fsw-stack

The flight software's deepest stack on the Cortex-M4 firmware, from GCC's call graph, against the stack the linker script reserves. Recursion and unbounded frames are refused; a library routine is charged a fixed frame and named.

    python3 tools/fsw_stack.py

**Steps**

1. compile the firmware sources with -fstack-usage -fcallgraph-info=su
2. walk the call graph from Reset_Handler and add the frames along the deepest path
3. fail if it is over _stack_size in link.ld

- **Reads:** `fsw/src/`; `fsw/targets/link/`; `fsw/targets/qemu-mps2/`
- **Writes:** nothing
- **Starts:** arm-none-eabi-gcc
- **Checks:** the deepest call path fits the stack the linker script reserves
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `tools/fsw_stack.py`

## design_rows.py design-rows

Every row of the ADCS tree, from the spec package: 734 rows (133 in layer 1, 194 in layer 2, 368 in the subsystem layers, 39 closures), each with its short id, the id its node file carries, its layer, kind, branch and label. Fails when the counts SPEC.md states do not hold or an id repeats.

    python3 tools/design_rows.py [--list]

**Steps**

1. read the spec's tree, KPI list and long-id map
2. list every row, naming the subsystem-layer rows
3. check the counts and that every id is unique

- **Reads:** `spec/plan/tree.json`; `spec/plan/kpis.toml`; `spec/plan/expected_node_ids.json`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** every row exactly once, against the spec's expected ids
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `tools/design_rows.py`

## groups.py groups

The group map (design/groups.toml) against every row of the tree: each row in exactly one of the 20 discipline groups, each group holding the rows it states, each stage inside its group, every override and boundary naming real rows and groups. --row says where one row goes and why.

    python3 tools/groups.py [--check | --row ID]

**Steps**

1. read the group map and every row
2. place each row (override, then its target, then its branch)
3. check the placement against the map

- **Reads:** `design/groups.toml`; `spec/plan/`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** every row of the tree in exactly one group; the boundary rules
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `tools/groups.py`

## tndb.py tndb

The design files (node, group, release, design database), from design/schema.toml: check a file's format, version and every table; dump it as canonical JSON; print the SQL that makes a kind; write or check the files made from the schema (design/ddl.sql, design/js/tndb_schema.js). An older file is upgraded with a copy kept; a newer one is refused.

    python3 tools/tndb.py check FILE... | dump FILE | ddl KIND | gen [--check]

**Steps**

1. read the schema
2. open each file, checking or upgrading its format
3. check, dump, print or generate

- **Reads:** `design/schema.toml`
- **Writes:** `design/ddl.sql`; `design/js/tndb_schema.js`
- **Starts:** nothing
- **Checks:** a file's format, version, tables and columns against design/schema.toml; caps on size and pictures
- **Undo:** check: nothing, unless it upgraded an older file, which keeps the original beside it (put it back by renaming). gen: It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/tndb.py`

## tndb read

The MATLAB twin's inputs from a design database (docs/S7_INVENTORY.md S7.18), printed as one JSON array of {path, body}: every engine input (data/scenarios, products, parts, algorithms, the catalogue, the classes, the stated values, ...) and every case (cases/<id>.csv, its lines under the one header): the same bytes tools/from_design.py exports to matlab_sils/data and matlab_sils/cases, and the engine reads from the database. trinetra.open reads it over system() and jsondecode.

    tndb read DESIGN.tndb [--engine-inputs | --cases]

**Steps**

1. open the design database read-only (refused by name when it is not one, or holds no engine inputs)
2. take every engine input, each held to its fingerprint (FNV-1a), and every case, line by line
3. print them sorted by path as JSON

- **Reads:** `DESIGN.tndb`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** a design database of format 2 or later; every engine input what its fingerprint says (exit 1 if not, 2 if the file is not a design database)
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `engine/crates/trinetra-design/ (src/bin/tndb.rs, src/twin.rs)`

## tndb health

What a design is and how it stands, as JSON, for trinetra.open to show: its id, kind, version, toolbox and the application it needs; its content fingerprint (from_design.py's); its nodes by behaviour and the built-in count by group (tools/health.py's); its groups' releases and its signatures; its inputs by folder, each held to its fingerprint; its cases.

    tndb health DESIGN.tndb

**Steps**

1. open the design database read-only
2. count its nodes by their first block's behaviour, and the built-in ones by group
3. read its groups, releases and signatures
4. hold every engine input to its fingerprint
5. print it as JSON

- **Reads:** `DESIGN.tndb`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** a design database of format 2 or later
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `engine/crates/trinetra-design/ (src/bin/tndb.rs, src/twin.rs)`

## tndb build-matlab

Every MATLAB function the twin flies, from a design, in one call (docs/S7_INVENTORY.md S7.18; what trinetra.build runs): the engine's models (every method block an engine target names, with what its code.uses names, in turn; the toolbox compiled in) as +asils/+models, the relations (the design's library and the groups' wiring DIR, each relation once) as +asils/+relations, the flight software's algorithms (the toolbox and the design's fsw/pseudocode 02-09) as +asils/+alg with their identity (alg_id.m: sha256 over their C and Rust translations), and the language's runtime as +asils/+pc; byte for byte what tools/engine_build.py and tools/flight_build.py write into matlab_sils/+asils, by the same translator (trinetra-pcode). Every file is read-only; OUTDIR/index.json names each file's node, its group's release, the revision its text carries and the design text it came from (trinetra.which). Without --groups the relations are not built, and the index says so.

    tndb build-matlab DESIGN.tndb OUTDIR [--groups DIR]

**Steps**

1. open the design database read-only
2. take the texts it keeps whole by the paths their nodes' origins name
3. collect each engine target's modules and translate them all to MATLAB (asils.models)
4. with --groups: the library's relations and each group's module without what the library holds, translated (asils.relations)
5. the flight algorithms translated to MATLAB (asils.alg), and to C and Rust for their identity
6. the runtime (asils.pc)
7. empty OUTDIR when it is one this command made (anything else in it is refused, never deleted), write every file read-only and the index
8. print what it made as JSON

- **Reads:** `DESIGN.tndb`; `DIR (design/groups: the groups' wiring, tools/groupcode.py wire)`
- **Writes:** `OUTDIR/+asils/+models, +relations, +alg, +pc`; `OUTDIR/index.json`
- **Starts:** nothing
- **Checks:** the design's modules compile (the translator's checks); OUTDIR holds nothing it did not make
- **Undo:** Delete OUTDIR (its files are read-only: chmod -R u+w first on POSIX).
- **Code:** `engine/crates/trinetra-design/ (src/bin/tndb.rs, src/twin.rs)`

## +trinetra open

Open a design database for the MATLAB twin and show its health: its version and toolbox, its nodes by behaviour and the built-in count, its groups' releases and signatures, its inputs (each held to its fingerprint) and whether its generated code is built and is this design's. Reads it through the library's command (tndb health, tndb read: JSON over system(), no toolbox).

    tn = trinetra.open('path/design.tndb')   (MATLAB or GNU Octave >= 8, after startup_asils)

**Steps**

1. tndb health DESIGN
2. tndb read DESIGN: the twin's inputs, by path
3. list its scenarios, campaigns, trades and cases
4. show its health (trinetra.health)

- **Reads:** `DESIGN.tndb`; `DESIGN's folder/generated/index.json (when built)`
- **Writes:** nothing
- **Starts:** tndb health; tndb read
- **Checks:** a design database; every input what its fingerprint says (shown)
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `matlab_sils/+trinetra/open.m`

## +trinetra build

Generate every MATLAB function the twin flies from the opened design into generated/ beside the user's copy (tndb build-matlab: +asils/+models, +relations, +alg, +pc, read-only, with index.json), and put it on the path ahead of the install's own copies. The groups' wiring is the repository's design/groups when the twin sits in one.

    trinetra.build(tn [, 'groups', DIR])

**Steps**

1. tndb build-matlab DESIGN generated [--groups DIR]
2. addpath generated (first on the path)
3. say what it made, and what it did not

- **Reads:** `DESIGN.tndb`; `design/groups/ (when the twin sits in the repository)`
- **Writes:** `DESIGN's folder/generated/`
- **Starts:** tndb build-matlab
- **Checks:** as tndb build-matlab
- **Undo:** Delete the generated folder (chmod -R u+w first) and rmpath it.
- **Code:** `matlab_sils/+trinetra/build.m`

## +trinetra run

Fly one scenario of the opened design with its generated code: the twin's runner (asils.run) over the design's inputs and code (trinetra.use: the generated folder first on the path, the design's inputs in place of matlab_sils/data and cases, the engine's blob from the same design), and file it in the user's copy, results/<scenario>/: channels, manifest (naming the design it was flown from), rec.mat, the case, its figures and report (adcs figures, adcs report).

    rec = trinetra.run(tn, SCENARIO [, 'case', ID, 'seed', N, 'set', struct(...), 'quiet', true, 'save', true, 'figures', true, 'report', true])

**Steps**

1. check the code is built from this design (generated/index.json's fingerprint)
2. put the generated code first on the path (from the user's copy when the current folder is the install's) and refuse an install copy that holds a function the design does not give
3. use the design's inputs; read the scenario and its case from them
4. fly asils.run (the blob: TRINETRA_DESIGN=DESIGN adcs params)
5. file the run in results/<scenario>/; draw its figures and report
6. put back the path, the folder and the inputs in use

- **Reads:** `DESIGN.tndb (through tn)`; `DESIGN's folder/generated/`; `matlab_sils/+asils (the runner)`; `matlab_sils/pop`
- **Writes:** `DESIGN's folder/results/<scenario>/: channels.csv, manifest.json, rec.mat, case.csv, figures/, report.html, report.pdf`
- **Starts:** adcs params; adcs figures; adcs report
- **Checks:** the scenario and case are the design's; the code flown is the design's (which asils.pc.clamp); the engine's refusals of the configuration, by name
- **Undo:** Delete results/<scenario>/.
- **Code:** `matlab_sils/+trinetra/run.m`

## +trinetra campaign

Fly a campaign of the opened design (Monte Carlo or edge cases) with its generated code, as trinetra.run flies a scenario: asils.campaign.run over the design's inputs and code, its runs, summary and figures in results/<campaign>/. A run already filed is not flown again.

    res = trinetra.campaign(tn, CAMPAIGN [, 'runs', 1:N, 'set', struct(...), 'figures', true, 'quiet', true])

**Steps**

1. as trinetra.run: the design's code first on the path, its inputs in use
2. draw and fly each run (asils.campaign.run; parfor in MATLAB when the Parallel Computing Toolbox is there)
3. collect, print and write the summary (summary.json, runs.csv) and the figures
4. put back the path, the folder and the inputs in use

- **Reads:** `DESIGN.tndb (through tn)`; `DESIGN's folder/generated/`
- **Writes:** `DESIGN's folder/results/<campaign>/: run_NNNN.mat, summary.json, runs.csv, figures`
- **Starts:** adcs params
- **Checks:** the campaign is the design's; as trinetra.run
- **Undo:** Delete results/<campaign>/.
- **Code:** `matlab_sils/+trinetra/campaign.m`

## +trinetra which

Name the node a generated function came from: its node, its group's release, the revision its text carries and the design text it was translated from (generated/index.json); or that it is the runtime, the toolbox or the translator's dispatcher (code).

    trinetra.which(NAME [, tn])

**Steps**

1. find the generated folder: tn's, the design in use, else every one on the path
2. match NAME (a function, module.function or its full package name) in its index
3. print or return each match

- **Reads:** `generated/index.json`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** nothing: it reads
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `matlab_sils/+trinetra/which.m`

## convert_2_0.py convert-2-0

The design leaves the repository (docs/PLAN_2_0.md S3): the one conversion of the 1.0.0 design (the seeded and carried node and group files) and the repository's library data (catalogue, KPIs, units, the flight software's algorithms, parameters and IGRF table, the cases, scenarios, campaigns and trades) into the 2.0.0 layout of the shared drive: 21 group folders with their nodes and a baseline release 0.1 each, the cases, and readable copies with Conversion.csv placing every field. Writes a new folder only; the same inputs give the same bytes.

    python3 tools/convert_2_0.py --out DIR [--check]

**Steps**

1. seed and carry the 1.0.0 design into a temporary folder
2. place every node in its 2.0.0 group, add its block, ports, closures and loop
3. add the tree's branches, the flight software's modules and parameters, the IGRF table and the library data as blocks
4. write the 21 group files with their mounts, and the case files
5. apply the developer's revisions (design/revisions_2_0.toml): each moves the nodes it names to another behaviour, writes itself into their history and its reason into their release
6. seal each group's baseline release 0.1, unconfirmed: converted, not yet signed by a person
7. write readable/ (Groups, Nodes, Ports, Wires, Closures, BuiltIn, Conversion)
8. with --check, check every file, every release and the tree's shape

- **Reads:** `design/tree_2_0.toml`; `design/groups.toml`; `design/revisions_2_0.toml`; `spec/plan/`; `catalogue/`; `scenarios/`; `campaigns/`; `trades/`; `matlab_sils/cases/`; `fsw/pseudocode/`; `fsw/params/params.toml`; `fsw/tests/pcode_vectors.txt`; `matlab_sils/data/igrf13coeffs.txt`
- **Writes:** `DIR/groups/`; `DIR/cases/`; `DIR/readable/`; `DIR/design/, daily/, integration/, issues/, results/ (empty)`
- **Starts:** nothing
- **Checks:** every file against the schema; every baseline release (tools/release.py); one tree, every parent and mount a block, every group file listing exactly its folder's nodes
- **Undo:** Delete the folder it wrote. It refuses a folder that is not empty and changes nothing in the repository.
- **Code:** `tools/convert_2_0.py`

## design_build.py design-build

Today's design (docs/PLAN_2_0.md S4): the one database every program reads, built from every group's newest sealed release that passes its checks on the shared drive (or a converted folder). Holds the releases used, every node as released, the wires, the catalogue of outputs, the cases the engine flies line by line and every engine input file, each generated from the design's own blocks and case files; names its toolbox and the application it needs. With --export, writes the same inputs as a data folder for the MATLAB twin and the Python tools.

    python3 tools/design_build.py DRIVE --out design.tndb [--export DIR] [--at ISO-TIME]

**Steps**

1. pick each group's newest release that tools/release.py finds sound; a refused one keeps the last good release and is named
2. read every node, wire and contract of the releases used
3. generate the engine's input files from the lookup blocks, and the scenarios, campaigns and trades from their case files
4. read the cases the engine flies (meta flown), line by line
5. write design.tndb (format 3, kind today) with its inputs fingerprint, toolbox and application
6. with --export, write data/ and cases/*.csv

- **Reads:** `DRIVE/groups/*/releases/*.tnrel`; `DRIVE/cases/*.tncase`; VERSION
- **Writes:** the --out database; `the --export folder (data/, cases/)`
- **Starts:** nothing
- **Checks:** every release it uses passes tools/release.py; tests/test_design_build.py holds every generated input to the repository's files byte for byte
- **Undo:** Delete the database (and the export folder) it wrote. It changes nothing on the drive or in the repository.
- **Code:** `tools/design_build.py`

## health.py health

The health map of a design for a case (docs/OPERATING_2_0.md §6): every node's health with why (fails, refused, blocked, open, unproven, tight, closes; worst first), rolled up group by group to the ADCS; each closure's answer, its range verdict (closes for the whole range, for part of it, or fails for all of it) and its tornado from the case's edge campaigns; and trace to cause for every closure that does not close; and the built-in count, the nodes whose relation is still compiled code, by group (docs/PLAN_2_0.md S7 lowers it to zero; --built-in prints only that). Every value comes from tools/evaluate.py on the design; nothing here computes one of its own.

    python3 tools/health.py DIR [CASE ...] [--out DIR] [--built-in]

**Steps**

1. read the design (DIR/design.tndb) and evaluate every row and closure for the case
2. hold each computed row to its own range
3. mark open, blocked and unsigned nodes
4. judge each answered closure over the edge campaigns' and the Monte Carlo's runs; rank the dispersions by how far each moves the margin
5. walk each blocked closure down to the nodes that cause it
6. roll up by group and to the ADCS; count the built-in nodes by group; write results/HEALTH.md and health.json

- **Reads:** `DIR/design.tndb`; `matlab_sils/store/pipeline/<case>/mc/summary.json`; `matlab_sils/store/results_engine/campaigns/*/summary.json`; `matlab_sils/data/campaigns/`
- **Writes:** `results/HEALTH.md`; `results/health.json`
- **Starts:** `node design/js/pcode_cli.mjs run (through tools/evaluate.py)`
- **Checks:** tests/test_design_build.py: every group as bad as its worst node and the ADCS as its worst group; no computed row outside its range; every blocked closure names its cause; tests/test_built_in.py: the built-in count of the regression copy and its list
- **Undo:** It writes generated files only: `git checkout -- results/HEALTH.md results/health.json`.
- **Code:** `tools/health.py`

## boundary.py boundary

The database/code boundary (docs/PLAN_2_0.md S7 done-when, docs/CODE_ARCHITECTURE.md §1): every source file of the code is either generated from the design (and says so) or classified in tools/boundary.toml as toolbox, reader, core, runtime, rig, translator, library, application, cli, tools, test or vendored, with no class for a relation or a published model; every classified file but a test is searched for the marks of a relation or a published model (published constants, the shapes of a gravity or drag law, a coefficient table), and a find passes only by an allowance with its reason. A relation still in code is a declared exception with what removes it, printed on every run.

    python3 tools/boundary.py [--list] [--root DIR] [--registry FILE]

**Steps**

1. walk the code's folders (tools/boundary.toml scope) for source files
2. hold every file of a generated folder to its generated header
3. classify every other file by the first matching part; refuse an unclassified file and a class for design
4. search every classified file but a test for the marks of a relation or a published model (a Rust file up to its #[cfg(test)])
5. pass a find only by an allowance; refuse a stale part or allowance
6. print the counts by class and every declared exception

- **Reads:** `tools/boundary.toml`; `engine/crates/`; `fsw/`; `fsw-rs/`; `matlab_sils/`; `tools/`; `python/trinetra_adcs/`; `design/js/`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** tests/test_boundary.py: the repository holds the boundary; a published constant and a gravity law planted in the engine's core, a table in a tool, a hand-written file in a generated folder, an unclassified file, a class for design and a stale allowance are each found by name
- **Undo:** It writes nothing.
- **Code:** `tools/boundary.py`

## fsw_firmware.py fsw-firmware

Hold the virtual OBC's firmware under fsw/build (default obc_qemu.elf and insn_count.so) to its sources and to the parameter-blob layout (fsw/include/adcs_params.h): rebuild what is older, or refuse by name. A firmware older than the blob the engine writes would refuse it as a bad size or CRC. The parity gate calls it before it flies the firmware (--oils), and the tests that fly it refuse by name.

    python3 tools/fsw_firmware.py [NAME ...]

**Steps**

1. ask make -C fsw -q whether each named firmware file is current
2. rebuild the ones that are not (make -C fsw build/NAME)
3. name the file and the cause when it cannot be rebuilt

- **Reads:** `fsw/`
- **Writes:** `fsw/build/`
- **Starts:** make -C fsw
- **Checks:** tests/test_fsw_firmware.py: a current firmware is accepted, one older than a header or missing is refused by name, ensure rebuilds it, the gate refuses before flying, and the real Makefile rebuilds on a change of the parameter table
- **Undo:** It writes the untracked build folder only: `make -C fsw clean`.
- **Code:** `tools/fsw_firmware.py`

## engine_fresh.py engine-fresh

Hold the engine binary engine/target/release/adcs to its sources: refuse by name, giving the rebuild command, when it is missing or older than a source it is built from (the crates adcs-cli depends on, the flight software's sources, the files the crates include, Cargo.lock; the design reaches it through the generated sources). A stale binary answers with the old code's rules and fails tests with errors that are not the change. The tools that call the binary (engine.py, golden.py, design_call.py, catalogue.py, flight_build.py, oils_gate.py, parity_2_0.py, pointing_budget.py, report_base.py, floquet.py) call it before the first call.

    python3 tools/engine_fresh.py

**Steps**

1. follow adcs-cli's path dependencies to the crates the binary is built from
2. compare the binary's time with each source's
3. name the newest source it is older than and the rebuild command, or say it is current

- **Reads:** `engine/`; `fsw/`; `fsw-rs/`; `design/`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** tests/test_engine_fresh.py: a current binary is accepted, a newer dependency source, included file or lock is refused by name with the rebuild command, a crate it does not depend on is not counted, a missing binary is refused, and a tool stops before calling the binary
- **Undo:** It writes nothing.
- **Code:** `tools/engine_fresh.py`

## device_map.py device-map

Hold the rig's device map (default fsw/devices/example_3u.toml) equal to the HAL header fsw/include/adcs_devices.h, which is the truth (design/decisions/DR-oils-001.toml): every bus, address, chip select, UART and CAN identifier in the map is the header's number.

    python3 tools/device_map.py [map.toml ...]

**Steps**

1. read the integer definitions of the header
2. read the map's devices
3. compare each device's port with its header definition
4. name every difference and every part missing on either side

- **Reads:** `fsw/include/adcs_devices.h`; `fsw/devices/example_3u.toml`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** tests/test_device_map.py: the rig's map has no difference, the archived 1.0 map is found different on the magnetometer bus and more, a changed port is found
- **Undo:** It writes nothing.
- **Code:** `tools/device_map.py`

## oils_gate.py oils-gate

The soft-OILS deadline gate: fly the scenarios named in results/oils_deadline_min.json for its duration on the firmware in QEMU with --oils, and fail when a worst-case deadline margin is below its stored minimum, a run overran, or a run was not timed by the instruction-count plugin. With --set, measure and store the minima, recording how.

    python3 tools/oils_gate.py [--set]

**Steps**

1. fly each stored scenario with adcs run --fsw qemu --oils
2. read the worst-case margin, overruns and time base from each run's manifest
3. compare with the stored minimum
4. with --set, store 90 % of the measured margins and how they were set

- **Reads:** `results/oils_deadline_min.json`; `matlab_sils/data/scenarios/`
- **Writes:** `results/oils_deadline_min.json (with --set only)`
- **Starts:** `engine/target/release/adcs run --fsw qemu --oils`
- **Checks:** tests/test_oils_gate.py: a margin below its minimum, an overrun, a scenario not flown and a wrong time base each fail by name; the CI job oils-deadline runs it
- **Undo:** Without --set it writes nothing; with it, `git checkout -- results/oils_deadline_min.json` puts back the committed minima.
- **Code:** `tools/oils_gate.py`

## parity_2_0.py parity-2-0

The parity gate (docs/PLAN_2_0.md S4): today's design, read alone by the engine (an empty data folder), gives the repository's own inputs, flight parameter table, parameter blobs, stored scenario runs, stored campaign runs and evaluation; optionally soft OILS on QEMU and the MATLAB twin flown from the design's export.

    python3 tools/parity_2_0.py DESIGN.tndb [--quick] [--oils SCENARIO ...] [--twin SCENARIO ...] [--jobs N]

**Steps**

1. compare the design's engine inputs and case lines with the data folder
2. rebuild the parameter table from its nodes and write the C and Rust from it
3. write every scenario's parameter blob from the files and from the design
4. fly every stored scenario run again from the design
5. draw and fly every stored campaign run again from the design (not with --quick)
6. evaluate every row and closure from the design
7. with --oils, fly soft OILS both ways; with --twin, fly the twin from the export
8. write results/PARITY_2_0.md and parity_2_0.json

- **Reads:** `DESIGN.tndb`; `matlab_sils/data/`; `matlab_sils/cases/`; `fsw/params/params.toml`; `matlab_sils/store/results_engine/`; `matlab_sils/store/results/`; `results/evaluation.json`
- **Writes:** `results/PARITY_2_0.md`; `results/parity_2_0.json`
- **Starts:** `engine/target/release/adcs run, params`; `tools/evaluate.py`; octave-cli (--twin)
- **Checks:** exit 1 when anything differs; each difference named
- **Undo:** It writes generated files only: `git checkout -- results/PARITY_2_0.md results/parity_2_0.json`.
- **Code:** `tools/parity_2_0.py`

## from_design.py from-design

The design in the repository (docs/PLAN_2_0.md S4): the repository holds no design data of its own, only the regression copy (tests/regression/design.tndb). Every file the code still reads that is design is generated from it and never edited: the engine's input files and cases (matlab_sils/data, matlab_sils/cases), the flight parameter table (fsw/params/params.toml) and the flight algorithms (fsw/pseudocode/03-09). Tools read the rest of 1.0.0's plan from the design by its 1.0.0 path (from_design.text).

    python3 tools/from_design.py [--check | --list]

**Steps**

1. open the regression copy
2. write every generated file it gives (or, with --check, compare; with --list, name them)
3. with --check, name any file under a generated folder that the design does not give

- **Reads:** `tests/regression/design.tndb`
- **Writes:** `matlab_sils/data/`; `matlab_sils/cases/`; `fsw/params/params.toml`; `fsw/pseudocode/03-09`
- **Starts:** nothing
- **Checks:** --check: every generated file is the design's, byte for byte; tests/test_from_design.py
- **Undo:** It writes generated files only: `git checkout -- matlab_sils/data matlab_sils/cases fsw/params fsw/pseudocode`.
- **Code:** `tools/from_design.py`

## drive.py drive

The shared drive, Trinetra Database (docs/OPERATING_2_0.md §15, docs/PLAN_2_0.md S4): pack zip 1 (the design converted into the 2.0.0 layout: groups with their baseline releases, cases, readable copies, the empty folders with a note each, the guides, START HERE, and MANIFEST.json with every file's size, SHA-256 and MD5), and check a drive's folder, or a listing of it, against that manifest.

    python3 tools/drive.py pack OUT [--zip] | verify FOLDER [--first-upload] | listing LISTING.json [--manifest MANIFEST.json]

**Steps**

1. convert 1.0.0's design (tools/convert_2_0.py) and check the folder
2. add the notes, the guides and START HERE
3. write MANIFEST.json and, with --zip, the zip (fixed timestamps: the same bytes every time)
4. verify: name every file missing, of another size or MD5, or not in the manifest; with --first-upload, refuse 1.0.0's Apps/, Design/ and Guides/

- **Reads:** `archive/design-1.0/ (through the conversion)`; `docs/SYSTEM_MODEL.md`; `docs/OPERATING_2_0.md`; `docs/PLAN_2_0.md`; `docs/CODE_ARCHITECTURE.md`; `the engineering documents in docs/`
- **Writes:** `OUT/Trinetra Database/`; `OUT/Trinetra_Database_zip1.zip`
- **Starts:** `tools/convert_2_0.py`
- **Checks:** tests/test_drive.py: the layout; a changed byte, a missing file, a second copy and the old layout each named; the same zip twice
- **Undo:** pack writes a new folder only; verify and listing change nothing.
- **Code:** `tools/drive.py`

## translators.py translators

The translators held to the interpreter (docs/PLAN_2_0.md S5): every package of pseudocode (the relations, the language's self-test, the flight software's algorithms, each group's code) translated to Rust, C and MATLAB, built, and run on every vector the interpreter drew; an exact function (no transcendental) bit for bit, any other within 1e-12 relative.

    python3 tools/translators.py [--lang rust c matlab] [--package physics selftest fsw groups] [--out DIR] [--keep DIR]

**Steps**

1. draw each package's vectors with the interpreter (exact bits; a proc's as runs of calls, its state carried)
2. translate it to each language
3. build it (rustc; gcc with the flight software's flags and every warning an error; Octave) with a harness that reads the calls
4. compare every value
5. write results/TRANSLATORS.md and translators.json

- **Reads:** `the design's spec/physics (tools/from_design.py)`; `design/pcode_selftest/`; `fsw/pseudocode/`; `design/groups/`
- **Writes:** `results/TRANSLATORS.md`; `results/translators.json`
- **Starts:** `node design/js/pcode_cli.mjs vectors, outkinds, rust, c, matlab`; rustc; gcc; octave-cli
- **Checks:** every value of every function in every language; each failure named
- **Undo:** It writes generated files only: `git checkout -- results/TRANSLATORS.md results/translators.json`.
- **Code:** `tools/translators.py`

## engine_build.py engine-build

The engine build (docs/PLAN_2_0.md S7; docs/S7_INVENTORY.md S7.3-S7.16): the time engine's published models and relations written from the design (time, frames, the field; the atmosphere and space weather, DE440, gravity, the tides, relativity; the disturbance torques, the fast Sun, Moon and shadow, the eclipse fraction; the plant's rate and momentum; the fast orbit's forces and start, the precision orbit's spacecraft force models, force set and sum; the actuators; the sensors and what they see of the sky, the rotors' telemetry, the star tracker and its image chain; the truth plant, the case's orbit and epoch and the plant's state at the start of a run; the device emulators' scaling, from the flight software's drivers; the flight software's parameters, the values of its configuration blob; the power system, the rotors' jitter and the pointing budget; the metrics; the sizing, the catalogue's derive rule and the design loop's rules; the Floquet certificate). Every method block whose code.generate names a target (adcs-sim-core, adcs-pop, adcs-sim, adcs-design), with the modules its code.uses names in turn (env's data tables, env's onboard frames and field, the physics' tables, the toolbox), (a bare name, as the flight algorithms name theirs, beside its user) is translated by the library's translator (tndb translate rust; the JavaScript one when it is not built) into a module of the crate: engine/crates/adcs-sim-core/src/gen (maths from crate::pm, no_std), engine/crates/adcs-pop/src/gen, engine/crates/adcs-sim/src/gen and engine/crates/adcs-design/src/gen (std maths; the sizing's and the set-up's with the translator's dispatcher, which `adcs design call` serves to the tools). The engine's core (step order, recorder, integrators, the file readers) stays code and calls them. It writes, too, the relations crate (S7.16): the design's relations (spec/physics, its lib_spec_physics nodes) and every group's computing rows (design/groups, tools/groupcode.py wire), each relation once (a group's item the library holds word for word is the library's), as one generated crate, engine/crates/adcs-relations (with the translator's dispatcher, its WebAssembly face for the groups' test apps and its tests: the interpreter's vectors of both packages and the nodes' own test vectors), and one MATLAB package, +asils/+relations. `modules` lists what each target takes.

    python3 tools/engine_build.py gen [--check] [--design FILE] | modules [--design FILE]

**Steps**

1. collect the design's method blocks naming each target, and what they use
2. translate each target's modules to Rust (crate::gen, its maths module; a dispatcher for adcs-design only)
3. the relations: the library's modules and each group's without what the library holds, translated to Rust (with the dispatcher) and MATLAB; each package's vectors drawn by the interpreter from its own files
4. write them (or, with --check, compare), removing any file the design no longer gives

- **Reads:** `tests/regression/design.tndb (or --design FILE)`; `fsw/pseudocode/01_math.pc (the toolbox)`; `design/groups/ (the groups' wiring)`
- **Writes:** `engine/crates/adcs-sim-core/src/gen/`; `engine/crates/adcs-pop/src/gen/`; `engine/crates/adcs-sim/src/gen/`; `engine/crates/adcs-design/src/gen/`; `matlab_sils/+asils/+models/`; `engine/crates/adcs-relations/`; `matlab_sils/+asils/+relations/`; `matlab_sils/data/physics_vectors.json`; `matlab_sils/data/groups_vectors.json`
- **Starts:** `engine/target/release/tndb translate (or node design/js/pcode_cli.mjs)`; `node design/js/pcode_cli.mjs vectors, signatures`
- **Checks:** --check: every generated engine model and the relations crate are what the design gives, and nothing else sits in the generated folders; cargo test -p adcs-relations holds the relations to the interpreter
- **Undo:** It writes generated files only: `git checkout -- engine/crates/adcs-sim-core/src/gen engine/crates/adcs-pop/src/gen engine/crates/adcs-sim/src/gen engine/crates/adcs-design/src/gen matlab_sils/+asils/+models engine/crates/adcs-relations matlab_sils/+asils/+relations matlab_sils/data`.
- **Code:** `tools/engine_build.py`

## readers.py readers

The readers of published data (the boundary: code reads files' formats and loads published data into the design, never a model of its own). Each reads one format and gives its tables as the pseudocode's data items: igrf13 (IAGA's igrf13coeffs.txt: the epochs and Gauss coefficients), matlab_matrix (the numeric matrices and numbers a MATLAB file assigns: the Octave POP's leap-second, IERS tidal, Kp-ap and default-field tables), matlab_cell (the rows of a MATLAB cell array: the ocean tides' main lines), xys06 (the IAU 2006/2000A series exported from xys06_tables.mat), text_table (refgen's DTM2020 coefficient exports), solfsmy and dtcfile (Space Environment Technologies' JB2008 index files), fes_bin (refgen's FES2004 export), de440_slice (a DAF/SPK kernel's Sun, Earth-Moon barycentre, Earth and Moon records over a span of TDB dates). The developer's revisions (design/revisions_2_0.toml, [[revision.data]]) name the reader, the file and the publication; tools/convert_2_0.py runs it. On the command line it prints what a reader reads from a file.

    python3 tools/readers.py igrf13|matlab_matrix|matlab_cell|xys06|text_table|solfsmy|dtcfile|fes_bin FILE | de440_slice FILE JD0 JD1

**Steps**

1. read FILE with the reader
2. print its tables as a pseudocode module

- **Reads:** FILE
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** a file the reader cannot read whole, or a value that is not a finite number, is refused by name
- **Undo:** It writes nothing.
- **Code:** `tools/readers.py`

## flight_build.py flight-build

The flight build (docs/PLAN_2_0.md S6): the flight software's algorithms written from the design (the flight algorithm blocks, fsw/pseudocode/03-09, with the toolbox 01 and env's published models 02, all but 01 written from the design by tools/from_design.py) by the library's translators (tndb translate; the JavaScript ones when it is not built): C99 into fsw/alg/ and Rust, a module of the no_std flight crate, into fsw-rs/src/alg/; beside them the algorithms' identity (sha256 over those sources, 16 hex), which both build ids end with (`... alg <id>`), and the translators' vector dispatchers for the vector tests (test code, never in an image); and MATLAB into matlab_sils/+asils/+alg/, the flight software the twin flies (outside the identity and the seal, with the identity beside it in alg_id.m). The runtime (the tick, the HAL, the C interface, the parameter blob, the targets) stays code. --design writes from another design's flight algorithm blocks and --out under another folder (a test's).

    python3 tools/flight_build.py gen [--check] [--design FILE] [--out DIR]

**Steps**

1. translate the flight algorithms to C (adcs_alg, no dispatcher)
2. translate them to Rust (crate::alg, maths from crate::m, no dispatcher)
3. hash the C and Rust sources into the algorithms' identity (fsw/alg/include/adcs_alg_id.h, fsw-rs/src/alg/alg_id.rs)
4. translate them again with the dispatcher and keep the dispatcher alone (fsw/tests/alg_dispatch.c, fsw-rs/tests/alg/dispatch.rs)
5. translate them to MATLAB for the twin (package asils.alg)
6. write them (or, with --check, compare), removing any file the design no longer gives

- **Reads:** `fsw/pseudocode/*.pc`; with --design: the design's flight algorithm blocks
- **Writes:** `fsw/alg/`; `fsw-rs/src/alg/`; `fsw/tests/alg_dispatch.c`; `fsw-rs/tests/alg/dispatch.rs`; `matlab_sils/+asils/+alg/`; with --out: the same under DIR
- **Starts:** `engine/target/release/tndb translate (or node design/js/pcode_cli.mjs)`
- **Checks:** --check: every generated algorithm source is what the design gives
- **Undo:** It writes generated files only: `git checkout -- fsw/alg fsw-rs/src/alg fsw/tests/alg_dispatch.c fsw-rs/tests/alg matlab_sils/+asils/+alg`.
- **Code:** `tools/flight_build.py`

## flight_build.py flight-seal

Seal one target's build of the flight software as a flight image (design/schema.toml formats.flight_image, design-<design version>.<target>.tnfsw): the design it came from (version, content hash), the runtime version (the build id the binary carries), the toolchain, every generated source, the binary and the configuration blob of every scenario (made by the engine from the design), each with its sha256, and the checks made on it. Unsigned: the developer's build.

    python3 tools/flight_build.py seal --target posix|posix-rs|qemu|qemu-rs [--out DIR]

**Steps**

1. check the generated sources against the design (flight_build gen --check, from_design)
2. C targets: the flight flags (make check); the vectors on the host build of the same sources (fsw test_pcode, or cargo test --test pcode for Rust)
3. qemu: the deepest stack against the reserved stack (tools/fsw_stack.py); qemu-rs: recorded as not run
4. build the target (make build/libadcs_fsw.a | cargo build --features cabi [--target thumbv7em-none-eabihf] | make build/obc_qemu.elf | build/obc_qemu_rs.elf)
5. read the build id from the binary and check it names today's algorithms
6. make every scenario's adcs-fswcfg/1 blob from the design (adcs params, TRINETRA_DESIGN)
7. write the .tnfsw whole (tools/tndb.py create), then results/flight_images/index.json and results/FLIGHT_IMAGES.md

- **Reads:** `tests/regression/design.tndb`; `fsw/`; `fsw-rs/`
- **Writes:** `results/flight_images/design-<version>.<target>.tnfsw (not in git)`; `results/flight_images/index.json`; `results/FLIGHT_IMAGES.md`; `fsw/build/, fsw-rs/target/ (the builds)`
- **Starts:** make; cargo; `gcc / arm-none-eabi-gcc`; `engine/target/release/adcs params`; `python3 tools/fsw_stack.py`
- **Checks:** each check is a row of the image with its result; a check that could not run on the target is recorded as not run; exit 1 when one that ran did not pass
- **Undo:** Delete the .tnfsw (git ignores it) and `git checkout -- results/flight_images/index.json results/FLIGHT_IMAGES.md`.
- **Code:** `tools/flight_build.py`

## flight_build.py flight-verify

Reopen a sealed flight image, recheck the hash of every file it holds and of its image, and say whether today's tree is it: the generated sources, the binary in the build folder and (with the engine built) every scenario's blob made again from the design.

    python3 tools/flight_build.py verify FILE.tnfsw [--no-blobs]

**Steps**

1. check the file against design/schema.toml
2. recheck each file's sha256 and the image's own
3. compare each source and the binary with the tree's
4. make the blobs again from the design and compare them (unless --no-blobs)

- **Reads:** `FILE.tnfsw`; `fsw/, fsw-rs/, the build folders`; `tests/regression/design.tndb`
- **Writes:** nothing
- **Starts:** `engine/target/release/adcs params`
- **Checks:** exit 1 when a hash in the file does not hold (the file is damaged); whether today's build is the sealed one is said, not judged
- **Undo:** It writes nothing.
- **Code:** `tools/flight_build.py`

## flight_build.py flight-which

The sealed flight image a result flew: its manifest's fsw.build_id (which ends with the algorithms' identity) against each image's runtime version, the target from fsw.impl (in-process C and Rust: the same sources the engine compiles into itself; QEMU: the firmware, and whether the one the engine loads today is the sealed one). A result flown before the build ids named their algorithms names no image, and is said so.

    python3 tools/flight_build.py which RUN [--dir DIR]

**Steps**

1. read the run's manifest.json
2. match its build id and flight software to the sealed images in DIR (default results/flight_images)

- **Reads:** `RUN/manifest.json`; `results/flight_images/*.tnfsw`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** exit 1 when no sealed image has the run's build id
- **Undo:** It writes nothing.
- **Code:** `tools/flight_build.py`

## flight_parity.py flight-parity

The flight build's parity (docs/PLAN_2_0.md S6): the stored campaign summaries and soft-OILS runs of the flight software built from the design against those of the software it replaces, flown with the same commands; it flies nothing. Campaigns and SILS must be identical (1e-12 relative) with the same verdicts; soft OILS must keep every deadline and verdict, its instruction counts and metric differences shown.

    python3 tools/flight_parity.py BASELINE [--label NAME] [--pair LABEL BASE CURRENT ...] [--why TEXT ...] [--no-write]

**Steps**

1. read each campaign summary and soft-OILS manifest, before and now
2. compare every value, verdict, run count, overrun and deadline margin
3. write the ledger and name each regression

- **Reads:** `BASELINE/matlab_sils/store/results_engine/campaigns/*/summary.json`; `BASELINE/matlab_sils/store/results_engine/soft_oils/*/{sils,oils}/manifest.json`; the same in the tree (or each --pair folder)
- **Writes:** `results/FLIGHT_PARITY.md`; `results/flight_parity.json`
- **Starts:** nothing
- **Checks:** every campaign value and SILS metric identical, no verdict changed, no overrun, no negative worst-case margin; exit 1 naming each regression
- **Undo:** It writes generated files only: `git checkout -- results/FLIGHT_PARITY.md results/flight_parity.json`.
- **Code:** `tools/flight_parity.py`

## seed_design.py seed-design

Seeds the design files from the spec: a group file for each of the 20 groups, a node file for each of the 734 rows (the 82 the spec seeds with their content, the rest as shells), and the starting design database. Never overwrites; --check seeds into a temporary folder and checks every file.

    python3 tools/seed_design.py [--out DIR | --check]

**Steps**

1. write the group files, the node files and the design database from the spec
2. check every file against the schema

- **Reads:** `design/groups.toml`; `design/schema.toml`; `spec/plan/`
- **Writes:** `build/design/`
- **Starts:** nothing
- **Checks:** the group map holds; every file it writes checks
- **Undo:** Delete the folder it wrote (build/design/ or --out). Never run it over a design folder people edit.
- **Code:** `tools/seed_design.py`

## version.py version

One version for the repository: VERSION is the source, and the engine's Cargo workspace, the Rust flight software's Cargo package and the C flight software's build id follow it; the Rust build ids are built from their Cargo version. --check fails on any drift; --set writes a new version everywhere.

    python3 tools/version.py [--check | --set X.Y.Z]

**Steps**

1. read VERSION and the version each part states
2. check the Rust build ids take their Cargo version
3. with --set, write the new version into VERSION and every part

- **Reads:** VERSION; `engine/Cargo.toml`; `fsw-rs/Cargo.toml`; `fsw/src/adcs_fsw.c`; `engine/crates/adcs-sim/src/lib.rs`; `fsw-rs/src/fsw.rs`
- **Writes:** VERSION; `engine/Cargo.toml`; `fsw-rs/Cargo.toml`; `fsw/src/adcs_fsw.c`
- **Starts:** nothing
- **Checks:** every part carries the one version
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/version.py`

## mutation.py mutation

Mutation testing of the flight software's guidance, control and estimation (fsw-rs/src/guid.rs, ctl.rs, est.rs) with cargo-mutants: each small deliberate fault in turn, and whether the Rust flight software's tests catch it. Writes the kill rate per function and the missed mutants; --check fails under the floor the tool states.

    python3 tools/mutation.py [--from DIR] [--check] [--jobs N]

**Steps**

1. make and test every mutant (cargo mutants, about 30 min)
2. count caught and missed per function
3. write the record; with --check, fail under the floor

- **Reads:** `fsw-rs/src/guid.rs`; `fsw-rs/src/ctl.rs`; `fsw-rs/src/est.rs`; `fsw-rs/tests/`
- **Writes:** `results/MUTATION.md`; `results/mutation.json`
- **Starts:** cargo-mutants
- **Checks:** each mutant is caught by a test
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/mutation.py`

## trace.py trace

The requirements traceability matrix: every requirement a case states, what checks it (a flown scenario's metric, the design loop's budget or mode flights, the reference slew's profile) and what the latest stored result says. --check refuses a metric that neither judges nor says why it only reports, a requirement key the case lacks, and a stated requirement nothing checks; it writes nothing. A refusal or a requirement not met that the owner keeps open by name (docs/OPEN_FINDINGS.toml) still reads REFUSED or not met, with the entry beside it, and does not fail --check; an entry that names nothing trace finds (stale) does.

    python3 tools/trace.py [--check]

**Steps**

1. read the cases, the scenarios and the mode catalogue
2. map each stated requirement to its checks and their latest stored verdicts
3. write the matrix (or, with --check, refuse what is undecided or unchecked)

- **Reads:** `matlab_sils/cases/`; `matlab_sils/data/scenarios/`; `matlab_sils/data/modes/`; `matlab_sils/store/results_engine/`; `matlab_sils/store/pipeline/`; `docs/OPEN_FINDINGS.toml`
- **Writes:** `results/TRACEABILITY.md`; `results/traceability.json`
- **Starts:** nothing
- **Checks:** every stated requirement is checked by a metric or says why not
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/trace.py`

## pointing_budget.py pointing-budget

The absolute pointing error budget (SPEC rows gp_0 to gp_5) of each fine-pointing scenario: knowledge and control from the scenario's Monte Carlo campaign where one flew it (its stored summary, by the interpretation the requirement is read by), else from one flight on today's engine, payload alignment from the product, thermal distortion from the case, rotor jitter from the engine, added by their error classes against req.ape (biases linearly, random terms in quadrature, periodic terms at their peak; S13.6, DR-pnt-001), the room req.ape leaves for alignment and thermal, and the RPE row where the case states req.rpe and its window. A term nobody states keeps the budget incomplete and is named with what would state it (DR-pnt-002).

    python3 tools/pointing_budget.py

**Steps**

1. fly each fine-pointing scenario once with the jitter term added (and the RPE over the case's window, when the case states req.rpe and meta.window.req.rpe)
2. find the scenario's Monte Carlo campaign, if one flew it, and its flown APE and AKE
3. ask the engine for each run's budget (adcs results budget): pnt's methods over the flown values, the product's payload alignment, the case's thermal distortion and req.ape: the terms by their classes, the room, the verdict and the RPE row
4. write the budget page

- **Reads:** `matlab_sils/data/scenarios/`; `matlab_sils/cases/`; `matlab_sils/data/products/`; `matlab_sils/store/results_engine/campaigns/*/summary.json`
- **Writes:** `results/POINTING_BUDGET.md`; `results/pointing_budget.json`
- **Starts:** `engine/target/release/adcs`
- **Checks:** the budget's total against the required pointing error
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/pointing_budget.py`

## export_catalogue.py export-catalogue

The catalogue, scenarios, campaigns and trades from TOML to the JSON the MATLAB twin and the engine read. --check says which JSON has drifted from its TOML, and changes nothing.

    python3 tools/export_catalogue.py [--check]

**Steps**

1. read every TOML source
2. write (or, with --check, compare) the JSON

- **Reads:** `catalogue/`; `scenarios/`; `campaigns/`; `trades/`
- **Writes:** `matlab_sils/data/*/<id>.json`; `matlab_sils/data/families.json`; `matlab_sils/data/classes.json`
- **Starts:** nothing
- **Checks:** --check: every JSON is its TOML
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/export_catalogue.py`

## nodes_doc.py nodes-doc

docs/NODES.md and docs/CATALOGUE.md from the node registry and the datasheet catalogue.

    python3 tools/nodes_doc.py

**Steps**

1. read the node registry and the catalogue
2. write both documents

- **Reads:** `matlab_sils/data/pipeline/nodes.json`; `matlab_sils/data/catalogue/`
- **Writes:** `docs/NODES.md`; `docs/CATALOGUE.md`
- **Starts:** nothing
- **Checks:** the docs are their registries
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/nodes_doc.py`

## components_doc.py components-doc

docs/COMPONENTS.md: every sensor and actuator, the model the SILS flies, and its processing chain.

    python3 tools/components_doc.py

**Steps**

1. read the component files
2. write the document

- **Reads:** `catalogue/components/`
- **Writes:** `docs/COMPONENTS.md`
- **Starts:** nothing
- **Checks:** the doc is its registry
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/components_doc.py`

## catalogue.py catalogue

Re-derive each bought wheel's and CMG's modelling block from its datasheet numbers (never guessed), by the catalogue's method through the engine (adcs design derive), then the catalogue document. --check says which file's block is not what its datasheet gives, and writes nothing.

    python3 tools/catalogue.py [--check]

**Steps**

1. ask the engine for every model's derivation (catalogue_datasheet_derive's method)
2. write each file's derived block, its selectable flag and what it misses, and say in words what was assumed (or, with --check, compare)
3. write docs/NODES.md and docs/CATALOGUE.md

- **Reads:** `matlab_sils/data/catalogue/`
- **Writes:** `matlab_sils/data/catalogue/*.json`; `docs/CATALOGUE.md`
- **Starts:** nothing
- **Checks:** each modelling block re-derived from its datasheet numbers, never guessed; --check: every file is what its datasheet gives
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/catalogue.py`

## verify_nodes.py verify-nodes

Node-by-node verification of the design loop: each decision recomputed from the node's stored inputs, not trusted from its verdict. A failing check the owner keeps open by name (docs/OPEN_FINDINGS.toml) still reads FAIL, with the entry beside it, and does not fail the run; an entry that names no failing check (stale) does.

    python3 tools/verify_nodes.py [case ...]

**Steps**

1. read every node's outputs per case
2. recompute each decision and compare
3. hold the failures against the open-findings register
4. exit non-zero when a check fails that no entry keeps open, or an entry is stale

- **Reads:** `matlab_sils/data/pipeline/nodes.json`; `matlab_sils/store/pipeline/`; `docs/OPEN_FINDINGS.toml`
- **Writes:** `results/NODE_VERIFICATION.md`; `results/node_verification.json`
- **Starts:** nothing
- **Checks:** each design-loop decision recomputed from its stored inputs
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/verify_nodes.py`

## open_findings.py open-findings

The open-findings register (docs/OPEN_FINDINGS.toml): the failures the owner has decided to release with, each named exactly by its check and text, with the requirement, the stated and measured values, the diagnosis, the owner, the date and words of the decision and the ways to improve it. Lists the register; --check refuses an entry that is not well formed. trace and verify-nodes read it.

    python3 tools/open_findings.py [--check]

**Steps**

1. read the register
2. refuse an entry missing a field, naming an unknown check, with a date that is not one, or named twice
3. list the entries

- **Reads:** `docs/OPEN_FINDINGS.toml`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** every entry well formed; trace --check and verify-nodes hold each entry to a failure that is still there
- **Undo:** It writes nothing.
- **Code:** `tools/open_findings.py`

## rescore.py rescore

Re-judge stored runs against the case files as they are now: a changed requirement changes a verdict, not a trajectory.

    python3 tools/rescore.py [--dry-run]

**Steps**

1. read every stored metric record
2. apply the case's current requirement
3. recompute campaign statistics

- **Reads:** `matlab_sils/store/`; `matlab_sils/cases/`
- **Writes:** the stored manifests and summaries (not with --dry-run)
- **Starts:** nothing
- **Checks:** each stored run against the case as it is now
- **Undo:** --dry-run changes nothing. Otherwise run it again against the earlier case files to restore the verdicts.
- **Code:** `tools/rescore.py`

## floquet.py floquet

Floquet multipliers of the coils-only nadir loop: the certificate that the periodic magnetic control is stable. The certificate is ctl's method (ctl_floquet_certificate, docs/S7_INVENTORY.md S7.15b), which the tool asks the engine for: it reads the inputs and writes the answers.

    python3 tools/floquet.py <case>

**Steps**

1. build each law's flight parameters (adcs params) and read the selected family's nadir channels
2. ask the design's method for the reference frame and each law's multipliers and verdict (adcs design call floquet::fq_frame, floquet::fq_certify)
3. write the multipliers and the verdict

- **Reads:** `matlab_sils/cases/<case>.csv`; `matlab_sils/store/pipeline/<case>/families.json, selection.json`; the selected family's mission channels; the flight-software parameters
- **Writes:** `matlab_sils/store/pipeline/<case>/floquet.json`; `matlab_sils/store/pipeline/<case>/floquet/ (each law's scenario and blob)`
- **Starts:** adcs params; adcs design call
- **Checks:** the multipliers lie inside the unit circle (the periodic loop is stable)
- **Undo:** Delete the floquet.json it wrote.
- **Code:** `tools/floquet.py`

## margins.py margins

The gain, phase, modulus and delay margins of each mode's closed loop (detumble, nadir hold, fine hold, slew), axis by axis, from the loop's linearisation with the flight software's gains, its rate filter and its sampling delay (S13.7, T1, DR-ctl-002, the developer's proposal, unsigned). The margins are ctl's method (ctl_margin_loops), which the tool asks the engine for; a mode with no linear loop is refused by name; the magnetic pointing loops are the Floquet certificate's. Reported, never judged or tuned.

    python3 tools/margins.py [scenario ...]

**Steps**

1. build each scenario's flight parameters (adcs params) and decode them
2. ask the design's methods for each mode's loop gains, delay and margins (adcs design call margins::mg_attitude_gains, mg_detumble_loop, mg_rotor_delay, mg_margins)
3. write the margins, or with scenario names print them only

- **Reads:** `matlab_sils/data/scenarios/`; `matlab_sils/cases/<case>.csv`; `matlab_sils/store/pipeline/<case>/floquet.json`; the flight-software parameters
- **Writes:** `results/MARGINS.json`; `results/MARGINS.md (not when scenarios are named)`
- **Starts:** adcs params; adcs design call
- **Checks:** a mode with no phase margin says 'no margin', a law with no linear loop is refused by name, never given a number
- **Undo:** Delete results/MARGINS.json and results/MARGINS.md.
- **Code:** `tools/margins.py`

## sensitivity.py sensitivity

Which dispersions drive each requirement an edge campaign judges, and the corner of the dispersions' box most adverse to it (S13.9, T2 then A9, DR-vv-006, the developer's proposal, unsigned). Morris screening (r trajectories on p levels), the Sobol indices when Morris ranks more than the stated number of factors (flown only with --sobol), and a seeded search within a budget of runs from a sign table, each flown on the campaign's own adverse run; the sample sizes are the design's stated parameters (vv_param_*) and the statistics its method (vv_sensitivity_search). The corners found are stated in the edge campaigns by a design revision, never written by the tool. Reported, never tuned.

    python3 tools/sensitivity.py [CAMPAIGN ...] [--jobs N] [--sobol] [--out DIR]

**Steps**

1. read the sample sizes the design states (matlab_sils/data/stated.json)
2. draw the Morris trajectories from the campaign's search seed and fly them on its first adverse run
3. ask the design for mu*, mu and sigma of each factor per judged metric (adcs design call sensitivity::sa_morris) and whether Sobol is owed (sa_screen)
4. for each judged metric, search the corners on its own adverse run from the sign table (sa_adverse_side, sa_worst)
5. write the report

- **Reads:** `matlab_sils/data/campaigns/edge_*.json`; `matlab_sils/data/scenarios/`; `matlab_sils/data/stated.json`; `matlab_sils/cases/<case>.csv`
- **Writes:** `results/sensitivity.json`; `results/SENSITIVITY.md`; `build/sensitivity/ (each run's folder, removed when read)`
- **Starts:** adcs run; adcs design call
- **Checks:** tests/test_s13_9_sensitivity.py: Morris ranks y = x1 + 10 x2 + 0 x3 by its coefficients, the Ishigami indices, the adverse corner of y = 3 - x1 + x2 is (lo, hi), the same seed finds the same corner within the budget
- **Undo:** Delete results/sensitivity.json and results/SENSITIVITY.md.
- **Code:** `tools/sensitivity.py`

## attribution.py attribution

The failing runs of the Monte Carlo campaigns, attributed (S13.10, S1). Each failing run of a stored campaign is flown again as drawn, once with each dispersion at nominal (its settings dropped, the run's stream and every other draw unmoved) and once with every dispersion at nominal; the named driver of a requirement the run fails is the dispersion whose reset makes it pass, else 'no single driver', or 'fails at nominal' when the nominal run fails it too. A seeded control run (mc_slew_cmg run 1 with its residual dipole forced) is attributed first and must name its forced cause. Reported, never tuned.

    python3 tools/attribution.py [CAMPAIGN ...] [--jobs N] [--runs K,K,..] [--no-control]

**Steps**

1. attribute the seeded control run
2. read each campaign's failing runs from its stored summary
3. fly the campaign's nominal run (every dispersion at nominal, run 1's stream)
4. fly each failing run as drawn, with each dispersion at nominal and with every one at nominal
5. name the drivers and write the report after every batch

- **Reads:** `matlab_sils/data/campaigns/mc_*.json`; `matlab_sils/store/results_engine/campaigns/*/summary.json`; `matlab_sils/data/scenarios/`; `matlab_sils/cases/<case>.csv`
- **Writes:** `results/attribution.json`; `results/ATTRIBUTION.md`; `build/attribution/ (each run's folder, removed when read)`
- **Starts:** adcs run
- **Checks:** tests/test_s13_10_attribution.py: a reset drops exactly that dispersion's settings, the reset that makes a run pass is its driver, a stand-in flight names its driver, the engine's control run with a forced residual dipole names it
- **Undo:** Delete results/attribution.json and results/ATTRIBUTION.md.
- **Code:** `tools/attribution.py`

## stat_regression.py stat-regression

Statistical regression and convergence of the Monte Carlo campaigns (S13.10, TS10). baseline persists every stored Monte Carlo campaign's per-run values of each judged metric with its percentiles and Clopper-Pearson bounds; check holds the stored campaigns to it by the two-sample Kolmogorov-Smirnov and Anderson-Darling tests at the stated level (a move fails unless declared in the baseline); reduced is the nightly reduced Monte Carlo (the first vv_param_reduced_runs runs of each campaign flown on this engine against the baseline); convergence shows the running 99.73rd percentile against the exact bootstrap interval of the percentile. Every statistic is the design's (vv_statistical_regression).

    python3 tools/stat_regression.py baseline|check|reduced|convergence [CAMPAIGN ...] [--runs N] [--jobs J]

**Steps**

1. read the level and the reduced size the design states (matlab_sils/data/stated.json)
2. baseline: take each stored campaign's values, percentiles and bounds
3. check or reduced: compare each judged metric with the baseline (adcs design call statreg::sr_ks_2samp, sr_ad_2samp)
4. convergence: the running percentile and its bootstrap interval (statreg::sr_running, sr_quantile_interval)
5. write the report (reduced, convergence)

- **Reads:** `matlab_sils/store/results_engine/campaigns/*/summary.json`; `matlab_sils/data/campaigns/mc_*.json`; `matlab_sils/data/stated.json`; `results/stat_baseline.json`
- **Writes:** `results/stat_baseline.json (baseline)`; `results/stat_regression.json`; `results/STAT_REGRESSION.md`; `build/stat_regression/ (reduced: each run's folder, removed when read)`
- **Starts:** adcs run; adcs design call
- **Checks:** tests/test_s13_10_statistics.py: KS and Anderson-Darling equal SciPy's, a re-fly's p above 0.01 and a dispersion scaled 1.5x below it, the exact bootstrap interval against SciPy's binomial and a NumPy bootstrap, the running p99.73 of 1,109 lognormal draws inside its interval
- **Undo:** Delete results/stat_regression.json and results/STAT_REGRESSION.md; results/stat_baseline.json is taken again with baseline.
- **Code:** `tools/stat_regression.py`

## credibility.py credibility

The credibility of each model the simulator flies (S13.13, T3/A13, DR-vv-007, the developer's proposal, unsigned), in the manner of NASA-STD-7009B: verification, validation, input pedigree, uncertainty and robustness, each a level from 0 to 4 read from the repository's evidence only, the overall level the minimum. No validation above 1 without an independent referent (results/referents.json); a comparison that fails its bound lifts nothing; a level whose evidence file is missing, or whose model names a row the file does not have, is refused by name. Every level is the design's (vv_credibility); which evidence belongs to which model is the tool's stated table (MODELS). --check holds the committed table to the evidence and writes nothing. Flies nothing.

    python3 tools/credibility.py [--check]

**Steps**

1. read the evidence files (the outside-reference ledger, the referents, the twin's parity, the campaigns, parts, products, cases and decision records, the pointing budget, the campaigns' convergence, the sensitivity screening, the attribution)
2. count, model by model, what each factor's rule takes
3. ask the design for each level and the overall (adcs design call credibility::cred_*)
4. write the table and the page, or (--check) compare them with the committed ones

- **Reads:** `docs/references.toml`; `results/referents.json`; `results/engine_parity.json`; `matlab_sils/data/campaigns/*.json`; `matlab_sils/data/scenarios/`; `matlab_sils/data/products/`; `matlab_sils/data/parts/`; `matlab_sils/cases/<case>.csv`; `design/decisions/DR-*.toml`; `results/pointing_budget.json`; `results/stat_regression.json`; `results/sensitivity.json`; `results/attribution.json`; `matlab_sils/data/stated.json`
- **Writes:** `results/CREDIBILITY.json`; `results/CREDIBILITY.md`
- **Starts:** adcs design call
- **Checks:** tests/test_s13_13_credibility.py: every model has five factors and the overall is the minimum; a model with no passing independent referent reads validation 0 or 1, the failing drag comparison lifts nothing, with no referent at all every model reads 1; removing the propagator's Orekit referents drops its validation to 1 and its overall to the minimum factor (2 to 1 when every input is sourced), each level read from the evidence files by the stated rule
- **Undo:** Delete results/CREDIBILITY.json and results/CREDIBILITY.md.
- **Code:** `tools/credibility.py`

## run_matrix.py run-matrix

The whole MATLAB-twin test matrix in GNU Octave on N workers, longest jobs first; campaigns and trades collected at the end.

    python3 tools/run_matrix.py --workers N [--only scenarios|campaigns|trades|solutions]

**Steps**

1. list every scenario, campaign run and trade job
2. run them on N Octave workers
3. collect and plot the campaigns and trades

- **Reads:** `matlab_sils/data/`
- **Writes:** `matlab_sils/store/results/`; `matlab_sils/store/trades/`; `matlab_sils/store/logs/`
- **Starts:** octave-cli
- **Checks:** every job of the twin's matrix finishes and passes
- **Undo:** Delete the store folders it wrote.
- **Code:** `tools/run_matrix.py`

## twin_refly.py twin-refly

The MATLAB twin's stored runs flown again by the twin of today (docs/S7_INVENTORY.md S7.17): every scenario and every campaign the store holds, each staged and then put in place of the old one (never two full copies). Resumable: a run already swapped in or staged is skipped, a run cut short goes on from its checkpoint. status says what is flown, staged, running and left.

    python3 tools/twin_refly.py status | run [--workers N] [--only ID ...] [--singles | --campaigns]

**Steps**

1. list the scenarios and the campaigns the store holds, less those the twin of today flew (its manifest's engine, a campaign's refly.json)
2. fly each in GNU Octave, N at a time, shortest first, into matlab_sils/store/refly/<id> with a checkpoint
3. put each whole run in place of the old one; collect a campaign's runs (summary, runs table, figures) when every run is in

- **Reads:** `matlab_sils/data/scenarios/`; `matlab_sils/data/campaigns/`; `matlab_sils/store/results/`
- **Writes:** `matlab_sils/store/results/<id>/ (each run, in place of the old one)`; `matlab_sils/store/refly/ (staging, logs, checkpoints, progress.log)`
- **Starts:** octave-cli
- **Checks:** a run that fails is named in progress.log and left to fly again
- **Undo:** The old runs are replaced, not kept: `git checkout -- matlab_sils/store/results` puts back the committed manifests and summaries; rm -r matlab_sils/store/refly drops the staging.
- **Code:** `tools/twin_refly.py`

## tokens.py tokens

The token ledger (docs/PLAN_2_0.md "Working economy"): what each piece of work cost, on which model tier, and whether it ran on the tier .claude/model_policy.toml gives its kind of work. report reads this project's Claude Code transcripts: the main session by tier and day, its context size and cold wakes, and every agent; record keeps the agents in the committed ledger, since transcripts go with the container.

    python3 tools/tokens.py report | record [--stage SN] | ledger [--stage SN] | checked AGENT ok|failed

**Steps**

1. read the transcripts: each reply's usage in the main session, each agent's description, model and total tokens
2. classify each agent's work by its description against the policy's kinds, and weigh its tokens by the tier's weight
3. report, or add the agents not yet in results/token_ledger.csv, or sum the ledger by stage, kind and tier

- **Reads:** `~/.claude/projects/<this folder>/*.jsonl`; `.claude/model_policy.toml`; `results/token_ledger.csv`
- **Writes:** `results/token_ledger.csv (record, checked)`
- **Starts:** nothing
- **Checks:** tests/test_model_policy.py holds the policy, the agents' tiers and the transcript reading
- **Undo:** git checkout -- results/token_ledger.csv
- **Code:** `tools/tokens.py`

## verify_work.py verify-work

A piece of work checked by the files it changed (docs/PLAN_2_0.md "Working economy"): the checks .claude/model_policy.toml [[paths]] gives each changed file, the checks of its kind of work, and the parity gate when the design, a generator or the engine moved. How a light or standard agent's work is proven before anyone reads it.

    python3 tools/verify_work.py --since REV [--kind KIND] [--list] [--agent ID]

**Steps**

1. list the files changed since REV (and the untracked ones)
2. pick each file's checks by the first glob that matches it, and the kind's checks
3. run them through tools/check_all.py and the policy's own checks; with --agent, mark the agent in the token ledger

- **Reads:** `.claude/model_policy.toml`; git
- **Writes:** `results/token_ledger.csv (with --agent)`
- **Starts:** the checks it picks
- **Checks:** exit status 1 when a check fails
- **Undo:** nothing to undo but the ledger mark: git checkout -- results/token_ledger.csv
- **Code:** `tools/verify_work.py`

## fswcfg.py fswcfg

Decode and check a flight-software parameter blob (adcs-fswcfg/1) and print every field as JSON.

    python3 tools/fswcfg.py <blob>

**Steps**

1. check the magic, length and CRC-32
2. decode each field in table order

- **Reads:** the blob; `fsw/params/params.toml`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** the blob's format and CRC-32
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `tools/fswcfg.py`

## trinetra.py explain

This registry: every command, what it does before it does it; `why` names the command that writes a file; `status` puts the evidence debt first (unconfirmed algorithms, synthetic parts, unselectable catalogue models, engine-twin disagreements, failing design-loop checks); `docs` writes docs/COMMANDS.md.

    python3 tools/trinetra.py list | explain <command> | why <file> | status | docs [--check]

**Steps**

1. read docs/commands.toml
2. print, explain, or write the document

- **Reads:** `docs/commands.toml`
- **Writes:** `docs/COMMANDS.md (docs only)`
- **Starts:** nothing
- **Checks:** docs --check: docs/COMMANDS.md is this registry
- **Undo:** docs: It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it. The rest writes nothing.
- **Code:** `tools/trinetra.py`

## carry_over.py carry_over

Carries everything the repository already says into a seeded design folder's node files (docs/RELEASE_PLAN.md P8): the spec's seed content into the nodes' own fields, each physics relation as pseudocode with what it calls and where it runs, the case keys and suppliers of declared values, the KPIs' senses and metrics, the algorithms' parameters, the tree's notes; names the internal layer-3 rows and adds the rows a discipline had no node for, from design/carry.toml. Each item is marked with its origin; a field already written is never replaced; what is still missing is listed in each node (status.gaps) with its owner team. --check seeds and carries into a temporary folder and checks every file and rule.

    python3 tools/carry_over.py DIR | --check | --report DIR

**Steps**

1. read the registries and design/carry.toml
2. name the internal rows and add the new rows in the group files
3. fill each node file, never replacing a written field
4. list each node's gaps and owner team

- **Reads:** `spec/plan/`; `spec/physics/`; `fsw/pseudocode/`; `catalogue/algorithms/`; `design/carry.toml`; `design/groups.toml`; DIR
- **Writes:** `DIR/structure/*.group.tndb`; `DIR/nodes/*.node.tndb`
- **Starts:** nothing
- **Checks:** --check: every file and structure rule after the carry, design/carry.toml against the code
- **Undo:** Seed a fresh folder (it is for a folder nobody has edited yet); a field already written is never replaced, so carrying again changes nothing.
- **Code:** `tools/carry_over.py`

## check_all.py check-all

Every check the repository has, one line each with a verdict: the Python tests, the generated files, the C and Rust flight software, the engine, the specification package and the stored design loop; --octave adds the MATLAB twin's suites.

    python3 tools/check_all.py [--octave] [--only NAME...]

**Steps**

1. run each check in turn, showing what it proves
2. report a check whose program is missing as not run, never as passed
3. print the table and exit 1 if any check failed

- **Reads:** the repository
- **Writes:** `fsw/build/, fsw-rs/target/, engine/target/ (the builds the tests need)`
- **Starts:** python3; make; gcc; cargo; octave-cli (with --octave)
- **Checks:** every check the repository has
- **Undo:** It writes only build folders and generated reports; delete the build folders, `git checkout` the reports.
- **Code:** `tools/check_all.py`

## kit.py kit

The tool as a team member gets it: the programs beside exactly the files they read (data, cases, the ephemeris), with VERSION and the first-run documents; --files-only leaves the programs out, for the Python package.

    python3 tools/kit.py [--bin DIR] [--out DIR] [--files-only]

**Steps**

1. empty the output folder
2. copy the release-built programs (the desktop app named for Windows when it is a .exe)
3. copy data/, cases/ and the DE440 ephemeris
4. write VERSION with each part's version, and the documents

- **Reads:** `engine/target/<target>/release/ (or --bin)`; `matlab_sils/data, matlab_sils/cases, the ephemeris`; `docs/START_HERE.md, FIRST_RUN.md, COMMANDS.md`
- **Writes:** `dist/kit/trinetra-adcs-<version>/ (or --out)`
- **Starts:** nothing
- **Checks:** the kit holds exactly the files its programs read
- **Undo:** Delete the kit folder from dist/.
- **Code:** `tools/kit.py`

## make_icon.py make-icon

Draw the desktop app's icon (three eyes on an orbit) as PNG, ICO and ICNS; run only to change it.

    python3 tools/make_icon.py

**Steps**

1. draw the icon at 1024 px
2. write the PNG, the multi-size ICO and the ICNS

- **Reads:** nothing
- **Writes:** `engine/crates/trinetra-app/icon/trinetra.png, .ico, .icns`
- **Starts:** nothing
- **Checks:** the icon files are written at every size
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/make_icon.py`

## macapp.py macapp

The macOS desktop app, TRI-NETRA ADCS.app, from a macOS kit: the app program in Contents/MacOS, the kit's data in Contents/Resources, the icon, Info.plist and PkgInfo. The release workflow signs it and zips it.

    python3 tools/macapp.py --kit <macOS kit> [--out DIR]

**Steps**

1. refuse a kit with no trinetra-app program
2. empty <out>/TRI-NETRA ADCS.app
3. copy the program, the data and the documents, the icon
4. write Info.plist (name, version, bundle id) and PkgInfo

- **Reads:** the macOS kit; `engine/crates/trinetra-app/icon/trinetra.icns`
- **Writes:** `dist/app/TRI-NETRA ADCS.app (or --out)`
- **Starts:** nothing
- **Checks:** the app bundle's layout
- **Undo:** Delete the .app from dist/.
- **Code:** `tools/macapp.py`

## build_wheel.py build-wheel

One Python package for every computer: the front end (python/trinetra_adcs), the engine and the desktop app for each system given, and the data; it installs trinetra-adcs and trinetra-adcs-app and compiles nothing.

    python3 tools/build_wheel.py --kit <files-only kit> --bin SYSTEM=DIR... [--out DIR] | --selftest

**Steps**

1. check the kit and the systems
2. write every file with its executable bit and its SHA-256 in RECORD
3. write METADATA, WHEEL and the entry points
4. verify the RECORD against the wheel

- **Reads:** `python/trinetra_adcs/`; a files-only kit; each system's adcs and trinetra-app
- **Writes:** `dist/trinetra_adcs-<version>-py3-none-any.whl (or --out)`
- **Starts:** nothing
- **Checks:** the wheel's RECORD, entry points and executable bits
- **Undo:** Delete the wheel from dist/.
- **Code:** `tools/build_wheel.py`

## adcs-sim scenario-schema

The scenario schema for the MATLAB twin: every scenario key the engine reads, with its type, written from the engine's own table so the twin refuses exactly what the engine refuses.

    ADCS_WRITE_SCHEMA=1 cargo test -p adcs-sim schema_json   (in engine/)

**Steps**

1. serialise the engine's scenario schema (engine/crates/adcs-sim/src/schema.rs)
2. write it when asked; otherwise fail the test if the file differs

- **Reads:** `engine/crates/adcs-sim/src/schema.rs`
- **Writes:** `matlab_sils/data/scenario_schema.json`
- **Starts:** cargo
- **Checks:** the schema is every key the engine reads
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `engine/crates/adcs-sim/`

## pcode.py pcode

Pseudocode v2 (docs/PSEUDOCODE_V2.md): check a file (units, types, every output set, no recursion), run a function in the interpreter, and write or check everything it makes of itself: the language's self-test as a Rust crate and a MATLAB package with test vectors from the interpreter, the flight algorithms (fsw/pseudocode/*.pc) as test vectors for the C and Rust flight software, the MATLAB runtime, and the browser checker page. gen --check also holds the physics (spec/physics/*.pc, whose code tools/engine_build.py writes into adcs-relations) to spec/plan/physics.toml; fixtures runs the seeded, sourced test vectors of the physics rows.

    python3 tools/pcode.py check FILE... | run FILE... --fn NAME --args JSON | gen [--check] | fixtures

**Steps**

1. check the pseudocode
2. translate it to Rust and MATLAB
3. draw test vectors from the interpreter
4. write or compare every generated file

- **Reads:** `spec/physics/`; `design/pcode_selftest/`; `fsw/pseudocode/`; `design/js/pcode.js`; `design/js/pcode_gen.js`; `design/js/pcode_check.template.html`; `spec/plan/physics.toml`; `spec/plan/seed_content.toml`
- **Writes:** `engine/crates/pcode-selftest/`; `matlab_sils/+asils/+pcselftest/`; `matlab_sils/+asils/+pc/`; `matlab_sils/data/pcselftest_vectors.json`; `fsw/tests/pcode_vectors.txt`; `design/pcode_checker.html`
- **Starts:** node
- **Checks:** units, types, every output set, no recursion; gen --check: everything generated is current; fixtures: every seeded test vector within its tolerance
- **Undo:** check and run: nothing. gen: It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/pcode.py`

## pages.py pages

The offline page: the application as a page (apps/TRI-NETRA.html, the shell; the 1.0 pages TRI-NETRA Files, Node and Group were removed in S8.16b), one HTML file that runs from disk, with SQLite in WebAssembly, the fonts and the component set inside it and nothing loaded from anywhere. check builds it into a scratch folder and refuses a vendored file that is not the pinned one, a page that makes its own controls or styles, and anything that would load from an outside host.

    python3 tools/pages.py build [--out DIR] | check

**Steps**

1. check the vendored files against design/vendor/VENDOR.toml
2. inline the stylesheet with its fonts, SQLite with its WebAssembly, and the page's modules
3. hold the page to the rules
4. write it (build) or throw it away (check)

- **Reads:** `design/pages/`; `design/js/`; `design/css/`; `design/vendor/`
- **Writes:** `build/pages/`
- **Starts:** nothing
- **Checks:** vendored files pinned, one component set, no outside hosts
- **Undo:** Delete build/pages/.
- **Code:** `tools/pages.py`

## groupcode.py groupcode

Each group's code, wired from its nodes (docs/RELEASE_PLAN.md P10, docs/GENERATORS.md): wire puts every computing row's pseudocode into a module per group (design/groups/, with shared.pc for what several groups call alike, and a wire file naming each row's function and its own test vectors), from a design folder's design.tndb or from the design as seeded and carried (the test apps that deliver built were removed in S8.16). The code itself is generated from the wiring by tools/engine_build.py gen (engine/crates/adcs-relations and +asils/+relations, folded with the design's relations, each relation once; S7.16) and tested by cargo test -p adcs-relations.

    python3 tools/groupcode.py wire [--design DIR] [--check]

**Steps**

1. wire: read the design's nodes, group their pseudocode, refuse a function written two ways

- **Reads:** `DIR/design.tndb or the seeded and carried design`; `design/groups/`
- **Writes:** `design/groups/`
- **Starts:** node
- **Checks:** wire --check: the wiring is current (tools/engine_build.py gen --check holds the code generated from it)
- **Undo:** wire writes generated files only: `git checkout -- design/groups` puts back the committed ones, or run it again.
- **Code:** `tools/groupcode.py`

## engine_wasm.py engine-wasm

The engine in the page (docs/S8_INVENTORY.md S8.14, decision D2): the time engine with the Rust flight software (engine/crates/adcs-web) built for wasm32-unknown-unknown, with the same toolchain as the relations crate's WebAssembly (cargo and rustup's target; a missing target is refused by name); page writes every offline page (tools/pages.py build) with the engine in the shell, apps/TRI-NETRA.html, gzip-compressed and base64-encoded in its place (<script id="tn-engine-wasm">), so the page flies a case of the design it has open from disk, with no installed application. The installed application's copy of the shell keeps the place empty (it flies the native engine). What the page flies is held to the native engine by tests/test_engine_wasm.py (DR-vv-003: a run on another libm).

    python3 tools/engine_wasm.py build [--out FILE] | page [--out DIR]

**Steps**

1. cargo build --locked --release --target wasm32-unknown-unknown -p adcs-web --lib
2. page: build every offline page (tools/pages.py)
3. page: put the engine (gzip, base64) in the shell's place for it, hold the page to no outside hosts and its size

- **Reads:** `engine/crates/adcs-web, adcs-sim, adcs-sim-core, adcs-pop, adcs-fsw-abi, fsw-rs (the engine's sources)`; `design/pages/, design/js/, design/vendor/ (the pages)`
- **Writes:** `engine/target/wasm32-unknown-unknown/release/adcs_web.wasm`; build: FILE (--out); `page: DIR/*.html and DIR/apps/TRI-NETRA.html (default build/pages)`
- **Starts:** cargo build --target wasm32-unknown-unknown -p adcs-web
- **Checks:** the shell has one place for the engine; the page with it loads nothing from outside and is at most 6 MB
- **Undo:** It writes build outputs only: delete build/pages (or DIR) and engine/target/wasm32-unknown-unknown.
- **Code:** `tools/engine_wasm.py`

## done_when.py done-when

S8's done-when, line by line (docs/S8_INVENTORY.md S8.15): docs/S8_DONE_WHEN.toml names, for every done-when line of the plan (S8), every workflow W1-W16, every row of bringing data in (section 7), every ease-of-use point (section 8), every workspace (section 4) and every capability step S8.3-S8.14, the tests that drive it installed (through trinetra-app) and as a page (apps/TRI-NETRA.html, file://) and on which data. check refuses, by name, a source line the ledger lacks, a line no source holds, a test that does not exist, a mode with no test and no reason (D2's page refusals name their test), a line on one data alone without why; a line owed is said by name (--strict fails on it). run runs every Python test the ledger names and fails one that is skipped (CI's done-when job).

    python3 tools/done_when.py check [--strict] | list | run [--only TEXT...]

**Steps**

1. read the sources (docs/PLAN_2_0.md, docs/OPERATING_2_0.md, docs/S8_INVENTORY.md) and the ledger
2. find each named test in its file (Python by its class and method, a browser test by its title)
3. run: python -m unittest of every named test, TRINETRA_REQUIRE_OILS=1

- **Reads:** `docs/S8_DONE_WHEN.toml`; `docs/PLAN_2_0.md, docs/OPERATING_2_0.md, docs/S8_INVENTORY.md`; `tests/*.py, tests/browser/*.test.mjs`
- **Writes:** nothing (check, list); run: what the tests write, in temporary folders
- **Starts:** `run: the named tests (the browser tests need Node.js, Playwright with Chromium, and the release trinetra-app, adcs and tndb)`
- **Checks:** every source line in the ledger, every named test found, every mode driven or its reason given
- **Undo:** It writes nothing.
- **Code:** `tools/done_when.py`

## group.py group

The structure of a design folder (structure/ and nodes/, as tools/seed_design.py writes it and the group app changes it), checked from Python: every node in exactly one group with its node file saying the same group, stage, label and state; every edge kept by the group of the node that reads, from a node that exists and is not archived; every author, contract and stage owner about the group's own nodes and people; no structure action left unfinished. The same rules as the group app's own check (design/js/structure.js), written a second time. verify checks every group's latest sealed release (tools/release.py) and that it is still the group's; impact lists who reads a node, across groups.

    python3 tools/group.py check DIR | list DIR | verify DIR | impact DIR NODE

**Steps**

1. read every group file
2. read every node file and compare it with its group
3. list every problem
4. verify: check every group's latest release with tools/release.py and against the folder
5. impact: follow the edges from a node across groups

- **Reads:** `DIR/structure/`; `DIR/nodes/`; `DIR/releases/`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** the structure rules over a design folder; verify: a release against its group
- **Undo:** It writes nothing.
- **Code:** `tools/group.py`

## evaluate.py evaluate

Every row of the design evaluated for a case, or shown as not computed and why; every KPI closure answered or blocked by name (docs/RELEASE_PLAN.md P13). A row's value is stated by the case (from design.tndb, in SI) or by the design (a stated block's value.number in its output's unit, or value.list), computed by its pseudocode in the interpreter (with the modules it uses) from the rows its inputs name (an element of an array, one output of a supplier's function, in the unit the function takes), or supplied as evidence by the selected design's Monte Carlo; a row computed during a run (its inputs the run's, code.run_inputs) says so; a closure compares its requirement with its evidence or its analysis row in the requirement's sense.

    python3 tools/evaluate.py DIR [CASE ...] [--out DIR] [--check]

**Steps**

1. read the design (merged releases, else the node files) and the case from design.tndb
2. state the case's values on the rows that declare them, in SI, then the design's own stated values
3. take each KPI's evidence from the design loop's Monte Carlo
4. run each method's function (code.function, else the one its id or symbol names) on the rows its inputs name, each supplier in turn
5. answer or block every closure
6. write results/EVALUATION.md and evaluation.json

- **Reads:** `DIR/design.tndb`; `DIR/nodes/`; `spec/plan/kpis.toml`; `spec/plan/case_inputs.toml`; `matlab_sils/store/pipeline/<case>/mc/summary.json`
- **Writes:** `results/EVALUATION.md`; `results/evaluation.json`
- **Starts:** `node design/js/pcode_cli.mjs run`
- **Checks:** every row has a value or a reason; every closure an answer or the row that blocks it; --check: no closure that answered before is blocked now, no stated value lost
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one.
- **Code:** `tools/evaluate.py`

## end_to_end.py end-to-end

Both cases through everything from the design database (docs/RELEASE_PLAN.md P13, docs/END_TO_END.md): the design loop and the case's campaigns with every engine run reading its inputs from design.tndb alone (TRINETRA_DESIGN), every number held to the one stored before, every row and closure evaluated, the traceability.

    python3 tools/end_to_end.py [CASE ...] [--design DIR] [--no-loop] [--no-campaigns] [--jobs N]

**Steps**

1. refuse unless the database holds the data folder's own bytes
2. snapshot the case's numbers
3. fly the design loop and the case's campaigns from the database
4. compare every number, and count the runs naming the database
5. evaluate every row and closure; write the traceability
6. write results/END_TO_END.md and end_to_end.json

- **Reads:** `DIR/design.tndb`; `matlab_sils/store/`
- **Writes:** `matlab_sils/store/pipeline/<case>/`; `matlab_sils/store/results_engine/campaigns/`; `results/END_TO_END.md`; `results/end_to_end.json`; `results/EVALUATION.md`; `results/TRACEABILITY.md`
- **Starts:** `tools/pipeline.py`; `tools/engine.py campaign`; `tools/evaluate.py`; `tools/trace.py`
- **Checks:** the database's inputs are the data folder's (tools/design_inputs.py differences); every run names the database; every number that differs is named
- **Undo:** It re-flies stored runs: `git checkout -- matlab_sils/store results` puts back the committed ones.
- **Code:** `tools/end_to_end.py`

## release_notes.py release-notes

The release notes' generated part (docs/RELEASE_PLAN.md P14): every finding the owner keeps open at the release, from docs/OPEN_FINDINGS.toml, and every known gap from docs/ADCS_GAPS.md, written into docs/RELEASE_NOTES.md between its markers. (The 1.0 shipping table, from tools/delivery.py ship, is no longer made: the delivery path was removed in S8.16.)

    python3 tools/release_notes.py [--check]

**Steps**

1. read the open-findings register and the gap register
2. write the part between the markers

- **Reads:** `docs/OPEN_FINDINGS.toml`; `docs/ADCS_GAPS.md`
- **Writes:** `docs/RELEASE_NOTES.md`
- **Starts:** nothing
- **Checks:** --check: the notes are what the records make
- **Undo:** It writes a generated part only: `git checkout -- docs/RELEASE_NOTES.md`.
- **Code:** `tools/release_notes.py`

## manual.py manual

The application's manual (design/manual/: the journey of a node, the guides for developers and users, the glossary, the guide to the application and to bringing data in, and the tours in tours.toml) written as design/js/manual.js, which the application opens in place with Help, and the journey diagram as design/manual/journey.svg. --check says whether both are current and holds the rules: every page starts with its one line (the explanation standard), every tour target is in its app, every field, choice and set of checks in the apps has help beside it.

    python3 tools/manual.py [--check]

**Steps**

1. read the manual pages and the tours
2. draw the journey
3. write design/js/manual.js and design/manual/journey.svg (or, with --check, compare)
4. check the rules

- **Reads:** `design/manual/`; `design/js/shell_app.js`; `the modules of its screens (tools/manual.py APPS)`; `design/js/node_model.js`
- **Writes:** `design/js/manual.js`; `design/manual/journey.svg`
- **Starts:** nothing
- **Checks:** --check: the manual's pages, tours and field help (see what)
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/manual.py`

## node_catalog.py node_catalog

The node app's catalogue (design/js/node_catalog.js), written from the spec: the units and the quantities each measures, the physics relations, the sources, the evidence metrics and rungs, the provenance and belief words, the tags and every row of the tree with its label, kind, quantity, unit and layer. The node app offers these as its choices, so they are never typed by hand. --check says whether the committed file is current.

    python3 tools/node_catalog.py [--check]

**Steps**

1. read the spec's units, quantities, physics, sources, evidence vocabulary and tree
2. write design/js/node_catalog.js (or, with --check, compare)

- **Reads:** `spec/`
- **Writes:** `design/js/node_catalog.js`
- **Starts:** nothing
- **Checks:** --check: the committed catalogue is current
- **Undo:** It writes generated files only: `git checkout -- <file>` puts back the committed one, or run it again once its source is as you want it.
- **Code:** `tools/node_catalog.py`

## evidence_files.py evidence

The evidence files the closures and the health map read outside the design database, for the cases, as one JSON ({files: {path: JSON}}): the design loop's Monte Carlo and its selection, the campaigns' summaries and the definition of each edge campaign, the metric kinds, and the sensitivity studies. The page computes from this as tools/evaluate.py and tools/health.py do from the same files; the installed app serves the same at /v1/evidence. A file that is not there is not in it.

    python3 tools/evidence_files.py bundle CASE... [--out FILE]

**Steps**

1. find the evidence files of each case in the results store, the campaigns' data and results/sensitivity.json
2. write them as one JSON, to FILE or to standard output

- **Reads:** `matlab_sils/store/`; `matlab_sils/data/campaigns/`; `matlab_sils/data/scenario_schema.json`; `results/sensitivity.json`
- **Writes:** FILE
- **Starts:** nothing
- **Checks:** 
- **Undo:** It writes only the file you name: delete it.
- **Code:** `tools/evidence_files.py`

## evidence_files.py toolbox

The toolbox's pseudocode (fsw/pseudocode/01_*.pc) as design/js/toolbox.js, which the page carries so that it runs the methods that use it as the tools do. --check says whether the committed file is current.

    python3 tools/evidence_files.py toolbox [--check]

**Steps**

1. read the toolbox's pseudocode
2. write design/js/toolbox.js (or, with --check, compare)

- **Reads:** `fsw/pseudocode/`
- **Writes:** `design/js/toolbox.js`
- **Starts:** nothing
- **Checks:** --check: the committed toolbox is current
- **Undo:** It writes a generated file only: `git checkout -- <file>` puts back the committed one, or run it again.
- **Code:** `tools/evidence_files.py`

## release.py release

Sealed group releases (releases/<group>-<version>.tnrel, as the group app seals them), checked from Python: each file passes tools/tndb.py check and is named for its group and version; every node's fingerprint, body fingerprint and the release's fingerprint are the SHA-256 of what they cover; its nodes are the group's as sealed, each confirmed or unconfirmed with why; a confirmed node was checked by someone other than its author and, when it computes, has a test vector from outside the code; the lead's seal names the version and the fingerprint. The same rules as design/js/release.js, written a second time.

    python3 tools/release.py check PATH... | list DIR

**Steps**

1. find the release files (under DIR/releases/ for a folder)
2. check each one
3. list every problem

- **Reads:** `DIR/releases/`; PATH
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** each release file's fingerprints, its nodes, the confirmed rule and the seal
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `tools/release.py`

## drive_pack.py drive-pack

The Drive pack: the application (apps/TRI-NETRA.html, with the engine in WebAssembly) beside the repository's design converted into a 2.0 drive (tools/convert_2_0.py, laid out as tools/drive.py packs it: 21 groups with their baseline releases 0.1, the cases, readable CSVs, guides) and today's design built from it (design.tndb, tools/design_build.py), so the page opens the drive with nothing installed; proposals/ with its NOTE.txt and 3.0.0's guides (docs/OPERATING_3_0.md §15); START HERE.txt and a manifest. Not the example group (its test keys' passphrases are published) and no 1.0 page. --verify checks a Drive folder against the manifest. CI builds it on every push as the trinetra-drive-pack artifact.

    python3 tools/drive_pack.py [--out DIR] [--rev REV] | --verify DIR [--pack MANIFEST.json] [--first-upload]

**Steps**

1. build the engine for WebAssembly and the page with it
2. convert the design and check the conversion
3. build today's design from its releases and check it
4. write START HERE and the manifest

- **Reads:** `design/`; `spec/plan/`; `engine/crates/adcs-web/`
- **Writes:** `dist/trinetra-drive-pack/`
- **Starts:** cargo build --target wasm32-unknown-unknown -p adcs-web
- **Checks:** the conversion checks (tools/convert_2_0.py check_folder); today's design builds with no group left out and checks; tests/test_drive_pack.py; the packed page opens the packed drive in Chromium (tests/test_pages.py ShellBrowser)
- **Undo:** Delete dist/trinetra-drive-pack/.
- **Code:** `tools/drive_pack.py`

## verify_pack.py verify-pack

The Drive pack's standalone verifier: it ships with the release's drive pack and needs nothing but Python 3 (no repository). It checks a pack folder against its MANIFEST.json: every file present with its size and SHA-256, nothing the rules forbid, nothing else but what the application or Drive writes, and every .tndb a sound SQLite file. tools/drive_pack.py --verify runs the same checks and the design schema's on top.

    python3 verify_pack.py PACK_FOLDER [--pack MANIFEST.json] [--first-upload]

**Steps**

1. read the manifest (refused unless it is a Drive pack's)
2. check every listed file and every file not listed
3. open every .tndb read-only and run PRAGMA integrity_check

- **Reads:** the pack folder; `its MANIFEST.json`
- **Writes:** nothing
- **Starts:** nothing
- **Checks:** tests/test_verify_pack.py: copied alone and run with python -I, a sound pack passes and each kind of problem is named
- **Undo:** Nothing to undo: it writes nothing.
- **Code:** `tools/verify_pack.py`

## golden.py golden write

Re-fly the scenarios on the engine (C flight software, the stored seed) and write the golden table: every metric's value and verdict, the algorithms each run names, the toolchain fingerprint and a relative tolerance per metric. A tolerance already in the table is kept.

    python3 tools/golden.py write [--jobs N] [--only scenario ...]

**Steps**

1. one `adcs run` per scenario, on --jobs processes
2. read each run's metrics, verdicts and algorithms
3. write the table with the toolchain fingerprint

- **Reads:** `matlab_sils/data/scenarios/`
- **Writes:** `results/golden.json`
- **Starts:** adcs run; rustc
- **Checks:** every scenario flies
- **Undo:** `git checkout -- results/golden.json` puts back the committed table.
- **Code:** `tools/golden.py`

## golden.py golden check

Re-fly the scenarios and compare with results/golden.json: bit for bit when the toolchain fingerprint is the table's, otherwise each metric within its relative tolerance; a verdict or the algorithms named never has a tolerance. A difference names the scenario, the metric, the stored value and the new one; exit 1 on any.

    python3 tools/golden.py check [--jobs N] [--only scenario ...]

**Steps**

1. one `adcs run` per scenario, on --jobs processes
2. compare each metric, verdict and the algorithms with the table
3. name every difference

- **Reads:** `matlab_sils/data/scenarios/`; `results/golden.json`
- **Writes:** nothing
- **Starts:** adcs run; rustc
- **Checks:** no scenario differs from the table (DR-vv-003)
- **Undo:** It writes nothing.
- **Code:** `tools/golden.py`

## example_group.py example-group

The example group (docs/S8_INVENTORY.md D5): the small drive in tests/fixtures/example_group/ that CI drives the editing workflows on, cut from the converted design: one branch (the group fdir with its frame, mount and three nodes with methods), the flight software's parameter-table block, the case ais_3u, a baseline release sealed by tools/convert_2_0.py, and three TEST keys (an owner, a node engineer, a second person) registered as member keys, their passphrases in the fixture's README. gen writes it, check says whether the committed folder is what gen would make, keys makes the keys that are missing.

    python3 tools/example_group.py gen | check | keys

**Steps**

1. convert the design into a temporary folder
2. cut the groups fdir and fsw to the nodes kept and reseal their baseline releases
3. register the three test keys in fdir's group file and set its subsystem engineer
4. copy the case, the empty folders with their notes and the keys; write the README
5. check every file against the schema

- **Reads:** `design/tree_2_0.toml`; `design/revisions_2_0.toml`; `tests/fixtures/example_group/keys/`
- **Writes:** `tests/fixtures/example_group/`
- **Starts:** `tools/convert_2_0.py`; `node design/js/tnkeys_cli.mjs make-key`
- **Checks:** tests/test_example_group.py: every file and release sound, design_build builds it, the keys open with the README's passphrases, the committed folder equals gen's
- **Undo:** git checkout tests/fixtures/example_group. gen replaces the folder; the keys are kept once made.
- **Code:** `tools/example_group.py`
