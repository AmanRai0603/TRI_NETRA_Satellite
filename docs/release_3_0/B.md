# TRI-NETRA 3.0.0, workstream B: any case, any scenario, algorithm library, 3D

> **Kind:** release notes (stitched into `docs/RELEASE_NOTES.md` at 3.0.0) · **For:** everyone who flies a case
>
> Branch `feat/3.0-B-scenarios-3d`, one stage per pull request into `release/3.0.0` (docs/PLAN_3_0.md §5 B).

## B1 — a scenario flies on any case its product fits (D3, F3)

**In one line:** a scenario's `case` is now its default, not a lock. A scenario flies on any case whose satellite class its
product fits. Any other pairing is refused by name.

- **What decides it.** Each product's catalogue record says which classes it fits (`catalogue/products/*.toml`, `classes`,
  exported to `data/products/*.json`). A scenario fits a case when the case's `meta.class` is in the classes of the scenario's
  product. Aman chose this rule on 19 Dec 2026 from three options: the product's classes, the product's classes narrowed by
  the case's `meta.families`, or a new per-class list of actuator kinds. The design already states the products' classes, so
  this needs no new value. Every shipped product fits `cubesat_3u`.
- **Engine** (`engine/crates/adcs-sim/src/config.rs`): `product_classes` and `check_fits`. `Config::build` refuses a
  scenario whose product does not fit the case's class, or whose product states no class. The check runs after the class's
  body is read, so a blank or unknown `meta.class` keeps its own refusal. The refusal reads, for example: *scenario
  detumble_ais does not fit case X: its product TRN-P-3U-AIS fits cubesat_3u, and the case is a cubesat_6u (meta.class)*.
- **Twin** (`matlab_sils/+asils/config.m`, `fits_`): makes the same check and gives the same refusal, word for word.
  `scenario_schema.json` is unchanged: B1 adds no scenario key.
- **Installed app** (`GET /v1/catalogue`): each case now carries its `class`, and each scenario the `classes` its product
  fits.
- **Pages** (`design/js/scenario_match.js`, new; used by `run.js`, `run_page.js` and `variation.js`): a case's scenario list
  shows its own scenarios first, then the others that fit its class, each marked *made for <case>*. `ais_3u` still lists
  its own 36 first. A case with no scenarios of its own is offered when some scenario fits it. A variation that names a
  scenario not fitting its base is refused in the engine's words.
- **No existing run changes.** Every shipped scenario's own case is of a class its product fits, so every stored run builds
  and flies as before.

**Tested:**
- `tests/inputs.rs` `a_scenario_flies_on_any_case_its_product_fits`: `detumble_ais` builds on `ais_img_3u`, and on a 6U
  copy of `ais_3u` it is refused by name.
- The twin's `t_scenario_fits` makes the same two checks.
- `tests/test_scenario_match.py` runs the pages' module on the regression design. `ais_3u` lists its 36 first, then the 90
  that fit. A 3U case made from the template lists all 126, the AIS ones among them. A 6U case lists none, and the refusal
  names the product's classes.
- The browser test `run.test.mjs` checks the Run screen's order against lists worked out with sqlite.
- The app's route test checks the new catalogue fields.
- `check_all.py --octave --golden --strict`, with the regression and `golden.py check` unchanged.

**Not done:**
- The variation screen (`variation_view.js`) offers the scenarios that fit but does not mark them *made for <case>*.
  `variation.js` gives it the order.
- The scenario editor is B2, which waits for C1's scaffold.

## B4: the record holds the attitude and the position (a check)

**In one line:** `channels.csv` already records the truth attitude quaternion and the position, in both the engine and the
twin. B4 changes no recorder, no channel and no metric. It adds tests that keep those columns there.

- **Already recorded.** The engine (`engine/crates/adcs-sim/src/rec.rs`, `channels`) and the twin (`+asils/+rec/write.m`)
  both write:
  - `q_x, q_y, q_z, q_w`: the truth attitude quaternion, scalar last
  - `r_x_m, r_y_m, r_z_m`: the position in the inertial frame, in metres

  The same columns as before, in the same order. B5's 3D views draw from them. They can also use `sun_x..z` (the Sun's
  direction, inertial), `sun_body_x..z`, `B_x..z_T` (the field, in the body frame), `m_x..z_Am2` (the coil dipole) and
  `w_x..z_degps` (the body rate).
- **Held by tests:**
  - `tests/record.rs` `a_flight_is_judged_recorded_and_shared`: the engine's header holds all seven columns.
  - The twin's `t_engine_parity`: the twin's and the engine's records both hold them. That test still finds the twin and
    the engine identical on every shared channel.

**Tested:**
- The engine's record tests: 3 of 3 pass.
- The twin's `t_engine_parity` in Octave: 67 channels × 101 samples, worst relative difference 0.
- `check_all.py --octave --golden --strict`.
- Metrics and the regression are unchanged, because no recorder or metric code changed.

## B2: the scenario editor

**In one line:** the *Cases and scenarios* screen edits a scenario, saves it as a file of your own, flies it, and shows the
command line that flies the same thing.

**What you can do:**
- Start from any scenario the open design holds, or one you saved before.
- Change:
  - the start mode
  - the initial attitude and rate
  - the algorithm in each slot
  - the faults
  - the environment (epoch, LTAN, solar and geomagnetic activity)
  - the time (step, duration, recording interval)
  - which requirement judges each metric

  The fields and their types come from the design's own `data/scenario_schema.json`. A value the type does not take is
  refused by name, for example *time.dt_s: "soon" is not a number*.
- Pick an algorithm per slot from a dropdown. The dropdown lists only what the engine flies in that slot and the product can
  carry. The algorithms it leaves out are named, each with what the product lacks, for example *rotor_pinv (wheels_or_rings)*
  on the coils-only AIS product.
- **Save.** The installed app checks the scenario as a flight would: its case, its product, the schema and the algorithms.
  It then writes `<store>/scenarios/<id>.json` in the shipped scenarios' format (keys sorted, one-space indent).
- **Fly** a saved scenario. It goes through the same flight code as every run in the app (`routes::fly_one`).
- **Read the same flight from the command line**: `adcs run <base> --set k=v ...`, worked out from what you changed.
  Anything `--set` cannot say is named, never dropped: a changed list (faults, metrics), the case, the product, or a key you
  removed.
- **From a page:** the editor downloads the file instead. It lists every algorithm of the registry by slot and says that the
  product check, saving and flying need the installed app.

**Owner decisions (Aman, 19 Dec 2026):**
- A saved scenario lives in the **store** (`<store>/scenarios/`), never in the design. With a design open, the engine reads
  `data/` from the design database alone (`adcs_sim::source`), so a file written under `data/scenarios` would not fly. A file
  in the store is read from disk and flies with the open design's case and product.
- An id that a shipped scenario already has is **refused by name**, and the refusal suggests a free one (`<id>_v2`, ...).
  An id saved here already is replaced only when you say *Replace it*.
- **No new key** in `adcs-scenario/1`. A saved scenario names where it came from only in its label. The `--set` lines are
  worked out on the spot against the scenario it was made from.

**Engine and app:**
- `adcs_sim::config::algorithm_choices` reads what each slot offers on a product. It uses the same `FLOWN` list and the same
  `needs` check that `select` applies when a scenario flies, so a choice offered is one a flight takes. It is a query only,
  so flight, the twin and the regression are unchanged.
- `engine/crates/trinetra-app/src/routes_scenario.rs` is workstream B's own route file (§4.3), with one registration line in
  `routes.rs`. Its routes:
  - `GET /v1/scenario`
  - `GET /v1/scenario/saved`
  - `POST /v1/scenario/save`
  - `POST /v1/scenario/run`
- The page's logic is in `design/js/scenario_edit.js` (paths, field types, `--set` lines). The screen is
  `design/js/cases_scenarios.js`.

**Tested:**
- **Done-when**, `tests/browser/scenario.test.mjs` (b): `detumble_ais_gui` is built in the editor (`bdot_bangbang` in the
  detumble slot, 300 s), saved and flown from it. Its metrics equal those of `detumble_ais` flown through `POST /v1/run`
  with `--set fsw.algorithms.detumble=bdot_bangbang --set time.duration_s=300`. Both sides are read from the runs'
  manifests on disk.
- `routes_scenario.rs` unit tests:
  - the slots and what the product lacks
  - a shipped id refused, with a free one named
  - replacing a saved scenario
  - what a flight would refuse, refused without writing a file
  - the saved variant and its `--set` equivalent give the same flight-software configuration blob
- `tests/test_scenario_edit.py`: paths, field types and refusals, the `--set` lines and what they cannot say. Every key
  given is one the engine takes.
- The browser test (a): the dropdowns, the refusals, the `--set` line, a flight refused before saving, and the file in the
  store with nothing written beside the design. (c): a page download.
- C1's rail test still passes with the screen filled.

**Not done:**
- **Sharing a saved scenario** with the design's users is a proposal (workstream D). D3's scenario path is to use B2.
- The Run view lists only the design's scenarios. Saved ones are flown from the editor.
- Faults are edited as a JSON list in one box, with their fields named in its help.

## B3: the algorithm library, and a compare in each slot

**In one line:** the *Algorithm library* tab of *Cases and scenarios* lists every algorithm of the design's registry. It flies
one scenario with each algorithm a slot can take, ranks the runs and overlays them.

**What you can do:**
- **Read the library:** one row per algorithm of the registry (`data/algorithms`), ordered by the schema's slots. Each row
  gives:
  - its label and id
  - what it needs (coils, magnetometer, gyro, Sun, momentum, ...)
  - its source
  - whether the engine flies it (from the installed app; a page says the app knows)
  - where it is used: the scenarios that name it, the products that list it, and the trades that compare it
- **Compare in this slot:** pick a slot and a scenario, and optionally a case, the flight software and a duration. The
  installed app flies the scenario once per algorithm the engine flies in that slot and the product can carry (seed 1,
  `--set fsw.algorithms.<slot>=<id>`, through `routes::fly_one`).
  - The algorithms the product cannot carry are named, with what each lacks.
  - When a trade (`data/trades`) compares that slot on that scenario, it sets the scenario and the duration, and ranks the
    results by its objective, then its tie-break. The first is marked *best*. Without a trade, the runs are shown in the
    order flown.
  - The overlay draws one channel of every run on one panel. The default is `rate`, the body rate's magnitude, on a
    logarithmic axis; any channel of `channels.csv` can be named instead.

**Owner decision (Aman, 19 Dec 2026):** the plan's "5 B-dot laws" are **the 4 the engine flies** in the detumble slot:
`bdot_gyro`, `bdot_mag`, `bdot_bangbang` and `genbdot_l1`. These are `FLOWN` in `config.rs` and the 4 candidates of
`trade_detumble_ais`. The registry's `bdot` (the avanzini2012 reference) is flown by neither the engine nor the twin, and
the library shows it as *twin only*.

**Engine and app:** no engine change. `routes_scenario.rs` gains:
- `GET /v1/scenario/flown`: the engine's `FLOWN`
- `GET /v1/scenario/overlay?runs=&labels=&channel=`: one channel of several runs as an SVG (`adcs_plot`), with each run
  named by its folder in the store, as every run route names one

The logic is in `design/js/algo_library.js` (the library rows, the trade for a slot, the ranking).

**Tested:**
- **Done-when**, `tests/browser/scenario.test.mjs` (d), in the installed app:
  - The library has every algorithm of the regression design's registry, says which the engine flies, and lists where
    each is used.
  - The detumble slot opens on `trade_detumble_ais`'s scenario (`detumble_ais`, `ais_3u`) and duration.
  - It flies the 4 B-dot laws and ranks them by `detumble_time`, then `power_mean`. The ranking is checked by the test
    from the runs' manifests and the trade, never from the page.
  - The overlay draws every run, labelled.
- `tests/test_algo_library.py`:
  - every algorithm once, by slot
  - the engine-flies flag from the app only
  - where used, against the design read with sqlite
  - the detumble trade's candidates equal the engine's flown laws
  - ranking with a tie-break, and a run without the metric placed last
- `routes_scenario.rs`: the overlay reads a channel or the body rate, and names what a run lacks.
- C1's rail test still passes with the screen's two tabs.

**Not done:**
- A compare flies one seed. The trade's own runs (`tools/run_matrix.py`, seeds 1 to 3) stay the place for its verdict.
- Promoting the winner into a product (`promote_to`) is a design change, so a proposal (workstream D).
