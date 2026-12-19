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
