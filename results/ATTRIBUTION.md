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
| settle_time_after_slew | — | driver | residual_dipole | 6.6 |
| ape_los_on_target_p9973 | 156.9 | driver | residual_dipole | 0.002989 |

## mc_agile_rw_rcs — agile_slew_rw_rcs on ais_img_3u (1109 runs, seed 20260930) — INCOMPLETE

- ape_los_on_target_p9973 (req 0.01): 98.29 % of runs pass; shown at the campaign's confidence: R >= 0.975 against 0.9973: claim not met.

Nominal run (every dispersion at nominal, run 1's stream): ape_los_on_target_p9973 0.005477 (pass).

Failing runs in the store: 19; attributed: 5 (9 s wall).

| metric | outcome | runs |
|---|---|---:|
| ape_los_on_target_p9973 | driver | 5 |
| ape_los_on_target_p9973 | driver: arg_lat_deg | 5 |
| ape_los_on_target_p9973 | driver: epoch_days | 5 |
| ape_los_on_target_p9973 | several drivers | 5 |

