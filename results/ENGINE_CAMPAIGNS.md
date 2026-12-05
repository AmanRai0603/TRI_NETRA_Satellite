# Monte Carlo and edge-case campaigns: Rust engine vs MATLAB twin

Owner: Agastya. `tools/engine.py campaign` flies every campaign of `campaigns/*.toml` on the Rust engine
(POP in the loop, C flight software behind the byte HAL) with the draws of `asils.campaign.draw`:
the same dispersions, bounds, run count and per-run seeds (seed + 7919 k). Edge campaigns put each
dispersion at its low and high bound one at a time, then all at the adverse end.

Two differences are by design and are named, not hidden: the random streams (Mersenne twister vs
SplitMix64 / Python) so MC realisations differ and only distributions compare; and the flight software
on the engine keeps the NOMINAL (ground-calibrated) inertia while the plant is dispersed, whereas the
MATLAB twin's control laws read the dispersed inertia.

The run counts are not the same on both sides (mc_agile_rw_rcs: MATLAB twin 20, engine 1109; mc_fine_img: MATLAB twin 24, engine 1109; mc_nadir_ais: MATLAB twin 24, engine 1109; mc_slew_cmg: MATLAB twin 20, engine 1109; mc_slew_img: MATLAB twin 40, engine 1109), so pass rates and spreads compare samples of different size.
Of the 26 judged metrics that both sides report, the engine's pass rate is lower than the twin's on 9 (the engine the more conservative there), higher on 9 (the MATLAB twin the more conservative there), equal on 8.

## edge_fine_img — fine_hold_img on ais_img_3u (edge, 15 runs)

every dispersion of the imaging fine hold at its low and high bound, one at a time, then all at the adverse end

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_p9973 (deg) | 0.01 | 0.00502 ± 0.000217 [0.004744, 0.005484] | 100 % | 0.005041 ± 0.000225 [0.004753, 0.005595] | 100 % |
| ake_los_p9973 (deg) | 0.005 | 0.002652 ± 0.000441 [0.002288, 0.004083] | 100 % | 0.00267 ± 0.000404 [0.002284, 0.003948] | 100 % |
| rate_stability_p9973 (deg/s) | 0.005 | 0.00372 ± 5.97e-05 [0.00359, 0.003804] | 100 % | 0.003724 ± 5.86e-05 [0.003579, 0.00379] | 100 % |
| wheel_momentum_peak (N m s) | — | 0.002747 ± 0.000175 [0.002609, 0.003189] | — | 0.002694 ± 9.19e-05 [0.002598, 0.003001] | — |
| power_mean (W) | 6 | 5.065 ± 0.0011 [5.064, 5.069] | 0 % | 5.066 ± 0.000908 [5.065, 5.068] | 100 % |
| power_margin_last_orbit (W) | 0 | -1.866 ± 0.000753 [-1.869, -1.865] | 100 % | -1.811 ± 0.000992 [-1.813, -1.81] | 0 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_p9973 | p99.73 | 15 | 0.005595 | 0.007541 | 0.005071 |
| ape_los_max | max | 15 | 0.007541 | 0.007541 | 0.007541 |
| ape_3ax_p9973 | p99.73 | 15 | 0.006735 | 0.008794 | 0.006139 |
| ake_los_p9973 | p99.73 | 15 | 0.003948 | 0.005027 | 0.002973 |

Edge runs (requirement metrics; run 2j-1 low / 2j high bound of dispersion j, last run all adverse):

| run | case | ape_los_p9973 MATLAB / engine | ake_los_p9973 MATLAB / engine | rate_stability_p9973 MATLAB / engine | power_mean MATLAB / engine | power_margin_last_orbit MATLAB / engine |
|---|---|---|---|---|---|---|
| 1 | inertia low | 0.00476 / 0.004812 | 0.002348 / 0.002624 | 0.003745 / 0.003755 | 5.065 / 5.065 | -1.866 / -1.811 |
| 2 | inertia high | 0.004861 / 0.004842 | 0.002689 / 0.002772 | 0.003696 / 0.003686 | 5.065 / 5.065 | -1.866 / -1.811 |
| 3 | residual_dipole low | 0.004946 / 0.005001 | 0.002742 / 0.002943 | 0.003697 / 0.003707 | 5.066 / 5.067 | -1.866 / -1.812 |
| 4 | residual_dipole high | 0.005388 / 0.00532 | 0.002667 / 0.002707 | 0.003804 / 0.00379 | 5.069 / 5.068 | -1.869 / -1.813 |
| 5 | cm_offset low | 0.004744 / 0.004794 | 0.002358 / 0.002372 | 0.003762 / 0.003758 | 5.066 / 5.066 | -1.867 / -1.811 |
| 6 | cm_offset high | 0.00505 / 0.005027 | 0.002531 / 0.002521 | 0.003743 / 0.003764 | 5.065 / 5.065 | -1.866 / -1.81 |
| 7 | solar_flux low | 0.0051 / 0.005194 | 0.002813 / 0.002827 | 0.003753 / 0.003747 | 5.065 / 5.065 | -1.866 / -1.81 |
| 8 | solar_flux high | 0.005484 / 0.005595 | 0.004083 / 0.003948 | 0.003777 / 0.003781 | 5.066 / 5.066 | -1.867 / -1.811 |
| 9 | accommodation low | 0.004853 / 0.004935 | 0.00237 / 0.002369 | 0.00359 / 0.003579 | 5.065 / 5.065 | -1.866 / -1.811 |
| 10 | accommodation high | 0.004966 / 0.005103 | 0.00255 / 0.002728 | 0.003719 / 0.003734 | 5.065 / 5.065 | -1.866 / -1.811 |
| 11 | reflectivity low | 0.005065 / 0.005061 | 0.002917 / 0.002655 | 0.003712 / 0.003715 | 5.066 / 5.066 | -1.866 / -1.811 |
| 12 | reflectivity high | 0.004811 / 0.004753 | 0.002658 / 0.002345 | 0.003726 / 0.003739 | 5.065 / 5.066 | -1.867 / -1.811 |
| 13 | initial_error_deg low | 0.004979 / 0.004922 | 0.002456 / 0.002443 | 0.003794 / 0.003786 | 5.065 / 5.065 | -1.866 / -1.811 |
| 14 | initial_error_deg high | 0.005064 / 0.00505 | 0.002315 / 0.002515 | 0.003664 / 0.00367 | 5.064 / 5.065 | -1.865 / -1.81 |
| 15 | all adverse | 0.005228 / 0.005214 | 0.002288 / 0.002284 | 0.003625 / 0.003644 | 5.067 / 5.067 | -1.866 / -1.813 |

## edge_nadir_ais — nadir_hold_ais on ais_3u (edge, 17 runs)

every dispersion of the AIS nadir hold at its low and high bound, one at a time, then all at the adverse end

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_last_orbit (deg) | 10 | 21.47 ± 23.7 [5.719, 80.15] | 35 % | 19.57 ± 22.1 [4.925, 91.93] | 29 % |
| ake_los_last_orbit (deg) | 5 | 1.929 ± 0.975 [0.4543, 3.836] | 100 % | 1.931 ± 0.985 [0.5127, 4.263] | 100 % |
| power_mean (W) | 2 | 1.511 ± 0.00136 [1.506, 1.513] | 0 % | 1.511 ± 0.00164 [1.507, 1.516] | 100 % |
| power_margin_last_orbit (W) | 0 | 5.056 ± 0.427 [4.109, 5.651] | 0 % | 5.123 ± 0.399 [4.272, 5.788] | 100 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_3axis_last_orbit | max | 17 | 180 | 180 | 180 |
| ape_los_last_orbit | max | 17 | 91.93 | 91.93 | 91.93 |
| ake_los_last_orbit | max | 17 | 4.263 | 4.263 | 4.263 |

Edge runs (requirement metrics; run 2j-1 low / 2j high bound of dispersion j, last run all adverse):

| run | case | ape_los_last_orbit MATLAB / engine | ake_los_last_orbit MATLAB / engine | power_mean MATLAB / engine | power_margin_last_orbit MATLAB / engine |
|---|---|---|---|---|---|
| 1 | inertia low | 11.93 / 15.61 | 2.556 / 2.503 | 1.511 / 1.511 | 5.011 / 5.788 |
| 2 | inertia high | 5.739 / 8.554 | 3.122 / 2.868 | 1.511 / 1.511 | 5.228 / 5.048 |
| 3 | residual_dipole low | 59.57 / 28.31 | 1.69 / 2.109 | 1.506 / 1.507 | 4.394 / 5.044 |
| 4 | residual_dipole high | 70.47 / 91.93 | 1.627 / 1.944 | 1.513 / 1.516 | 4.109 / 4.46 |
| 5 | cm_offset low | 8.489 / 6.293 | 0.8134 / 0.7997 | 1.511 / 1.511 | 5.424 / 4.272 |
| 6 | cm_offset high | 10.68 / 12.99 | 2.59 / 2.349 | 1.511 / 1.511 | 5.651 / 4.865 |
| 7 | solar_flux low | 9.984 / 12.46 | 1.45 / 1.229 | 1.511 / 1.511 | 4.234 / 4.937 |
| 8 | solar_flux high | 20.7 / 17.28 | 3.836 / 4.263 | 1.511 / 1.511 | 5.083 / 5.47 |
| 9 | kp low | 9.854 / 9.793 | 1.788 / 1.758 | 1.511 / 1.511 | 5.052 / 5.148 |
| 10 | kp high | 13.98 / 13.46 | 0.4543 / 0.5127 | 1.511 / 1.511 | 5.239 / 4.976 |
| 11 | accommodation low | 5.719 / 4.925 | 0.7351 / 0.7207 | 1.511 / 1.511 | 5.471 / 5.534 |
| 12 | accommodation high | 12.3 / 11.55 | 2.977 / 3.102 | 1.511 / 1.511 | 5.26 / 5.11 |
| 13 | reflectivity low | 11.79 / 11.36 | 0.6963 / 0.6933 | 1.511 / 1.511 | 5.19 / 5.567 |
| 14 | reflectivity high | 10.25 / 10.17 | 1.821 / 1.78 | 1.511 / 1.511 | 5.129 / 5.214 |
| 15 | initial_error_deg low | 8.651 / 12.84 | 1.579 / 2.594 | 1.511 / 1.511 | 4.933 / 5.15 |
| 16 | initial_error_deg high | 14.74 / 8.526 | 3.086 / 1.75 | 1.51 / 1.511 | 5.351 / 4.883 |
| 17 | all adverse | 80.15 / 56.56 | 1.963 / 1.858 | 1.513 / 1.512 | 5.196 / 5.632 |

## mc_agile_rw_rcs — agile_slew_rw_rcs on ais_img_3u (montecarlo, 1109 runs)

agile 90 deg pitch slew in 15 s with wheels + cold-gas RCS across dispersions and part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_on_target_p9973 (deg) | 0.01 | 0.01159 ± 0.0235 [0.005566, 0.1114] | 95 % | 0.007896 ± 0.0121 [0.004895, 0.2222] | 98 % |
| wheel_momentum_peak (N m s) | — | 0.003548 ± 5.21e-05 [0.00345, 0.003647] | — | 0.003579 ± 8.85e-05 [0.003393, 0.003955] | — |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 0.2222 | 0.1678 | 0.13 |

## mc_detumble_ais — detumble_ais on ais_3u (montecarlo, 24 runs)

B-dot detumble of the AIS 3U across inertia, dipole, CM, flux and initial-rate dispersions

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| detumble_time (min) | 284 | 56.64 ± 12.5 [31.17, 74.86] | 100 % | 63.18 ± 23.8 [20.82, 95.69] | 100 % |
| power_mean (W) | 2 | 1.527 ± 0.00791 [1.516, 1.547] | 0 % | 1.542 ± 0.0209 [1.511, 1.571] | 100 % |
| power_peak (W) | 1.5 | 1.861 ± 0.139 [1.669, 2.124] | 0 % | 1.943 ± 0.219 [1.564, 2.153] | 0 % |

## mc_fine_img — fine_hold_img on ais_img_3u (montecarlo, 1109 runs)

Fine nadir hold of the imaging 3U (0.01 deg 3-sigma) across mass-property, magnetic, aero, SRP, space-weather dispersions and part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_p9973 (deg) | 0.01 | 0.006315 ± 0.00593 [0.004784, 0.03413] | 96 % | 0.00706 ± 0.00784 [0.00457, 0.07079] | 92 % |
| ake_los_p9973 (deg) | 0.005 | 0.004011 ± 0.00642 [0.002236, 0.03409] | 96 % | 0.004848 ± 0.00834 [0.002103, 0.07085] | 91 % |
| rate_stability_p9973 (deg/s) | 0.005 | 0.003774 ± 0.000103 [0.003585, 0.004059] | 100 % | 0.003747 ± 8.77e-05 [0.003507, 0.004171] | 100 % |
| wheel_momentum_peak (N m s) | — | 0.002856 ± 0.000266 [0.002455, 0.003359] | — | 0.002837 ± 0.000243 [0.00234, 0.003515] | — |
| power_mean (W) | 6 | 5.066 ± 0.00529 [5.057, 5.073] | 0 % | 5.066 ± 0.00459 [5.056, 5.078] | 100 % |
| power_margin_last_orbit (W) | 0 | -1.586 ± 0.405 [-2.39, -0.894] | 100 % | -1.485 ± 0.436 [-2.649, -0.5993] | 0 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_p9973 | p99.73 | 1109 | 0.07079 | 0.04818 | 0.01236 |
| ape_los_max | max | 1109 | 0.07266 | 0.07266 | 0.07266 |
| ape_3ax_p9973 | p99.73 | 1109 | 0.08006 | 0.05963 | 0.01675 |
| ake_los_p9973 | p99.73 | 1109 | 0.07085 | 0.04709 | 0.01208 |

## mc_nadir_ais — nadir_hold_ais on ais_3u (montecarlo, 1109 runs)

Magnetic-only nadir hold of the AIS 3U (10 deg) across mass-property, magnetic, aero, SRP and space-weather dispersions and sensor/actuator part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_last_orbit (deg) | 10 | 101.7 ± 47 [16.59, 163.8] | 0 % | 76.63 ± 39.6 [5.794, 177.3] | 1 % |
| ake_los_last_orbit (deg) | 5 | 1.449 ± 0.675 [0.4562, 3.076] | 100 % | 1.587 ± 0.701 [0.3678, 4.674] | 100 % |
| power_mean (W) | 2 | 1.512 ± 0.00285 [1.506, 1.516] | 0 % | 1.511 ± 0.00284 [1.505, 1.518] | 100 % |
| power_margin_last_orbit (W) | 0 | 6.825 ± 1.64 [4.261, 8.951] | 0 % | 6.246 ± 1.62 [0.7734, 9.217] | 100 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_3axis_last_orbit | max | 1109 | 180 | 180 | 180 |
| ape_los_last_orbit | max | 1109 | 177.3 | 177.3 | 177.3 |
| ake_los_last_orbit | max | 1109 | 4.674 | 4.674 | 4.674 |

## mc_slew_cmg — slew_cmg on ais_img_3u (montecarlo, 1109 runs)

30 deg slew with the 4-SGCMG pyramid across inertia and disturbance dispersions and part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| settle_time_after_slew (s) | 20 | 6.42 ± 0.984 [5, 8.7] | 100 % | 11.24 ± 29.9 [0, 302.6] | 95 % |
| ape_los_on_target_p9973 (deg) | 0.01 | 0.003431 ± 0.000386 [0.002746, 0.004268] | 100 % | 0.008776 ± 0.023 [0.002393, 0.2163] | 92 % |
| wheel_momentum_peak (N m s) | — | 0.004 ± 0 [0.004, 0.004] | — | 0.004 ± 0 [0.004, 0.004] | — |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 0.2163 | 0.1963 | 0.1331 |

## mc_slew_img — slew_img on ais_img_3u (montecarlo, 1109 runs)

30 deg target slew in 60 s and settle, imaging 3U, across inertia and disturbance dispersions and part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| settle_time_after_slew (s) | 20 | 6.88 ± 1.54 [3.9, 9.9] | 100 % | 11.77 ± 30.4 [1, 302.3] | 95 % |
| ape_los_on_target_p9973 (deg) | 0.01 | 0.006286 ± 0.00116 [0.005216, 0.01145] | 98 % | 0.01137 ± 0.0226 [0.00436, 0.2169] | 92 % |
| wheel_momentum_peak (N m s) | — | 0.002567 ± 0.000142 [0.002285, 0.002847] | — | 0.002586 ± 0.000134 [0.002224, 0.002893] | — |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 0.2169 | 0.1952 | 0.1331 |


## Two-sample test — mc_nadir_ais (nadir_hold_ais on ais_3u)

The same 100 draws (the engine's, run k of the campaign's seed) were flown on the Rust engine and on the MATLAB twin; Mann-Whitney U test per metric, two-sided, normal approximation with tie and continuity corrections.
A p-value below 0.05 marks a metric on which the two simulators give different distributions; the metrics are tested one by one, with no correction for their number.

| metric | n | median MATLAB | median engine | U | z | p | differs at 5 % |
|---|---:|---:|---:|---:|---:|---:|---|
| ape_3axis_last_orbit | 100 / 100 | 180 | 180 | 4997 | 0.006108 | 0.9951 | no |
| ape_los_last_orbit | 100 / 100 | 72.37 | 72.37 | 4996 | 0.008552 | 0.9932 | no |
| ake_los_last_orbit | 100 / 100 | 1.637 | 1.637 | 5000 | 0 | 1 | no |
| power_mean | 100 / 100 | 1.511 | 1.511 | 4998 | 0.002443 | 0.9981 | no |
| power_margin_last_orbit | 100 / 100 | 6.032 | 6.032 | 4996 | 0.009774 | 0.9922 | no |
| battery_dod_last_orbit | 100 / 100 | 0.04534 | 0.04534 | 5000 | 0 | 1 | no |

