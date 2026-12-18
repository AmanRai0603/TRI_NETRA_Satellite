# Monte Carlo and edge-case campaigns: Rust engine vs MATLAB twin

Owner: Agastya. `tools/engine.py campaign` flies every campaign of `campaigns/*.toml` on the Rust engine
(POP in the loop, C flight software behind the byte HAL) with the draws of `asils.campaign.draw`:
the same dispersions, bounds, run count and per-run seeds (seed + 7919 k). Edge campaigns put each
dispersion at its low and high bound one at a time, then, for each judged requirement, every dispersion at the corner the seeded search found adverse for it (A9, tools/sensitivity.py).

Two differences are by design and are named, not hidden: the random streams (Mersenne twister vs
SplitMix64 / Python) so MC realisations differ and only distributions compare; and the flight software
on the engine keeps the NOMINAL (ground-calibrated) inertia while the plant is dispersed, whereas the
MATLAB twin's control laws read the dispersed inertia.

The run counts are not the same on both sides (edge_fine_img: MATLAB twin 15, engine 30; edge_nadir_ais: MATLAB twin 17, engine 31; mc_agile_rw_rcs: MATLAB twin 20, engine 1109; mc_fine_img: MATLAB twin 24, engine 1109; mc_nadir_ais: MATLAB twin 24, engine 1109; mc_slew_cmg: MATLAB twin 20, engine 1109; mc_slew_img: MATLAB twin 40, engine 1109), so pass rates and spreads compare samples of different size.
Of the 26 judged metrics that both sides report, the engine's pass rate is lower than the twin's on 11 (the engine the more conservative there), higher on 9 (the MATLAB twin the more conservative there), equal on 6.

## edge_fine_img — fine_hold_img on ais_img_3u (edge, 30 runs)

every dispersion of the imaging fine hold (the Monte Carlo's, none left out) at its low and high bound, one at a time, then, for each judged requirement, every dispersion at the corner the seeded search found adverse for it (S13.9, A9, DR-vv-006)

Seed 20260933, a stream of its own (A16). Dispersions of edge_fine_img with no stated source (DR-vv-008, reported, not refused): inertia, residual_dipole, cm_offset, solar_flux, accommodation, reflectivity, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, ltan_h, alt_km (12 of 12).

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_p9973 (deg) | 0.01 | 0.00502 ± 0.000217 [0.004744, 0.005484] | 100 % | 0.006472 ± 0.00405 [0.00479, 0.02091] | 90.0 % |
| ape_los_eclipse_60s_p9973 (deg) | 0.01 | — | — | 0.004888 ± 0.000448 [0.003963, 0.005664] | 100 % |
| ake_los_p9973 (deg) | 0.005 | 0.002652 ± 0.000441 [0.002288, 0.004083] | 100 % | 0.004331 ± 0.00481 [0.002318, 0.02143] | 86.6 % |
| rate_stability_p9973 (deg/s) | 0.005 | 0.00372 ± 5.97e-05 [0.00359, 0.003804] | 100 % | 0.003746 ± 0.000101 [0.003511, 0.003975] | 100 % |
| wheel_momentum_peak (N m s) | — | 0.002747 ± 0.000175 [0.002609, 0.003189] | — | 0.002728 ± 0.000104 [0.002598, 0.003056] | — |
| power_mean (W) | 6 | 5.065 ± 0.0011 [5.064, 5.069] | 0.0 % | 5.066 ± 0.00108 [5.064, 5.069] | 100 % |
| power_margin_last_orbit (W) | 0 | -1.866 ± 0.000753 [-1.869, -1.865] | 100 % | -1.746 ± 0.275 [-2.4, -1.273] | 0.0 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_p9973 | p99.73 | 30 | 0.02091 | 0.02706 | 0.006906 |
| ape_los_max | max | 30 | 0.02706 | 0.02706 | 0.02706 |
| ape_los_eclipse_60s_p9973 | p99.73 | 30 | 0.005664 | 0.006837 | 0.004966 |
| ape_3ax_p9973 | p99.73 | 30 | 0.02292 | 0.02767 | 0.008823 |
| ake_los_p9973 | p99.73 | 30 | 0.02143 | 0.0265 | 0.006716 |

Edge runs (requirement metrics; run 2j-1 low / 2j high bound of dispersion j, run 2n + j the searched adverse corner of the j-th judged requirement):

| run | case | ape_los_p9973 MATLAB / engine | ape_los_eclipse_60s_p9973 MATLAB / engine | ake_los_p9973 MATLAB / engine | rate_stability_p9973 MATLAB / engine | power_mean MATLAB / engine | power_margin_last_orbit MATLAB / engine |
|---|---|---|---|---|---|---|---|
| 1 | inertia low | 0.00476 / 0.004939 | — / 0.005454 | 0.002348 / 0.002355 | 0.003745 / 0.003693 | 5.065 / 5.065 | -1.866 / -1.811 |
| 2 | inertia high | 0.004861 / 0.005639 | — / 0.005299 | 0.002689 / 0.002879 | 0.003696 / 0.003688 | 5.065 / 5.065 | -1.866 / -1.811 |
| 3 | residual_dipole low | 0.004946 / 0.004999 | — / 0.004828 | 0.002742 / 0.002452 | 0.003697 / 0.003755 | 5.066 / 5.064 | -1.866 / -1.809 |
| 4 | residual_dipole high | 0.005388 / 0.004893 | — / 0.004261 | 0.002667 / 0.002683 | 0.003804 / 0.003736 | 5.069 / 5.069 | -1.869 / -1.813 |
| 5 | cm_offset low | 0.004744 / 0.005449 | — / 0.004646 | 0.002358 / 0.002946 | 0.003762 / 0.003782 | 5.066 / 5.065 | -1.867 / -1.811 |
| 6 | cm_offset high | 0.00505 / 0.005206 | — / 0.004749 | 0.002531 / 0.00258 | 0.003743 / 0.003745 | 5.065 / 5.066 | -1.866 / -1.812 |
| 7 | solar_flux low | 0.0051 / 0.005174 | — / 0.005507 | 0.002813 / 0.002599 | 0.003753 / 0.003785 | 5.065 / 5.065 | -1.866 / -1.811 |
| 8 | solar_flux high | 0.005484 / 0.004957 | — / 0.004075 | 0.004083 / 0.002454 | 0.003777 / 0.003662 | 5.066 / 5.065 | -1.867 / -1.811 |
| 9 | accommodation low | 0.004853 / 0.005043 | — / 0.004657 | 0.00237 / 0.002341 | 0.00359 / 0.003754 | 5.065 / 5.065 | -1.866 / -1.81 |
| 10 | accommodation high | 0.004966 / 0.005192 | — / 0.003963 | 0.00255 / 0.002701 | 0.003719 / 0.003667 | 5.065 / 5.066 | -1.866 / -1.812 |
| 11 | reflectivity low | 0.005065 / 0.005676 | — / 0.004943 | 0.002917 / 0.00263 | 0.003712 / 0.003721 | 5.066 / 5.065 | -1.866 / -1.81 |
| 12 | reflectivity high | 0.004811 / 0.005092 | — / 0.00461 | 0.002658 / 0.002778 | 0.003726 / 0.003668 | 5.065 / 5.066 | -1.867 / -1.812 |
| 13 | initial_error_deg low | 0.004979 / 0.005383 | — / 0.004605 | 0.002456 / 0.002799 | 0.003794 / 0.003854 | 5.065 / 5.065 | -1.866 / -1.811 |
| 14 | initial_error_deg high | 0.005064 / 0.005014 | — / 0.004513 | 0.002315 / 0.002487 | 0.003664 / 0.003759 | 5.064 / 5.066 | -1.865 / -1.812 |
| 15 | arg_lat_deg low | 0.005228 / 0.005004 | — / 0.004871 | 0.002288 / 0.002318 | 0.003625 / 0.003792 | 5.067 / 5.065 | -1.866 / -1.811 |
| 16 | arg_lat_deg high | — / 0.005042 | — / 0.005287 | — / 0.00292 | — / 0.003698 | — / 5.065 | — / -1.811 |
| 17 | inertia_products low | — / 0.004957 | — / 0.00514 | — / 0.002405 | — / 0.003707 | — / 5.066 | — / -1.812 |
| 18 | inertia_products high | — / 0.005277 | — / 0.004964 | — / 0.002534 | — / 0.003841 | — / 5.066 | — / -1.812 |
| 19 | epoch_days low | — / 0.005257 | — / 0.005462 | — / 0.002953 | — / 0.003782 | — / 5.067 | — / -1.812 |
| 20 | epoch_days high | — / 0.005169 | — / 0.005664 | — / 0.002605 | — / 0.003769 | — / 5.067 | — / -1.815 |
| 21 | ltan_h low | — / 0.02091 | — / 0.004631 | — / 0.02143 | — / 0.003862 | — / 5.065 | — / -1.285 |
| 22 | ltan_h high | — / 0.004942 | — / 0.004805 | — / 0.003145 | — / 0.003697 | — / 5.064 | — / -2.387 |
| 23 | alt_km low | — / 0.005157 | — / 0.005532 | — / 0.002712 | — / 0.003618 | — / 5.065 | — / -1.821 |
| 24 | alt_km high | — / 0.005054 | — / 0.004663 | — / 0.003137 | — / 0.003586 | — / 5.067 | — / -1.803 |
| 25 | adverse for ape_los_p9973 | — / 0.006497 | — / 0.00454 | — / 0.006655 | — / 0.003511 | — / 5.067 | — / -1.297 |
| 26 | adverse for ape_los_eclipse_60s_p9973 | — / 0.005002 | — / 0.005628 | — / 0.002826 | — / 0.003907 | — / 5.066 | — / -1.299 |
| 27 | adverse for ake_los_p9973 | — / 0.01452 | — / 0.00452 | — / 0.01429 | — / 0.003953 | — / 5.065 | — / -1.273 |
| 28 | adverse for rate_stability_p9973 | — / 0.01889 | — / 0.005203 | — / 0.01846 | — / 0.003975 | — / 5.066 | — / -1.298 |
| 29 | adverse for power_mean | — / 0.00504 | — / 0.004833 | — / 0.002473 | — / 0.003723 | — / 5.067 | — / -1.278 |
| 30 | adverse for power_margin_last_orbit | — / 0.00479 | — / 0.004785 | — / 0.002375 | — / 0.003676 | — / 5.067 | — / -2.4 |

## edge_nadir_ais — nadir_hold_ais on ais_3u (edge, 31 runs)

every dispersion of the AIS nadir hold (the Monte Carlo's, none left out) at its low and high bound, one at a time, then, for each judged requirement, every dispersion at the corner the seeded search found adverse for it (S13.9, A9, DR-vv-006)

Seed 20260934, a stream of its own (A16). Dispersions of edge_nadir_ais with no stated source (DR-vv-008, reported, not refused): inertia, residual_dipole, cm_offset, solar_flux, kp, accommodation, reflectivity, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, ltan_h, alt_km (13 of 13).

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_last_orbit (deg) | 10 | 21.47 ± 23.7 [5.719, 80.15] | 35.2 % | 28.53 ± 39.1 [6.074, 177.6] | 25.8 % |
| ake_los_last_orbit (deg) | 5 | 1.929 ± 0.975 [0.4543, 3.836] | 100 % | 2.04 ± 0.765 [0.6437, 3.761] | 100 % |
| power_mean (W) | 2 | 1.511 ± 0.00136 [1.506, 1.513] | 0.0 % | 1.511 ± 0.00213 [1.506, 1.516] | 100 % |
| power_margin_last_orbit (W) | 0 | 5.056 ± 0.427 [4.109, 5.651] | 0.0 % | 4.926 ± 0.9 [1.485, 5.779] | 100 % |
| body_rate_max (deg/s) | 2 | — | — | 0.3007 ± 0.232 [0.1324, 1.042] | 100 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_3axis_last_orbit | max | 31 | 180 | 180 | 180 |
| ape_los_last_orbit | max | 31 | 177.6 | 177.6 | 177.6 |
| ake_los_last_orbit | max | 31 | 3.761 | 3.761 | 3.761 |

Edge runs (requirement metrics; run 2j-1 low / 2j high bound of dispersion j, run 2n + j the searched adverse corner of the j-th judged requirement):

| run | case | ape_los_last_orbit MATLAB / engine | ake_los_last_orbit MATLAB / engine | power_mean MATLAB / engine | power_margin_last_orbit MATLAB / engine | body_rate_max MATLAB / engine |
|---|---|---|---|---|---|---|
| 1 | inertia low | 11.93 / 16.49 | 2.556 / 1.737 | 1.511 / 1.511 | 5.011 / 5.779 | — / 0.2115 |
| 2 | inertia high | 5.739 / 9.502 | 3.122 / 1.907 | 1.511 / 1.511 | 5.228 / 5.258 | — / 0.2343 |
| 3 | residual_dipole low | 59.57 / 47.8 | 1.69 / 1.753 | 1.506 / 1.506 | 4.394 / 4.748 | — / 0.2671 |
| 4 | residual_dipole high | 70.47 / 71.03 | 1.627 / 0.9656 | 1.513 / 1.513 | 4.109 / 2.152 | — / 0.4051 |
| 5 | cm_offset low | 8.489 / 8.695 | 0.8134 / 3.083 | 1.511 / 1.511 | 5.424 / 5.229 | — / 0.2271 |
| 6 | cm_offset high | 10.68 / 10.21 | 2.59 / 3.312 | 1.511 / 1.511 | 5.651 / 5.278 | — / 0.2102 |
| 7 | solar_flux low | 9.984 / 6.707 | 1.45 / 2.109 | 1.511 / 1.511 | 4.234 / 5.204 | — / 0.2069 |
| 8 | solar_flux high | 20.7 / 19.35 | 3.836 / 0.8106 | 1.511 / 1.511 | 5.083 / 5.539 | — / 0.2728 |
| 9 | kp low | 9.854 / 6.074 | 1.788 / 0.9863 | 1.511 / 1.511 | 5.052 / 5.301 | — / 0.2056 |
| 10 | kp high | 13.98 / 13.09 | 0.4543 / 1.707 | 1.511 / 1.511 | 5.239 / 4.745 | — / 0.2394 |
| 11 | accommodation low | 5.719 / 8.942 | 0.7351 / 2.217 | 1.511 / 1.511 | 5.471 / 5.005 | — / 0.233 |
| 12 | accommodation high | 12.3 / 11.28 | 2.977 / 2.229 | 1.511 / 1.511 | 5.26 / 5.288 | — / 0.2203 |
| 13 | reflectivity low | 11.79 / 18.35 | 0.6963 / 0.6437 | 1.511 / 1.511 | 5.19 / 5.728 | — / 0.2213 |
| 14 | reflectivity high | 10.25 / 11.21 | 1.821 / 1.431 | 1.511 / 1.51 | 5.129 / 5.184 | — / 0.2248 |
| 15 | initial_error_deg low | 8.651 / 15.52 | 1.579 / 2.243 | 1.511 / 1.511 | 4.933 / 4.482 | — / 0.1802 |
| 16 | initial_error_deg high | 14.74 / 6.449 | 3.086 / 3.221 | 1.51 / 1.511 | 5.351 / 5.248 | — / 0.1324 |
| 17 | arg_lat_deg low | 80.15 / 11.43 | 1.963 / 2.805 | 1.513 / 1.511 | 5.196 / 5.085 | — / 0.2337 |
| 18 | arg_lat_deg high | — / 10.42 | — / 1.839 | — / 1.511 | — / 5.523 | — / 0.2197 |
| 19 | inertia_products low | — / 10.07 | — / 2.56 | — / 1.511 | — / 5.332 | — / 0.225 |
| 20 | inertia_products high | — / 11.86 | — / 1.883 | — / 1.511 | — / 5.369 | — / 0.2235 |
| 21 | epoch_days low | — / 11.7 | — / 1.855 | — / 1.511 | — / 5.314 | — / 0.22 |
| 22 | epoch_days high | — / 9.122 | — / 2.835 | — / 1.511 | — / 4.872 | — / 0.2363 |
| 23 | ltan_h low | — / 12.85 | — / 1.163 | — / 1.511 | — / 5.514 | — / 0.2148 |
| 24 | ltan_h high | — / 10.77 | — / 2.535 | — / 1.511 | — / 4.814 | — / 0.2272 |
| 25 | alt_km low | — / 12.12 | — / 2.24 | — / 1.511 | — / 5.084 | — / 0.2205 |
| 26 | alt_km high | — / 9.324 | — / 1.644 | — / 1.511 | — / 5.216 | — / 0.2247 |
| 27 | adverse for ape_los_last_orbit | — / 177.6 | — / 3.761 | — / 1.514 | — / 4.386 | — / 0.9005 |
| 28 | adverse for ake_los_last_orbit | — / 32.84 | — / 2.718 | — / 1.506 | — / 5.126 | — / 0.1495 |
| 29 | adverse for power_mean | — / 121.3 | — / 1.852 | — / 1.516 | — / 4.486 | — / 1.042 |
| 30 | adverse for power_margin_last_orbit | — / 80.98 | — / 1.215 | — / 1.515 | — / 1.485 | — / 0.2833 |
| 31 | adverse for body_rate_max | — / 81.39 | — / 1.996 | — / 1.516 | — / 4.92 | — / 1.01 |

## mc_agile_rw_rcs — agile_slew_rw_rcs on ais_img_3u (montecarlo, 1109 runs)

agile 90 deg pitch slew in 15 s with wheels + cold-gas RCS across dispersions and part errors

Seed 20260930, a stream of its own (A16). Dispersions of mc_agile_rw_rcs with no stated source (DR-vv-008, reported, not refused): inertia, residual_dipole, cm_offset, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, ltan_h, alt_km (9 of 9).

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_on_target_p9973 (deg) | 0.01 | 0.01159 ± 0.0235 [0.005566, 0.1114] | 95.0 % | 0.00757 ± 0.00993 [0.004687, 0.1978] | 98.4 % |
| wheel_momentum_peak (N m s) | — | 0.003548 ± 5.21e-05 [0.00345, 0.003647] | — | 0.003586 ± 9.18e-05 [0.00338, 0.003955] | — |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 0.1978 | 0.1459 | 0.1247 |

## mc_detumble_ais — detumble_ais on ais_3u (montecarlo, 24 runs)

B-dot detumble of the AIS 3U across inertia, dipole, CM, flux and initial-rate dispersions

Seed 20260927, a stream of its own (A16). Dispersions of mc_detumble_ais with no stated source (DR-vv-008, reported, not refused): inertia, mass, residual_dipole, cm_offset, solar_flux, initial_rate_deg_s, arg_lat_deg, inertia_products, epoch_days, ltan_h, alt_km (11 of 11).

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| detumble_time (min) | 284 | 56.64 ± 12.5 [31.17, 74.86] | 100 % | 63.18 ± 23.8 [20.82, 95.69] | 100 % |
| power_mean (W) | 2 | 1.527 ± 0.00791 [1.516, 1.547] | 0.0 % | 1.531 ± 0.014 [1.51, 1.55] | 100 % |
| power_peak (W) | 1.5 | 1.861 ± 0.139 [1.669, 2.124] | 0.0 % | 1.943 ± 0.219 [1.564, 2.153] | 0.0 % |

## mc_fine_img — fine_hold_img on ais_img_3u (montecarlo, 1109 runs)

Fine nadir hold of the imaging 3U (0.01 deg 3-sigma) across mass-property, magnetic, aero, SRP, space-weather dispersions and part errors

Seed 20260929, a stream of its own (A16). Dispersions of mc_fine_img with no stated source (DR-vv-008, reported, not refused): inertia, residual_dipole, cm_offset, solar_flux, accommodation, reflectivity, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, ltan_h, alt_km (12 of 12).

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_p9973 (deg) | 0.01 | 0.006315 ± 0.00593 [0.004784, 0.03413] | 95.8 % | 0.007061 ± 0.00783 [0.004566, 0.07057] | 91.7 % |
| ape_los_eclipse_60s_p9973 (deg) | 0.01 | — | — | 0.01849 ± 0.111 [0.003771, 1.38] | 97.0 % |
| ake_los_p9973 (deg) | 0.005 | 0.004011 ± 0.00642 [0.002236, 0.03409] | 95.8 % | 0.00485 ± 0.00834 [0.002101, 0.07064] | 90.9 % |
| rate_stability_p9973 (deg/s) | 0.005 | 0.003774 ± 0.000103 [0.003585, 0.004059] | 100 % | 0.003747 ± 8.76e-05 [0.003512, 0.004163] | 100 % |
| wheel_momentum_peak (N m s) | — | 0.002856 ± 0.000266 [0.002455, 0.003359] | — | 0.002837 ± 0.000243 [0.00234, 0.003515] | — |
| power_mean (W) | 6 | 5.066 ± 0.00529 [5.057, 5.073] | 0.0 % | 5.066 ± 0.00459 [5.056, 5.078] | 100 % |
| power_margin_last_orbit (W) | 0 | -1.586 ± 0.405 [-2.39, -0.894] | 100 % | -1.485 ± 0.436 [-2.649, -0.5993] | 0.0 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_p9973 | p99.73 | 1109 | 0.07057 | 0.04835 | 0.01234 |
| ape_los_max | max | 1109 | 0.07246 | 0.07246 | 0.07246 |
| ape_los_eclipse_60s_p9973 | p99.73 | 1109 | 1.38 | — | 0.005489 |
| ape_3ax_p9973 | p99.73 | 1109 | 0.08006 | 0.05985 | 0.01673 |
| ake_los_p9973 | p99.73 | 1109 | 0.07064 | 0.04699 | 0.01206 |

## mc_nadir_ais — nadir_hold_ais on ais_3u (montecarlo, 1109 runs)

Magnetic-only nadir hold of the AIS 3U (10 deg) across mass-property, magnetic, aero, SRP and space-weather dispersions and sensor/actuator part errors

Seed 20260928, a stream of its own (A16). Dispersions of mc_nadir_ais with no stated source (DR-vv-008, reported, not refused): inertia, residual_dipole, cm_offset, solar_flux, kp, accommodation, reflectivity, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, ltan_h, alt_km (13 of 13).

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| ape_los_last_orbit (deg) | 10 | 101.7 ± 47 [16.59, 163.8] | 0.0 % | 76.77 ± 39.8 [5.794, 178] | 0.5 % |
| ake_los_last_orbit (deg) | 5 | 1.449 ± 0.675 [0.4562, 3.076] | 100 % | 1.592 ± 0.708 [0.3678, 4.673] | 100 % |
| power_mean (W) | 2 | 1.512 ± 0.00285 [1.506, 1.516] | 0.0 % | 1.511 ± 0.00283 [1.505, 1.518] | 100 % |
| power_margin_last_orbit (W) | 0 | 6.825 ± 1.64 [4.261, 8.951] | 0.0 % | 6.24 ± 1.63 [0.7726, 9.217] | 100 % |
| body_rate_max (deg/s) | 2 | — | — | 0.3708 ± 0.176 [0.07968, 1.123] | 100 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_3axis_last_orbit | max | 1109 | 180 | 180 | 180 |
| ape_los_last_orbit | max | 1109 | 178 | 178 | 178 |
| ake_los_last_orbit | max | 1109 | 4.673 | 4.673 | 4.673 |

## mc_slew_cmg — slew_cmg on ais_img_3u (montecarlo, 1109 runs)

30 deg slew with the 4-SGCMG pyramid across inertia and disturbance dispersions and part errors

Seed 20260931, a stream of its own (A16). Dispersions of mc_slew_cmg with no stated source (DR-vv-008, reported, not refused): inertia, residual_dipole, cm_offset, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, ltan_h, alt_km (9 of 9).

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| settle_time_after_slew (s) | 20 | 6.42 ± 0.984 [5, 8.7] | 100 % | 11.79 ± 36.2 [0, 301.6] | 94.2 % |
| ape_los_on_target_p9973 (deg) | 0.01 | 0.003431 ± 0.000386 [0.002746, 0.004268] | 100 % | 0.06623 ± 0.41 [0.002567, 7.124] | 91.8 % |
| wheel_momentum_peak (N m s) | — | 0.004 ± 0 [0.004, 0.004] | — | 0.004 ± 0 [0.004, 0.004] | — |
| body_rate_max (deg/s) | 2 | — | — | 1.033 ± 0.137 [0.9928, 3.694] | 99.7 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 7.124 | 3.168 | 1.915 |

## mc_slew_img — slew_img on ais_img_3u (montecarlo, 1109 runs)

30 deg target slew in 60 s and settle, imaging 3U, across inertia and disturbance dispersions and part errors

Seed 20260932, a stream of its own (A16). Dispersions of mc_slew_img with no stated source (DR-vv-008, reported, not refused): inertia, residual_dipole, cm_offset, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, ltan_h, alt_km (9 of 9).

| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |
|---|---:|---|---:|---|---:|
| settle_time_after_slew (s) | 20 | 6.88 ± 1.54 [3.9, 9.9] | 100 % | 9.979 ± 24.6 [0, 294.9] | 95.8 % |
| ape_los_on_target_p9973 (deg) | 0.01 | 0.006286 ± 0.00116 [0.005216, 0.01145] | 97.5 % | 0.05254 ± 0.331 [0.004566, 4.854] | 93.0 % |
| wheel_momentum_peak (N m s) | — | 0.002567 ± 0.000142 [0.002285, 0.002847] | — | 0.002588 ± 0.000143 [0.002242, 0.003062] | — |
| body_rate_max (deg/s) | 2 | — | — | 1.026 ± 0.0749 [0.9949, 2.246] | 99.8 % |

ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;
ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.

| metric | statistic | runs | temporal | ensemble | mixed |
|---|---|---:|---:|---:|---:|
| ape_los_on_target_p9973 | p99.73 | 1109 | 4.854 | 3.03 | 1.847 |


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

