# Sensitivity and the worst-case search of the edge campaigns

**In one line:** for each edge campaign, which dispersions drive each judged requirement (Morris screening) and the corner of the dispersions' box most adverse to it (a seeded search), flown on the campaign's own adverse run (`tools/sensitivity.py`; S13.9, T2 then A9; DR-vv-006, the developer's proposed defaults, unsigned).

The factors are the campaign's dispersions, each from its low (0) to its high (1) bound; every other draw of the run (its random stream, the directions of the CM offset, the dipole and the initial error) is the adverse run's own, so a difference is the factors' alone. mu* is the mean magnitude of a factor's elementary effects over the whole range, in the metric's unit (the drivers, largest first); mu their mean (its sign the side that raises the value); sigma their spread (interaction or curvature). Rankings and corners are reported, never tuned.

## edge_fine_img (ais_img_3u, fine_hold_img)

12 factors; seed 20260935; Morris r = 20 on 4 levels (260 runs on run 25); search budget 200 runs a requirement; 1466 runs flown in 5471 s wall.

**ape_los_p9973** (against req.ape, <=; 12 of 12 factors ranked, Sobol owed):

| factor | mu* [deg] | mu | sigma |
|---|---|---|---|
| epoch_days | 0.009903 | -0.009859 | 0.02305 |
| ltan_h | 0.00745 | 0.0071 | 0.01882 |
| alt_km | 0.002838 | -0.00255 | 0.005955 |
| arg_lat_deg | 0.00249 | -0.0005486 | 0.008078 |
| inertia_products | 1.887e-05 | -1.612e-06 | 2.326e-05 |
| accommodation | 1.487e-05 | -9.124e-06 | 4.295e-05 |
| inertia | 1.405e-05 | 4.744e-06 | 2.101e-05 |
| cm_offset | 1.329e-05 | 5.895e-06 | 1.924e-05 |
| reflectivity | 1.021e-05 | 4.697e-06 | 1.576e-05 |
| residual_dipole | 9.604e-06 | 3.485e-06 | 1.499e-05 |
| solar_flux | 8.922e-06 | 3.47e-07 | 1.107e-05 |
| initial_error_deg | 4.076e-06 | -8.28e-07 | 5.999e-06 |

**ape_los_eclipse_60s_p9973** (against req.ape, <=; 12 of 12 factors ranked, Sobol owed):

| factor | mu* [deg] | mu | sigma |
|---|---|---|---|
| epoch_days | 0.3798 | 0.2776 | 0.9525 |
| initial_error_deg | 0.1742 | 0.1742 | 0.5181 |
| arg_lat_deg | 0.1041 | -0.104 | 0.3157 |
| ltan_h | 0.01916 | -0.01877 | 0.0492 |
| residual_dipole | 0.01242 | -0.01019 | 0.05099 |
| alt_km | 0.005187 | 0.003779 | 0.01197 |
| inertia | 0.001192 | 0.001143 | 0.005164 |
| inertia_products | 0.001165 | 0.001139 | 0.004138 |
| solar_flux | 0.0002138 | -0.0001979 | 0.0008893 |
| reflectivity | 0.0001794 | -0.0001732 | 0.000758 |
| cm_offset | 3.759e-05 | 3.109e-05 | 0.0001141 |
| accommodation | 1.113e-05 | -2.823e-07 | 1.54e-05 |

**ake_los_p9973** (against req.ake, <=; 12 of 12 factors ranked, Sobol owed):

| factor | mu* [deg] | mu | sigma |
|---|---|---|---|
| epoch_days | 0.01127 | -0.01124 | 0.02405 |
| ltan_h | 0.008089 | 0.006998 | 0.01939 |
| alt_km | 0.00292 | -0.002573 | 0.005931 |
| arg_lat_deg | 0.002597 | -0.0004658 | 0.008156 |
| inertia | 1.287e-05 | 6.02e-06 | 3.923e-05 |
| accommodation | 1.145e-05 | -7.536e-06 | 4.008e-05 |
| reflectivity | 1.065e-05 | 9.202e-06 | 2.848e-05 |
| cm_offset | 1.02e-05 | 4.249e-06 | 2.312e-05 |
| inertia_products | 6.039e-06 | -6.287e-07 | 1.147e-05 |
| residual_dipole | 5.103e-06 | 1.783e-06 | 1.274e-05 |
| initial_error_deg | 4.822e-06 | 2.669e-06 | 1.108e-05 |
| solar_flux | 3.906e-06 | -2.74e-07 | 7.954e-06 |

**rate_stability_p9973** (against req.rks, <=; 12 of 12 factors ranked, Sobol owed):

| factor | mu* [deg/s] | mu | sigma |
|---|---|---|---|
| inertia | 0.0001411 | -0.0001411 | 1.775e-05 |
| epoch_days | 8.426e-05 | -7.249e-05 | 0.0001276 |
| ltan_h | 5.377e-05 | 4.267e-05 | 0.0001035 |
| inertia_products | 2.356e-05 | -1.067e-05 | 2.943e-05 |
| arg_lat_deg | 2.279e-05 | 1.693e-05 | 2.995e-05 |
| alt_km | 2.156e-05 | -8.877e-06 | 2.607e-05 |
| accommodation | 4.684e-06 | 2.223e-07 | 6.704e-06 |
| initial_error_deg | 4.665e-06 | 4.904e-07 | 5.495e-06 |
| reflectivity | 4.602e-06 | 5.672e-07 | 5.642e-06 |
| residual_dipole | 4.346e-06 | 1.742e-06 | 5.646e-06 |
| cm_offset | 4.252e-06 | -5.402e-07 | 5.034e-06 |
| solar_flux | 4.005e-06 | -1.471e-07 | 5.123e-06 |

**power_mean** (against req.pavg, <=; 12 of 12 factors ranked, Sobol owed):

| factor | mu* [W] | mu | sigma |
|---|---|---|---|
| epoch_days | 0.004574 | 0.003863 | 0.00504 |
| arg_lat_deg | 0.003688 | -0.000735 | 0.004021 |
| ltan_h | 0.00176 | -0.001242 | 0.001584 |
| residual_dipole | 0.00121 | 0.0009555 | 0.001442 |
| alt_km | 0.000423 | 0.000423 | 0.0002141 |
| inertia_products | 0.0002195 | 0.0002195 | 1.557e-05 |
| initial_error_deg | 8.196e-05 | -2.633e-05 | 9.46e-05 |
| solar_flux | 4.429e-05 | 4.429e-05 | 4.088e-05 |
| cm_offset | 2.808e-05 | 2.808e-05 | 2.195e-05 |
| accommodation | 3.79e-06 | -3.79e-06 | 3.446e-06 |
| inertia | 2.828e-06 | 3.564e-07 | 3.308e-06 |
| reflectivity | 1.158e-06 | -1.158e-06 | 7.489e-07 |

**power_margin_last_orbit** (against scenario, >=; 12 of 12 factors ranked, Sobol owed):

| factor | mu* [W] | mu | sigma |
|---|---|---|---|
| ltan_h | 1.153 | -1.153 | 0.05464 |
| epoch_days | 0.7462 | 0.1767 | 0.7454 |
| alt_km | 0.02158 | 0.02158 | 0.003796 |
| arg_lat_deg | 0.01717 | 0.004547 | 0.01775 |
| residual_dipole | 0.001169 | -0.0005821 | 0.001317 |
| inertia_products | 0.0002272 | -0.0002272 | 1.259e-05 |
| solar_flux | 4.593e-05 | -4.593e-05 | 3.747e-05 |
| cm_offset | 3.462e-05 | -3.462e-05 | 2.292e-05 |
| accommodation | 3.484e-06 | 3.484e-06 | 3.267e-06 |
| initial_error_deg | 2.506e-06 | -2.506e-06 | 7.602e-07 |
| inertia | 2.361e-06 | 3.613e-07 | 2.751e-06 |
| reflectivity | 1.165e-06 | 1.148e-06 | 9.893e-07 |

Sobol indices: owed (Morris ranks more than the stated number of factors), **not flown in this step**: n = 1024 needs 14336 runs.

The searched corners (run 2n + j of the campaign flies the j-th):

| run | metric | requirement | searched value | all upper | runs | how | starting from | corner (high bound) |
|---|---|---|---|---|---|---|---|---|
| 25 | ape_los_p9973 | <= 0.01 deg | 0.006573 | 0.004852 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | inertia, solar_flux, arg_lat_deg, inertia_products |
| 26 | ape_los_eclipse_60s_p9973 | <= 0.01 deg | 0.00564 | 0.005508 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | solar_flux, reflectivity, initial_error_deg, arg_lat_deg, inertia_products, epoch_days |
| 27 | ake_los_p9973 | <= 0.005 deg | 0.01465 | 0.00239 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | solar_flux, accommodation, reflectivity, initial_error_deg, arg_lat_deg, alt_km |
| 28 | rate_stability_p9973 | <= 0.005 deg/s | 0.003984 | 0.003732 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | residual_dipole, cm_offset, solar_flux, accommodation |
| 29 | power_mean | <= 6 W | 5.067 | 5.064 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | inertia, cm_offset, solar_flux, reflectivity, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, alt_km |
| 30 | power_margin_last_orbit | >= 0 W | -2.4 | -2.384 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | inertia, residual_dipole, cm_offset, solar_flux, reflectivity, initial_error_deg, arg_lat_deg, inertia_products, epoch_days, ltan_h |

## edge_nadir_ais (ais_3u, nadir_hold_ais)

13 factors; seed 20260936; Morris r = 20 on 4 levels (280 runs on run 27); search budget 200 runs a requirement; 1285 runs flown in 1456 s wall.

**ape_los_last_orbit** (against req.ape, <=; 13 of 13 factors ranked, Sobol owed):

| factor | mu* [deg] | mu | sigma |
|---|---|---|---|
| residual_dipole | 60.14 | 55.2 | 42.95 |
| epoch_days | 48.06 | 10.19 | 70.6 |
| arg_lat_deg | 37.8 | 6.784 | 52.36 |
| cm_offset | 37.66 | 29.63 | 46.29 |
| initial_error_deg | 36.17 | -18.32 | 42.2 |
| solar_flux | 32.12 | 22.68 | 34.5 |
| inertia | 29.16 | -20.1 | 30.15 |
| ltan_h | 28.8 | 18.95 | 38.23 |
| inertia_products | 28.73 | -9.34 | 39.41 |
| alt_km | 26.9 | 0.85 | 42.57 |
| kp | 22.66 | 0.966 | 33.42 |
| accommodation | 20.18 | 0.7244 | 35.8 |
| reflectivity | 11.52 | -5.751 | 25.55 |

**ake_los_last_orbit** (against req.ake, <=; 13 of 13 factors ranked, Sobol owed):

| factor | mu* [deg] | mu | sigma |
|---|---|---|---|
| arg_lat_deg | 0.9107 | -0.07321 | 1.171 |
| residual_dipole | 0.8373 | -0.5313 | 0.9109 |
| cm_offset | 0.8332 | -0.02255 | 1.197 |
| epoch_days | 0.8109 | 0.09409 | 0.9806 |
| solar_flux | 0.7364 | 0.2407 | 1.01 |
| ltan_h | 0.7148 | 0.4193 | 0.8592 |
| initial_error_deg | 0.6777 | 0.2105 | 0.8255 |
| inertia | 0.6158 | 0.3497 | 0.7084 |
| inertia_products | 0.6017 | -0.159 | 0.7955 |
| kp | 0.5559 | -0.3729 | 0.5767 |
| alt_km | 0.4959 | -0.05841 | 0.7239 |
| accommodation | 0.2802 | -0.1772 | 0.6004 |
| reflectivity | 0.184 | 0.08147 | 0.3511 |

**power_mean** (against req.pavg, <=; 13 of 13 factors ranked, Sobol owed):

| factor | mu* [W] | mu | sigma |
|---|---|---|---|
| residual_dipole | 0.006995 | 0.006995 | 0.001958 |
| initial_error_deg | 0.0009983 | -0.0001161 | 0.00142 |
| inertia | 0.0009382 | -0.0003506 | 0.001262 |
| cm_offset | 0.0009148 | 0.0003889 | 0.001271 |
| inertia_products | 0.0008675 | 8.058e-05 | 0.001212 |
| arg_lat_deg | 0.0008641 | -0.0002763 | 0.001071 |
| ltan_h | 0.0008559 | -0.000184 | 0.001124 |
| solar_flux | 0.0008458 | -0.0002194 | 0.00107 |
| epoch_days | 0.0007461 | -3.715e-06 | 0.0008502 |
| kp | 0.0006174 | -0.0002983 | 0.0007372 |
| alt_km | 0.0004174 | 6.535e-05 | 0.0005498 |
| reflectivity | 0.0002779 | -0.0001591 | 0.0005271 |
| accommodation | 0.0001462 | -3.535e-05 | 0.0002012 |

**power_margin_last_orbit** (against scenario, >=; 13 of 13 factors ranked, Sobol owed):

| factor | mu* [W] | mu | sigma |
|---|---|---|---|
| epoch_days | 4.395 | 0.9467 | 4.868 |
| residual_dipole | 2.669 | -1.664 | 2.598 |
| initial_error_deg | 1.998 | 0.8214 | 2.351 |
| cm_offset | 1.837 | 0.01075 | 2.294 |
| inertia | 1.81 | -0.4195 | 2.324 |
| arg_lat_deg | 1.777 | -0.01734 | 2.144 |
| inertia_products | 1.494 | 0.3475 | 1.844 |
| ltan_h | 1.476 | -0.9157 | 1.833 |
| solar_flux | 1.472 | 0.2936 | 2.062 |
| alt_km | 1.284 | 0.339 | 1.708 |
| kp | 1.237 | 0.1214 | 1.753 |
| reflectivity | 0.7367 | -0.1279 | 1.407 |
| accommodation | 0.6301 | 0.1452 | 1.063 |

**body_rate_max** (against req.wmax, <=; 13 of 13 factors ranked, Sobol owed):

| factor | mu* [deg/s] | mu | sigma |
|---|---|---|---|
| arg_lat_deg | 0.2468 | 0.06273 | 0.3393 |
| epoch_days | 0.2275 | 0.1062 | 0.2745 |
| residual_dipole | 0.1731 | 0.06248 | 0.2749 |
| cm_offset | 0.1699 | -0.02575 | 0.2725 |
| initial_error_deg | 0.1646 | -0.04694 | 0.245 |
| solar_flux | 0.1296 | 0.02347 | 0.1674 |
| inertia | 0.1249 | -0.01984 | 0.2371 |
| ltan_h | 0.1183 | -0.02911 | 0.1675 |
| kp | 0.1111 | -0.04994 | 0.1589 |
| inertia_products | 0.1052 | 0.001353 | 0.1293 |
| alt_km | 0.04786 | -0.03507 | 0.07319 |
| accommodation | 0.04764 | 0.009718 | 0.0835 |
| reflectivity | 0.0379 | -0.02104 | 0.05745 |

Sobol indices: owed (Morris ranks more than the stated number of factors), **not flown in this step**: n = 1024 needs 15360 runs.

The searched corners (run 2n + j of the campaign flies the j-th):

| run | metric | requirement | searched value | all upper | runs | how | starting from | corner (high bound) |
|---|---|---|---|---|---|---|---|---|
| 27 | ape_los_last_orbit | <= 10 deg | 174 | 118.6 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | residual_dipole, cm_offset, kp, accommodation, inertia_products, alt_km |
| 28 | ake_los_last_orbit | <= 5 deg | 2.718 | 0.9583 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | inertia, solar_flux, inertia_products, epoch_days, alt_km |
| 29 | power_mean | <= 2 W | 1.516 | 1.514 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | residual_dipole, cm_offset, solar_flux, accommodation, initial_error_deg, ltan_h, alt_km |
| 30 | power_margin_last_orbit | >= 0 W | 1.485 | 5.628 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | residual_dipole, cm_offset, kp, accommodation, inertia_products |
| 31 | body_rate_max | <= 2 deg/s | 1.01 | 0.5775 | 200 | seeded climbs | Morris's mean effects (sa_adverse_side) | residual_dipole, cm_offset, kp, accommodation, arg_lat_deg, inertia_products, ltan_h |

