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

## B5: Visualise, a run in 2D and 3D on one time slider

**In one line:** the *Visualise* screen draws a run in 3D and 2D from its `channels.csv` and `manifest.json`: the orbit, the
satellite and its attitude, the ground track and the time series, all moved by one time slider.

**What it shows:**
- **Orbit, 3D:**
  - the Earth, turned to the time by the open design's frames
  - the run's orbit and where the satellite is
  - the Sun's direction
  - drag to turn the view, scroll to zoom
- **Attitude, 3D:**
  - the satellite as a box at its case's size, turned by the recorded attitude, with its body axes
  - the field, the coil dipole and the body rate. Each is recorded in the body frame and drawn turned into the inertial
    frame.
  - the Sun and the nadir
- **Ground track:** the whole run, and the point under the satellite now.
- **Time series:** the body rate, the pointing errors, the field and the coil dipole, with the slider's time marked. A click
  on a figure moves the slider there.
- **At this time:** the recorded values at the slider's row.

**Where a run comes from:**
- In the installed app, from the store's runs (`GET /v1/runs`, then `GET /v1/scenario/visual?run=`, a new route in
  `routes_scenario.rs`).
- In a page, or in the app, from a run folder's `channels.csv` and `manifest.json`, picked as files. That includes a run the
  MATLAB twin wrote.

**How the values are drawn:**
- The slider moves row by row, never between rows, so every value drawn at a time is that row of `channels.csv`.
- The quaternion `q_x..q_w` takes body to inertial (`v_I = R(q) v_B`), as the engine's own record shows (`R(q) sun_body`
  is `sun_x..z`). three.js uses the same convention, so the body takes `q` unchanged.
- The nadir is `-r/|r|`.
- The view reads back what the scene holds into its `data-drawn` attribute: the body's quaternion, the satellite's
  position, every arrow's direction, the track's mark, and each figure's cursor and dots. The browser test holds that to
  the file.

**Owner decisions (B5), and how the Earth is drawn:**
- **The satellite's size** (owner decision: kept as proposed). A case states no dimensions, so the box is the uniform box with the case's mass and principal
  inertias: a side is `sqrt(6/m (I_b + I_c - I_a))`, with body x the smallest inertia, as the engine takes them.
  - `ais_3u` gives 34.1 × 10.0 × 10.0 cm, a 3U.
  - A case the open design does not hold, or with no inertias, is drawn as a 10 cm cube, and the screen says so.
- **The Earth is the design's, not the screen's.** A published model in application code is refused by `tools/boundary.py`,
  so `design/js/visual_earth.js` runs the open design's own frames (`env_time_frames`: `eci2ecef`, IAU 2006/2000B, and
  `geodetic`, WGS-84) in the page's interpreter (`pcode.js`). That gives:
  - the Earth's turn at each time;
  - the point under the satellite: its geodetic latitude, longitude and height;
  - the Earth's equatorial radius: the height the design's `geodetic` gives a point on the equator, taken from that point's
    distance.
  - The Earth's orientation parameters are taken as zero (UT1 = UTC, no polar motion), under 0.01° on the ground (owner
    decision: kept as proposed).
  - Without a design, or for a run with no manifest (no epoch), there is no Earth and no ground track, and the screen says
    why. Everything else is drawn.
- **No coastlines.** The track is drawn on a latitude and longitude grid, because no map data is vendored.

**Vendored:** three.js r147 (`npm three@0.147.0`, `build/three.min.js`, MIT) in `design/vendor/three/`, pinned by SHA-256 in
`VENDOR.toml`.
- `tools/pages.py` gains the directive `<!-- tn:three -->`, which inlines it once as a script that defines `THREE`. The
  shell template carries it.
- The app's page grows from about 2.2 MB to 2.8 MB, under the builder's 4 MB limit.
- `docs/FILES_IN_THE_BROWSER.md` lists it.

**Shared files:**
- `tn_ui.js` is appended to, not changed: `slider()`, the time slider, and `svg()`, an SVG element for the 2D figures.
- The canvases and figures use the existing `tn-figure-img` class, so `tn.css` (C's) is unchanged.
- The Visualise tour in `design/manual/tours.toml` (C's) still says the screen "is being written". That's C's to update.

**Tested:**
- **Done-when**, `tests/browser/visualise.test.mjs` (`test_pages.VisualiseBrowser`), in Chromium with WebGL:
  - (a) Installed: a run flown into a temporary store is drawn. At 6 sampled rows:
    - the body's quaternion and the satellite's position equal the file exactly;
    - every arrow, the body axes and the figures' marks equal the file to 1e-9, with the rotation and the nadir written out
      in the test;
    - the Earth's axes and the track's point equal the design's `eci2ecef` and `geodetic` to 1e-9. The test compiles those
      itself from the module texts as the design holds them (`tools/from_design.py`);
    - both 3D views drew;
    - a click on a figure moves the slider, and Play moves it.
  - (b) A page: the same run's files, picked from disk, draw the same values.
  - (c) `channels.csv` alone draws without a ground track and says why.
  - Nothing is fetched from outside, and there are no page errors.
- `tests/test_visualise.py` (`visual_frame.js` under Node, on a run the engine flies in the test):
  - every value of every column is read as the file holds it;
  - a frame is its row;
  - `R(q) sun_body` is the inertial Sun;
  - the box;
  - the screen's Earth equals the design's functions compiled from the texts the test reads: the radius the design's
    `geodetic` states, the turn (a rotation) and the point under the satellite. Without a design there is no Earth, said
    by name;
  - a run without the attitude or position is refused by name.
- `routes_scenario.rs`: a run to draw is named inside the store.
- RailBrowser (every screen in light and dark), ShellBrowser, ScenarioBrowser and RunBrowser pass.

**Not done in B5:** the three items below were done in B6.

## B6: Visualise, B5's follow-ups (long runs, runs flown in a page, coastlines)

**In one line:** Visualise draws a long run quickly by thinning its rows, offers the runs a page flew, and draws the land on
the ground track and the 3D Earth. This stage isn't in `docs/PLAN_3_0.md`; Aman asked for it as B5's not-done items.

**Long runs:**
- *Draw at most [rows]* (default 20000) draws a longer run from every k-th row and the last, with k = ceil(rows / max).
  - The installed app thins before it sends (`GET /v1/scenario/visual?run=&max=`; `routes_scenario.rs`, `thin`).
  - A page thins a file it opens by the same rule (`visual_frame.js`, `thinRows`).
- Every kept row is its line of `channels.csv`, unchanged. The slider steps over the kept rows, and each step names its row
  of the file: in the readout, and as `row` in `data-drawn`.
- The screen says when a run is thinned and how.
- The default of 20000 rows is a choice for drawing speed, not a design value. A day at 1 Hz is drawn from every 5th row.
- **Fixed on the way:** a change event also comes when the field loses focus. That redrew the run and reset the slider,
  so a redraw now happens only for a new count. The browser test found this.

**Runs flown in a page:**
- From a page, *Run flown in this page* lists the runs Explore, Run kept in this browser (`engine_wasm.js` `keptRuns`,
  IndexedDB), each with its channels and manifest. Picking one draws it.
- The installed app keeps every run in its store, so it lists the store's runs as before.

**Coastlines:**
- The land is Natural Earth 1:110m (world-atlas 2.0.2, TopoJSON, 55 KB), vendored in `design/vendor/land/` and pinned in
  `VENDOR.toml`. `tools/pages.py` inlines it as JSON (`<!-- tn:land -->`, `#tn-land`). The page grows by about 62 KB, to
  3,843,277 bytes, under the 4 MiB limit (`MAX_PAGE_BYTES`).
- `visual_frame.js` `landRings` decodes it.
- On the ground track the land is filled and outlined. A ring that crosses the 180th meridian is unwrapped and drawn again
  360° either side, so nothing is drawn across the map.
- On the 3D Earth the coastlines are lines in the Earth-fixed frame, turned with the Earth.
- The land is a picture of where it is. It isn't a model, and nothing is computed from it.

**Tested:**
- `tests/browser/visualise.test.mjs`, now 6 tests:
  - (d) at most 50 rows draws a 401-row run from every 9th row and the last, installed (the app thins) and as a page (the
    page thins). Each step names its row, and the values drawn equal that row of `channels.csv`. Going back to every row
    redraws, and a count that isn't a number is refused by name.
  - (e) a run kept as a page keeps it (IndexedDB `trinetra-page-runs`) is offered, drawn and held to the file, and the
    land's outline is on the track.
  - (a) to (c) now also check that each step names its row.
- `tests/test_visualise.py`, now 7 tests:
  - `thinRows` and `parseChannels`: the kept rows and their values, for max equal to, above and below the run's rows, and
    for 1;
  - a text the app thinned is read with its rows named, and a wrong k is refused;
  - `landRings` equals the TopoJSON decoded in Python: every ring, every point, each ring closed.
- `routes_scenario.rs`: `thin` keeps every k-th row and the last; `max` must be a whole number, 1 or more.
