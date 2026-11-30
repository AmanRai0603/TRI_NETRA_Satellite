# Monte Carlo and edge-case campaigns: Rust engine vs MATLAB twin

Owner: Agastya. `tools/engine.py campaign` flies every campaign of `campaigns/*.toml` on the Rust engine
(POP in the loop, C flight software behind the byte HAL) with the draws of `asils.campaign.draw`:
the same dispersions, bounds, run count and per-run seeds (seed + 7919 k). Edge campaigns put each
dispersion at its low and high bound one at a time, then all at the adverse end.

Two differences are by design and are named, not hidden: the random streams (Mersenne twister vs
SplitMix64 / Python) so MC realisations differ and only distributions compare; and the flight software
on the engine keeps the NOMINAL (ground-calibrated) inertia while the plant is dispersed, whereas the
MATLAB twin's control laws read the dispersed inertia.

The run counts are not the same on both sides (mc_agile_rw_rcs: MATLAB twin 20, engine 1109; mc_fine_img: MATLAB twin 24, engine 1109; mc_slew_cmg: MATLAB twin 20, engine 1109; mc_slew_img: MATLAB twin 40, engine 1109), so pass rates and spreads compare samples of different size.
Of the 26 judged metrics that both sides report, the engine's pass rate is lower than the twin's on 9 (the engine the more conservative there), higher on 3 (the MATLAB twin the more conservative there), equal on 14.

## edge_fine_img — fine_hold_img on ais_img_3u (edge, 15 runs)

every dispersion of the imaging fine hold at its low and high bound, one at a time, then all at the adverse end

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_p9973 (deg) | 0.01 | 0.00502 ± 0.000217 [0.004744, 0.005484] | 100 % | 0.005042 ± 0.000225 [0.004758, 0.005594] | 100 % |
| ake_los_p9973 (deg) | 0.005 | 0.002652 ± 0.000441 [0.002288, 0.004083] | 100 % | 0.002669 ± 0.000403 [0.002286, 0.003947] | 100 % |
| rate_stability_p9973 (deg/s) | 0.005 | 0.00372 ± 5.97e-05 [0.00359, 0.003804] | 100 % | 0.003724 ± 5.88e-05 [0.003583, 0.003789] | 100 % |
| wheel_momentum_peak (N m s) | — | 0.002747 ± 0.000175 [0.002609, 0.003189] | — | 0.002694 ± 9.18e-05 [0.002598, 0.003] | — |
| power_mean (W) | 2 | 5.065 ± 0.0011 [5.064, 5.069] | 0 % | 5.066 ± 0.000907 [5.065, 5.068] | 0 % |
| power_margin_last_orbit (W) | 0 | -1.866 ± 0.000753 [-1.869, -1.865] | 100 % | -1.811 ± 0.000991 [-1.813, -1.81] | 0 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_p9973 | p99.73 | 15 | 0.005594 | 0.007557 | 0.005069 |
| ape_los_max | max | 15 | 0.007557 | 0.007557 | 0.007557 |
| ape_3ax_p9973 | p99.73 | 15 | 0.006729 | 0.008787 | 0.006141 |
| ake_los_p9973 | p99.73 | 15 | 0.003947 | 0.005029 | 0.002975 |

Edge runs (requirement metrics; run 2j-1 low / 2j high bound of dispersion j, last run all adverse):

| run | case | ape_los_p9973 MATLAB / engine | ake_los_p9973 MATLAB / engine | rate_stability_p9973 MATLAB / engine | power_mean MATLAB / engine | power_margin_last_orbit MATLAB / engine |
|---|---|---|---|---|---|---|
| 1 | inertia low | 0.00476 / 0.004809 | 0.002348 / 0.002622 | 0.003745 / 0.003753 | 5.065 / 5.065 | -1.866 / -1.811 |
| 2 | inertia high | 0.004861 / 0.004842 | 0.002689 / 0.002771 | 0.003696 / 0.003687 | 5.065 / 5.065 | -1.866 / -1.811 |
| 3 | residual_dipole low | 0.004946 / 0.005 | 0.002742 / 0.002942 | 0.003697 / 0.003709 | 5.066 / 5.067 | -1.866 / -1.812 |
| 4 | residual_dipole high | 0.005388 / 0.005327 | 0.002667 / 0.002709 | 0.003804 / 0.003789 | 5.069 / 5.068 | -1.869 / -1.813 |
| 5 | cm_offset low | 0.004744 / 0.004802 | 0.002358 / 0.002366 | 0.003762 / 0.003766 | 5.066 / 5.066 | -1.867 / -1.811 |
| 6 | cm_offset high | 0.00505 / 0.005041 | 0.002531 / 0.002518 | 0.003743 / 0.003758 | 5.065 / 5.065 | -1.866 / -1.81 |
| 7 | solar_flux low | 0.0051 / 0.005191 | 0.002813 / 0.002825 | 0.003753 / 0.003751 | 5.065 / 5.065 | -1.866 / -1.81 |
| 8 | solar_flux high | 0.005484 / 0.005594 | 0.004083 / 0.003947 | 0.003777 / 0.003781 | 5.066 / 5.066 | -1.867 / -1.811 |
| 9 | accommodation low | 0.004853 / 0.004917 | 0.00237 / 0.002371 | 0.00359 / 0.003583 | 5.065 / 5.065 | -1.866 / -1.811 |
| 10 | accommodation high | 0.004966 / 0.005108 | 0.00255 / 0.002723 | 0.003719 / 0.003733 | 5.065 / 5.065 | -1.866 / -1.811 |
| 11 | reflectivity low | 0.005065 / 0.005057 | 0.002917 / 0.002653 | 0.003712 / 0.003717 | 5.066 / 5.066 | -1.866 / -1.811 |
| 12 | reflectivity high | 0.004811 / 0.004758 | 0.002658 / 0.002348 | 0.003726 / 0.00374 | 5.065 / 5.066 | -1.867 / -1.811 |
| 13 | initial_error_deg low | 0.004979 / 0.004916 | 0.002456 / 0.00244 | 0.003794 / 0.003789 | 5.065 / 5.065 | -1.866 / -1.811 |
| 14 | initial_error_deg high | 0.005064 / 0.005049 | 0.002315 / 0.002518 | 0.003664 / 0.003669 | 5.064 / 5.065 | -1.865 / -1.81 |
| 15 | all adverse | 0.005228 / 0.005217 | 0.002288 / 0.002286 | 0.003625 / 0.003637 | 5.067 / 5.067 | -1.866 / -1.813 |

## edge_nadir_ais — nadir_hold_ais on ais_3u (edge, 17 runs)

every dispersion of the AIS nadir hold at its low and high bound, one at a time, then all at the adverse end

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_last_orbit (deg) | 10 | 21.47 ± 23.7 [5.719, 80.15] | 35 % | 18.86 ± 20.4 [4.689, 86.07] | 29 % |
| ake_los_last_orbit (deg) | 5 | 1.929 ± 0.975 [0.4543, 3.836] | 100 % | 1.921 ± 0.99 [0.4882, 4.255] | 100 % |
| power_mean (W) | 0.5 | 1.511 ± 0.00136 [1.506, 1.513] | 0 % | 1.511 ± 0.00166 [1.507, 1.516] | 0 % |
| power_margin_last_orbit (W) | 0 | 5.056 ± 0.427 [4.109, 5.651] | 0 % | 5.079 ± 0.48 [3.807, 5.715] | 100 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_3axis_last_orbit | max | 17 | 180 | 180 | 180 |
| ape_los_last_orbit | max | 17 | 86.07 | 86.07 | 86.07 |
| ake_los_last_orbit | max | 17 | 4.255 | 4.255 | 4.255 |

Edge runs (requirement metrics; run 2j-1 low / 2j high bound of dispersion j, last run all adverse):

| run | case | ape_los_last_orbit MATLAB / engine | ake_los_last_orbit MATLAB / engine | power_mean MATLAB / engine | power_margin_last_orbit MATLAB / engine |
|---|---|---|---|---|---|
| 1 | inertia low | 11.93 / 14.88 | 2.556 / 2.511 | 1.511 / 1.511 | 5.011 / 5.715 |
| 2 | inertia high | 5.739 / 8.297 | 3.122 / 2.863 | 1.511 / 1.511 | 5.228 / 4.999 |
| 3 | residual_dipole low | 59.57 / 27.85 | 1.69 / 2.091 | 1.506 / 1.507 | 4.394 / 5.001 |
| 4 | residual_dipole high | 70.47 / 86.07 | 1.627 / 1.959 | 1.513 / 1.516 | 4.109 / 3.807 |
| 5 | cm_offset low | 8.489 / 6.332 | 0.8134 / 0.799 | 1.511 / 1.511 | 5.424 / 4.292 |
| 6 | cm_offset high | 10.68 / 12.73 | 2.59 / 2.36 | 1.511 / 1.511 | 5.651 / 4.96 |
| 7 | solar_flux low | 9.984 / 12.85 | 1.45 / 1.208 | 1.511 / 1.511 | 4.234 / 4.964 |
| 8 | solar_flux high | 20.7 / 17.3 | 3.836 / 4.255 | 1.511 / 1.511 | 5.083 / 5.478 |
| 9 | kp low | 9.854 / 9.813 | 1.788 / 1.755 | 1.511 / 1.511 | 5.052 / 5.174 |
| 10 | kp high | 13.98 / 13.47 | 0.4543 / 0.4882 | 1.511 / 1.511 | 5.239 / 5.041 |
| 11 | accommodation low | 5.719 / 4.689 | 0.7351 / 0.6999 | 1.511 / 1.511 | 5.471 / 5.528 |
| 12 | accommodation high | 12.3 / 11.53 | 2.977 / 3.142 | 1.511 / 1.511 | 5.26 / 5.168 |
| 13 | reflectivity low | 11.79 / 11.29 | 0.6963 / 0.7017 | 1.511 / 1.511 | 5.19 / 5.575 |
| 14 | reflectivity high | 10.25 / 10.22 | 1.821 / 1.777 | 1.511 / 1.511 | 5.129 / 5.277 |
| 15 | initial_error_deg low | 8.651 / 13.58 | 1.579 / 2.537 | 1.511 / 1.511 | 4.933 / 4.929 |
| 16 | initial_error_deg high | 14.74 / 8.37 | 3.086 / 1.75 | 1.51 / 1.511 | 5.351 / 4.84 |
| 17 | all adverse | 80.15 / 51.32 | 1.963 / 1.764 | 1.513 / 1.512 | 5.196 / 5.587 |

## mc_agile_rw_rcs — agile_slew_rw_rcs on ais_img_3u (montecarlo, 1109 runs)

agile 90 deg pitch slew in 15 s with wheels + cold-gas RCS across dispersions and part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_on_target_p9973 (deg) | 0.01 | 0.01159 ± 0.0235 [0.005566, 0.1114] | 95 % | 0.007897 ± 0.0121 [0.004901, 0.2223] | 98 % |
| wheel_momentum_peak (N m s) | — | 0.003548 ± 5.21e-05 [0.00345, 0.003647] | — | 0.003579 ± 8.86e-05 [0.003393, 0.003955] | — |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 0.2223 | 0.1677 | 0.1299 |

## mc_detumble_ais — detumble_ais on ais_3u (montecarlo, 24 runs)

B-dot detumble of the AIS 3U across inertia, dipole, CM, flux and initial-rate dispersions

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| detumble_time (min) | 284 | 56.64 ± 12.5 [31.17, 74.86] | 100 % | 56.8 ± 14.1 [26.36, 78.29] | 100 % |
| power_mean (W) | 0.5 | 1.527 ± 0.00791 [1.516, 1.547] | 0 % | 1.529 ± 0.0085 [1.516, 1.545] | 0 % |
| power_peak (W) | 1.5 | 1.861 ± 0.139 [1.669, 2.124] | 0 % | 1.863 ± 0.156 [1.656, 2.135] | 0 % |

## mc_fine_img — fine_hold_img on ais_img_3u (montecarlo, 1109 runs)

Fine nadir hold of the imaging 3U (0.01 deg 3-sigma) across mass-property, magnetic, aero, SRP, space-weather dispersions and part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_p9973 (deg) | 0.01 | 0.006315 ± 0.00593 [0.004784, 0.03413] | 96 % | 0.00706 ± 0.00784 [0.004566, 0.07051] | 92 % |
| ake_los_p9973 (deg) | 0.005 | 0.004011 ± 0.00642 [0.002236, 0.03409] | 96 % | 0.004848 ± 0.00834 [0.002104, 0.07059] | 91 % |
| rate_stability_p9973 (deg/s) | 0.005 | 0.003774 ± 0.000103 [0.003585, 0.004059] | 100 % | 0.003747 ± 8.77e-05 [0.003506, 0.004163] | 100 % |
| wheel_momentum_peak (N m s) | — | 0.002856 ± 0.000266 [0.002455, 0.003359] | — | 0.002837 ± 0.000243 [0.00234, 0.003515] | — |
| power_mean (W) | 2 | 5.066 ± 0.00529 [5.057, 5.073] | 0 % | 5.066 ± 0.00459 [5.056, 5.078] | 0 % |
| power_margin_last_orbit (W) | 0 | -1.586 ± 0.405 [-2.39, -0.894] | 100 % | -1.485 ± 0.436 [-2.649, -0.5993] | 0 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_p9973 | p99.73 | 1109 | 0.07051 | 0.04877 | 0.01236 |
| ape_los_max | max | 1109 | 0.07241 | 0.07241 | 0.07241 |
| ape_3ax_p9973 | p99.73 | 1109 | 0.0801 | 0.05967 | 0.01676 |
| ake_los_p9973 | p99.73 | 1109 | 0.07059 | 0.04765 | 0.01208 |

## mc_nadir_ais — nadir_hold_ais on ais_3u (montecarlo, 24 runs)

Magnetic-only nadir hold of the AIS 3U (10 deg) across mass-property, magnetic, aero, SRP and space-weather dispersions and sensor/actuator part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_last_orbit (deg) | 10 | 101.7 ± 47 [16.59, 163.8] | 0 % | 71.41 ± 28 [30.66, 145.8] | 0 % |
| ake_los_last_orbit (deg) | 5 | 1.449 ± 0.675 [0.4562, 3.076] | 100 % | 1.623 ± 0.761 [0.4303, 3.172] | 100 % |
| power_mean (W) | 0.5 | 1.512 ± 0.00285 [1.506, 1.516] | 0 % | 1.51 ± 0.0028 [1.506, 1.516] | 0 % |
| power_margin_last_orbit (W) | 0 | 6.825 ± 1.64 [4.261, 8.951] | 0 % | 5.361 ± 1.76 [1.89, 7.802] | 100 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_3axis_last_orbit | max | 24 | 180 | 180 | 180 |
| ape_los_last_orbit | max | 24 | 145.8 | 145.8 | 145.8 |
| ake_los_last_orbit | max | 24 | 3.172 | 3.172 | 3.172 |

## mc_slew_cmg — slew_cmg on ais_img_3u (montecarlo, 1109 runs)

30 deg slew with the 4-SGCMG pyramid across inertia and disturbance dispersions and part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| settle_time_after_slew (s) | 20 | 6.42 ± 0.984 [5, 8.7] | 100 % | 11.24 ± 29.9 [0, 302.6] | 95 % |
| ape_los_on_target_p9973 (deg) | 0.01 | 0.003431 ± 0.000386 [0.002746, 0.004268] | 100 % | 0.008776 ± 0.023 [0.002415, 0.2165] | 92 % |
| wheel_momentum_peak (N m s) | — | 0.004 ± 0 [0.004, 0.004] | — | 0.004 ± 0 [0.004, 0.004] | — |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 0.2165 | 0.1963 | 0.133 |

## mc_slew_img — slew_img on ais_img_3u (montecarlo, 1109 runs)

30 deg target slew in 60 s and settle, imaging 3U, across inertia and disturbance dispersions and part errors

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| settle_time_after_slew (s) | 20 | 6.88 ± 1.54 [3.9, 9.9] | 100 % | 11.77 ± 30.4 [1, 302.3] | 95 % |
| ape_los_on_target_p9973 (deg) | 0.01 | 0.006286 ± 0.00116 [0.005216, 0.01145] | 98 % | 0.01138 ± 0.0226 [0.004371, 0.217] | 92 % |
| wheel_momentum_peak (N m s) | — | 0.002567 ± 0.000142 [0.002285, 0.002847] | — | 0.002586 ± 0.000134 [0.002224, 0.002893] | — |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 0.217 | 0.1951 | 0.1331 |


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

