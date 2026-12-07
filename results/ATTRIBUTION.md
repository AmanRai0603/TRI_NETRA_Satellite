# The failing runs of the Monte Carlo campaigns, attributed (S13.10, S1)

Owner: Agastya. `tools/attribution.py` flies each failing run of a stored Monte Carlo campaign again on this engine as drawn,
then once with each dispersion at nominal (its settings dropped, the run's stream and every other draw unmoved), then with
every dispersion at nominal. The named driver of a requirement the run fails is the dispersion whose reset makes it pass;
'no single driver' when no single reset does (the dispersions act together); 'fails at nominal' when the run with every
dispersion at nominal fails it too. A requirement the campaign's nominal run fails is reported once and not attributed
run by run. The failing runs are the stored summary's; the engine is today's, so a run may now pass ('passes on this
engine'), and a run that passed in the store and fails today is not here (S13.14's re-fly, then this tool again).
Verdicts are the runs', reported, never tuned.

## The seeded control run

mc_slew_cmg run 1, which passes as drawn, with residual_dipole forced (engine.m_res=[1.5,1.5,1.5]): the attribution names its forced cause.

| metric | value forced | verdict | drivers | value with the residual dipole at nominal |
|---|---:|---|---|---:|
| settle_time_after_slew | — | driver | residual_dipole | 6.5 |
| ape_los_on_target_p9973 | 156.9 | driver | residual_dipole | 0.003004 |

## mc_agile_rw_rcs — agile_slew_rw_rcs on ais_img_3u (1109 runs, seed 20260930)

- ape_los_on_target_p9973 (req 0.01): 98.47 % of runs pass; shown at the campaign's confidence: R >= 0.9771 against 0.9973: claim not met.

Nominal run (every dispersion at nominal, run 1's stream): ape_los_on_target_p9973 0.005472 (pass).

Failing runs in the store: 17; attributed: 17 (23 s wall).

| metric | outcome | runs |
|---|---|---:|
| ape_los_on_target_p9973 | driver | 17 |
| ape_los_on_target_p9973 | driver: epoch_days | 17 |
| ape_los_on_target_p9973 | several drivers | 17 |
| ape_los_on_target_p9973 | driver: arg_lat_deg | 16 |
| ape_los_on_target_p9973 | driver: ltan_h | 2 |
| ape_los_on_target_p9973 | driver: alt_km | 1 |
| ape_los_on_target_p9973 | driver: cm_offset | 1 |
| ape_los_on_target_p9973 | driver: inertia | 1 |
| ape_los_on_target_p9973 | driver: inertia_products | 1 |

## mc_detumble_ais — detumble_ais on ais_3u (24 runs, seed 20260927)


Nominal run (every dispersion at nominal, run 1's stream): detumble_time 43.87 (pass), power_mean 1.517 (pass), power_peak 2.003 (fail).

Fails at nominal, so not attributed run by run: power_peak.

Failing runs in the store: 24; attributed: 0; failing only requirements the nominal run fails: 24 (3 s wall).

## mc_fine_img — fine_hold_img on ais_img_3u (1109 runs, seed 20260929)

- ape_los_p9973 (req 0.01): 91.79 % of runs pass; shown at the campaign's confidence: R >= 0.9031 against 0.9973: claim not met.
- ape_los_eclipse_60s_p9973 (req 0.01): 97.02 % of runs pass; shown at the campaign's confidence: R >= 0.9604 against 0.9973: claim not met.
- ake_los_p9973 (req 0.005): 90.98 % of runs pass; shown at the campaign's confidence: R >= 0.8944 against 0.9973: claim not met.
- rate_stability_p9973 (req 0.005): 100.00 % of runs pass; shown at the campaign's confidence: R >= 0.9973 against 0.9973: claim met.

Nominal run (every dispersion at nominal, run 1's stream): ape_los_p9973 0.004807 (pass), ape_los_eclipse_60s_p9973 0.004441 (pass), ake_los_p9973 0.002675 (pass), rate_stability_p9973 0.003682 (pass), power_mean 5.065 (pass), power_margin_last_orbit -1.811 (fail).

Fails at nominal, so not attributed run by run: power_margin_last_orbit.

Failing runs in the store: 1109; attributed: 129; failing only requirements the nominal run fails: 980 (3728 s wall).

| metric | outcome | runs |
|---|---|---:|
| ape_los_p9973 | driver | 90 |
| ape_los_p9973 | driver: epoch_days | 89 |
| ape_los_p9973 | several drivers | 18 |
| ape_los_p9973 | driver: ltan_h | 13 |
| ape_los_p9973 | driver: arg_lat_deg | 6 |
| ape_los_p9973 | driver: alt_km | 4 |
| ape_los_p9973 | no single driver | 1 |
| ake_los_p9973 | driver | 99 |
| ake_los_p9973 | driver: epoch_days | 97 |
| ake_los_p9973 | driver: ltan_h | 11 |
| ake_los_p9973 | several drivers | 11 |
| ake_los_p9973 | driver: arg_lat_deg | 2 |
| ake_los_p9973 | no single driver | 1 |
| power_margin_last_orbit | fails at nominal | 129 |
| ape_los_eclipse_60s_p9973 | driver | 33 |
| ape_los_eclipse_60s_p9973 | driver: arg_lat_deg | 33 |
| ape_los_eclipse_60s_p9973 | several drivers | 30 |
| ape_los_eclipse_60s_p9973 | driver: epoch_days | 29 |
| ape_los_eclipse_60s_p9973 | driver: ltan_h | 7 |
| ape_los_eclipse_60s_p9973 | driver: inertia_products | 1 |
| ape_los_eclipse_60s_p9973 | driver: initial_error_deg | 1 |

## mc_nadir_ais — nadir_hold_ais on ais_3u (1109 runs, seed 20260928)

- ape_los_last_orbit (req 10): 0.54 % of runs pass; shown at the campaign's confidence: R >= 0.002359 against 0.9973: claim not met.
- ake_los_last_orbit (req 5): 100.00 % of runs pass; shown at the campaign's confidence: R >= 0.9973 against 0.9973: claim met.

Nominal run (every dispersion at nominal, run 1's stream): ape_los_last_orbit 11.12 (fail), ake_los_last_orbit 2.608 (pass), power_mean 1.511 (pass), power_margin_last_orbit 5.313 (pass).

Fails at nominal, so not attributed run by run: ape_los_last_orbit.

Failing runs in the store: 1103; attributed: 0; failing only requirements the nominal run fails: 1103 (2 s wall).

## mc_slew_cmg — slew_cmg on ais_img_3u (1109 runs, seed 20260931)

- ape_los_on_target_p9973 (req 0.01): 91.88 % of runs pass; shown at the campaign's confidence: R >= 0.9041 against 0.9973: claim not met.

Nominal run (every dispersion at nominal, run 1's stream): settle_time_after_slew 6.5 (pass), ape_los_on_target_p9973 0.003265 (pass).

Failing runs in the store: 92; attributed: 92 (123 s wall).

| metric | outcome | runs |
|---|---|---:|
| settle_time_after_slew | driver | 64 |
| settle_time_after_slew | driver: epoch_days | 49 |
| settle_time_after_slew | driver: arg_lat_deg | 42 |
| settle_time_after_slew | several drivers | 37 |
| settle_time_after_slew | driver: ltan_h | 16 |
| settle_time_after_slew | driver: alt_km | 1 |
| settle_time_after_slew | driver: inertia | 1 |
| settle_time_after_slew | driver: inertia_products | 1 |
| ape_los_on_target_p9973 | driver | 90 |
| ape_los_on_target_p9973 | driver: epoch_days | 68 |
| ape_los_on_target_p9973 | driver: arg_lat_deg | 56 |
| ape_los_on_target_p9973 | several drivers | 46 |
| ape_los_on_target_p9973 | driver: ltan_h | 20 |
| ape_los_on_target_p9973 | driver: cm_offset | 1 |
| ape_los_on_target_p9973 | driver: inertia | 1 |
| ape_los_on_target_p9973 | driver: initial_error_deg | 1 |
| ape_los_on_target_p9973 | driver: residual_dipole | 1 |

## mc_slew_img — slew_img on ais_img_3u (1109 runs, seed 20260932)

- ape_los_on_target_p9973 (req 0.01): 93.06 % of runs pass; shown at the campaign's confidence: R >= 0.9167 against 0.9973: claim not met.

Nominal run (every dispersion at nominal, run 1's stream): settle_time_after_slew 7.5 (pass), ape_los_on_target_p9973 0.006159 (pass).

Failing runs in the store: 78; attributed: 78 (104 s wall).

| metric | outcome | runs |
|---|---|---:|
| ape_los_on_target_p9973 | driver | 75 |
| ape_los_on_target_p9973 | driver: epoch_days | 61 |
| ape_los_on_target_p9973 | driver: arg_lat_deg | 37 |
| ape_los_on_target_p9973 | several drivers | 35 |
| ape_los_on_target_p9973 | driver: ltan_h | 12 |
| ape_los_on_target_p9973 | driver: inertia | 2 |
| ape_los_on_target_p9973 | no single driver | 2 |
| ape_los_on_target_p9973 | driver: alt_km | 1 |
| settle_time_after_slew | driver | 46 |
| settle_time_after_slew | driver: epoch_days | 41 |
| settle_time_after_slew | driver: arg_lat_deg | 23 |
| settle_time_after_slew | several drivers | 23 |
| settle_time_after_slew | driver: ltan_h | 5 |
| settle_time_after_slew | driver: inertia | 1 |

