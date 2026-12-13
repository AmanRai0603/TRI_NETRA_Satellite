# Requirements traceability

> **Answer first.** 20 stated requirements across 2 cases; 6 met, 12 not met, 0 not yet flown, 2 with nothing checking them. Of 649 shipped metrics, 359 judge and 290 report with a stated reason.

> **Kind:** generated (`python3 tools/trace.py`) · **Source:** the cases, the scenarios, the latest stored runs, the design loop's selection

A requirement marked † is UNCONFIRMED in its case (a plan value a person has not confirmed). A status followed by *(open: …)* is a verdict the owner keeps open by name at a release (`docs/OPEN_FINDINGS.toml`); the verdict is as computed.

## ais_3u

| requirement | value | checked by | latest | status |
|---|---|---|---|---|
| Absolute pointing error (APE) (`req.ape`) | 10 Degree | flight `env_activity_high_ais` / ape_los_last_orbit<br>flight `env_activity_low_ais` / ape_los_last_orbit<br>flight `env_activity_moderate_ais` / ape_los_last_orbit<br>flight `env_beta_max_ais` / ape_los_last_orbit<br>flight `env_beta_min_ais` / ape_los_last_orbit<br>flight `env_season_ais_dec` / ape_los_last_orbit<br>flight `env_season_ais_jun` / ape_los_last_orbit<br>flight `env_season_ais_mar` / ape_los_last_orbit<br>flight `env_season_ais_sep` / ape_los_last_orbit<br>flight `fault_gyro_ais` / ape_los_last_orbit<br>flight `leop_ais` / ape_los_last_orbit<br>flight `mission_ais` / ape_los_last_orbit<br>flight `nadir_hold_ais` / ape_los_last_orbit<br>flight `nadir_hold_ais_css` / ape_los_last_orbit<br>flight `safe_mode_ais` / ape_los_last_orbit<br>flight `tipoff_ais_intermediate_02` / ape_los_last_orbit<br>flight `tipoff_ais_intermediate_10` / ape_los_last_orbit<br>flight `tipoff_ais_intermediate_20` / ape_los_last_orbit<br>flight `tipoff_ais_intermediate_30` / ape_los_last_orbit<br>flight `tipoff_ais_major_02` / ape_los_last_orbit<br>flight `tipoff_ais_major_10` / ape_los_last_orbit<br>flight `tipoff_ais_major_20` / ape_los_last_orbit<br>flight `tipoff_ais_major_30` / ape_los_last_orbit<br>flight `tipoff_ais_minor_02` / ape_los_last_orbit<br>flight `tipoff_ais_minor_10` / ape_los_last_orbit<br>flight `tipoff_ais_minor_20` / ape_los_last_orbit<br>flight `tipoff_ais_minor_30` / ape_los_last_orbit<br>design loop: nadir_pointing / ape_los_p9973<br>campaign `mc_nadir_ais` / ape_los_last_orbit (temporal, level 0.9973) | 12.51 ❌<br>4.755 ✅<br>9.977 ✅<br>10.08 ❌<br>15.24 ❌<br>8.835 ✅<br>10.22 ❌<br>13.01 ❌<br>12.96 ❌<br>13.15 ❌<br>8.181 ✅<br>10.88 ❌<br>10.8 ❌<br>10.15 ❌<br>13.87 ❌<br>11.48 ❌<br>11.68 ❌<br>14.3 ❌<br>9.095 ✅<br>9.557 ✅<br>10.85 ❌<br>10.1 ❌<br>10.61 ❌<br>12.13 ❌<br>12.62 ❌<br>10.83 ❌<br>12.54 ❌<br>0.1509 ✅<br>6 of 1109 runs ❌ | not met (mc_nadir_ais / ape_los_last_orbit: 6 of 1109 runs, fail (R <= 0.0107 at 95 %); 20 of 27) |
| Absolute knowledge error (AKE) (`req.ake`) | 5 Degree | flight `env_activity_high_ais` / ake_los_last_orbit<br>flight `env_activity_low_ais` / ake_los_last_orbit<br>flight `env_activity_moderate_ais` / ake_los_last_orbit<br>flight `env_beta_max_ais` / ake_los_last_orbit<br>flight `env_beta_min_ais` / ake_los_last_orbit<br>flight `env_season_ais_dec` / ake_los_last_orbit<br>flight `env_season_ais_jun` / ake_los_last_orbit<br>flight `env_season_ais_mar` / ake_los_last_orbit<br>flight `env_season_ais_sep` / ake_los_last_orbit<br>flight `fault_clock_step_back` / ake_los_last_orbit<br>flight `fault_clock_step_fwd` / ake_los_last_orbit<br>flight `fault_fsw_reset_day30` / ake_los_last_orbit<br>flight `fault_gyro_ais` / ake_los_last_orbit<br>flight `leop_ais` / ake_los_last_orbit<br>flight `mission_ais` / ake_los_last_orbit<br>flight `nadir_hold_ais` / ake_los_last_orbit<br>flight `nadir_hold_ais_css` / ake_los_last_orbit<br>flight `tipoff_ais_intermediate_02` / ake_los_last_orbit<br>flight `tipoff_ais_intermediate_10` / ake_los_last_orbit<br>flight `tipoff_ais_intermediate_20` / ake_los_last_orbit<br>flight `tipoff_ais_intermediate_30` / ake_los_last_orbit<br>flight `tipoff_ais_major_02` / ake_los_last_orbit<br>flight `tipoff_ais_major_10` / ake_los_last_orbit<br>flight `tipoff_ais_major_20` / ake_los_last_orbit<br>flight `tipoff_ais_major_30` / ake_los_last_orbit<br>flight `tipoff_ais_minor_02` / ake_los_last_orbit<br>flight `tipoff_ais_minor_10` / ake_los_last_orbit<br>flight `tipoff_ais_minor_20` / ake_los_last_orbit<br>flight `tipoff_ais_minor_30` / ake_los_last_orbit<br>design loop: nadir_pointing / ake_los_p9973<br>campaign `mc_nadir_ais` / ake_los_last_orbit (temporal, level 0.9973) | 0.9627 ✅<br>1.821 ✅<br>1.528 ✅<br>0.8263 ✅<br>1.024 ✅<br>0.9635 ✅<br>0.93 ✅<br>0.6855 ✅<br>1.353 ✅<br>1.231 ✅<br>1.231 ✅<br>1.186 ✅<br>1.136 ✅<br>0.8588 ✅<br>0.902 ✅<br>1.134 ✅<br>1.605 ✅<br>0.9775 ✅<br>0.9671 ✅<br>1.201 ✅<br>1.087 ✅<br>1.174 ✅<br>1.283 ✅<br>1.227 ✅<br>1.265 ✅<br>0.8541 ✅<br>0.928 ✅<br>0.9189 ✅<br>0.9299 ✅<br>0.1473 ✅<br>1109 of 1109 runs ✅ | met |
| Reference slew time (`req.slew`) | 60 Second | — | — | owed: nothing checks it (open: F2, the owner's word 13 Dec 2026) |
| Maximum body rate (`req.wmax`) | 2 DegreePerSecond | flight `mission_ais` / body_rate_max<br>flight `nadir_hold_ais` / body_rate_max<br>flight `sun_spin_ais` / body_rate_max<br>campaign `mc_nadir_ais` / body_rate_max (each_run, level 0) | 0.2549 ✅<br>0.2123 ✅<br>6.177 ❌<br>1109 of 1109 runs ✅ | not met (1 of 2) (open: F4, the owner's word 13 Dec 2026) |
| Detumble time (`req.detumble`) | 284 Minute | flight `detumble_ais` / detumble_time<br>flight `detumble_ais_bangbang` / detumble_time<br>flight `detumble_ais_mag` / detumble_time<br>flight `fault_coil_ais` / detumble_time<br>flight `leop_ais` / detumble_time<br>flight `mission_ais` / detumble_time<br>flight `tipoff_ais_intermediate_02` / detumble_time<br>flight `tipoff_ais_intermediate_10` / detumble_time<br>flight `tipoff_ais_intermediate_20` / detumble_time<br>flight `tipoff_ais_intermediate_30` / detumble_time<br>flight `tipoff_ais_major_02` / detumble_time<br>flight `tipoff_ais_major_10` / detumble_time<br>flight `tipoff_ais_major_20` / detumble_time<br>flight `tipoff_ais_major_30` / detumble_time<br>flight `tipoff_ais_minor_02` / detumble_time<br>flight `tipoff_ais_minor_10` / detumble_time<br>flight `tipoff_ais_minor_20` / detumble_time<br>flight `tipoff_ais_minor_30` / detumble_time<br>design loop: detumble / detumble_time<br>campaign `mc_detumble_ais` / detumble_time (each_run, level 0) | 38.16 ✅<br>36.92 ✅<br>41.84 ✅<br>79.62 ✅<br>38.16 ✅<br>38.16 ✅<br>28.87 ✅<br>71.39 ✅<br>78.24 ✅<br>90.06 ✅<br>20.76 ✅<br>80.06 ✅<br>72.57 ✅<br>96.19 ✅<br>2.523 ✅<br>9.39 ✅<br>8.107 ✅<br>22.71 ✅<br>50.67 ✅<br>24 of 24 runs ✅ | met |
| Momentum dump interval (`req.dump`) | 6 Hour | — | — | owed: nothing checks it (open: F3, the owner's word 13 Dec 2026) |
| ADCS mass (`req.mass`) | 1.6 Kilogram | design: selected `mtq_fmr` budget | 10.7 ❌ | not met (1 of 1) |
| ADCS orbit-average power (`req.pavg`) | 2 Watt | flight `detumble_ais` / power_mean<br>flight `detumble_ais_bangbang` / power_mean<br>flight `detumble_ais_mag` / power_mean<br>flight `env_activity_high_ais` / power_mean<br>flight `env_activity_low_ais` / power_mean<br>flight `env_activity_moderate_ais` / power_mean<br>flight `env_beta_max_ais` / power_mean<br>flight `env_beta_min_ais` / power_mean<br>flight `env_season_ais_dec` / power_mean<br>flight `env_season_ais_jun` / power_mean<br>flight `env_season_ais_mar` / power_mean<br>flight `env_season_ais_sep` / power_mean<br>flight `fault_coil_ais` / power_mean<br>flight `fault_gyro_ais` / power_mean<br>flight `nadir_hold_ais` / power_mean<br>flight `nadir_hold_ais_css` / power_mean<br>flight `sun_mtq_ais` / power_mean<br>flight `sun_spin_ais` / power_mean<br>design loop: nadir_pointing / power_mean<br>design loop: sun_acquisition / power_mean<br>design loop: sun_referencing / power_mean<br>campaign `mc_detumble_ais` / power_mean (each_run, level 0)<br>campaign `mc_nadir_ais` / power_mean (each_run, level 0) | 1.522 ✅<br>1.962 ✅<br>1.575 ✅<br>1.511 ✅<br>1.51 ✅<br>1.511 ✅<br>1.511 ✅<br>1.511 ✅<br>1.511 ✅<br>1.511 ✅<br>1.511 ✅<br>1.511 ✅<br>1.519 ✅<br>1.511 ✅<br>1.511 ✅<br>1.231 ✅<br>1.511 ✅<br>1.955 ✅<br>1.847 ✅<br>1.803 ✅<br>1.864 ✅<br>24 of 24 runs ✅<br>1109 of 1109 runs ✅ | met |
| ADCS volume (`req.vol`) | 1 Litre | design: selected `mtq_fmr` budget | 0.548 ✅ | met |

Not stated by the case (nothing to check): `req.rpe`, `req.pde`, `req.rks`, `req.rke`, `req.settle`, `req.spo`, `req.track`, `req.sunacq`, `req.faults`, `req.recover`, `req.hsat`, `req.ppk`, `req.prop`, `req.temp_op`, `req.cleanliness`, `req.leop_energy`, `req.avail`, `req.data`.

## ais_img_3u

| requirement | value | checked by | latest | status |
|---|---|---|---|---|
| Absolute pointing error (APE) (`req.ape`) | 0.01 Degree | flight `agile_slew_cmg` / ape_los_on_target_p9973<br>flight `agile_slew_fmr_rcs` / ape_los_on_target_p9973<br>flight `agile_slew_img` / ape_los_on_target_p9973<br>flight `agile_slew_rw_rcs` / ape_los_on_target_p9973<br>flight `agile_slew_vscmg` / ape_los_on_target_p9973<br>flight `env_activity_high_img` / ape_los_p9973<br>flight `env_activity_low_img` / ape_los_p9973<br>flight `env_activity_moderate_img` / ape_los_p9973<br>flight `env_beta_max_img` / ape_los_p9973<br>flight `env_beta_min_img` / ape_los_p9973<br>flight `env_season_img_dec` / ape_los_p9973<br>flight `env_season_img_jun` / ape_los_p9973<br>flight `env_season_img_mar` / ape_los_p9973<br>flight `env_season_img_sep` / ape_los_p9973<br>flight `fault_clock_jitter_1us` / ape_los_p9973<br>flight `fault_clock_jitter_5ms` / ape_los_p9973<br>flight `fault_gimbal_cmg` / ape_los_p9973<br>flight `fault_gps_img` / ape_los_p9973<br>flight `fault_st_img` / ape_los_p9973<br>flight `fault_valve_rcs` / ape_los_p9973<br>flight `fault_wheel_img` / ape_los_p9973<br>flight `fine_hold_cmg` / ape_los_p9973<br>flight `fine_hold_fmr` / ape_los_p9973<br>flight `fine_hold_fmr_rcs` / ape_los_p9973<br>flight `fine_hold_img` / ape_los_p9973<br>flight `fine_hold_img` / ape_los_eclipse_60s_p9973<br>flight `fine_hold_img_lqr` / ape_los_p9973<br>flight `fine_hold_img_smc` / ape_los_p9973<br>flight `fine_hold_rw_rcs` / ape_los_p9973<br>flight `fine_hold_vscmg` / ape_los_p9973<br>flight `leop_img` / ape_los_last_half_orbit_p9973<br>flight `mission_cmg` / ape_los_last_half_orbit_p9973<br>flight `mission_fmr` / ape_los_last_half_orbit_p9973<br>flight `mission_fmr_rcs` / ape_los_last_half_orbit_p9973<br>flight `mission_img` / ape_los_last_half_orbit_p9973<br>flight `mission_rw_rcs` / ape_los_last_half_orbit_p9973<br>flight `mission_vscmg` / ape_los_last_half_orbit_p9973<br>flight `slew_cmg` / ape_los_on_target_p9973<br>flight `slew_fmr` / ape_los_on_target_p9973<br>flight `slew_fmr_rcs` / ape_los_on_target_p9973<br>flight `slew_img` / ape_los_on_target_p9973<br>flight `slew_img_lqr` / ape_los_on_target_p9973<br>flight `slew_img_smc` / ape_los_on_target_p9973<br>flight `slew_rw_rcs` / ape_los_on_target_p9973<br>flight `slew_vscmg` / ape_los_on_target_p9973<br>flight `target_img` / ape_los_p9973<br>flight `tipoff_img_intermediate_02` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_intermediate_10` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_intermediate_20` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_intermediate_30` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_major_02` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_major_10` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_major_20` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_major_30` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_minor_02` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_minor_10` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_minor_20` / ape_los_last_half_orbit_p9973<br>flight `tipoff_img_minor_30` / ape_los_last_half_orbit_p9973<br>design loop: nadir_pointing / ape_los_p9973<br>campaign `mc_agile_rw_rcs` / ape_los_on_target_p9973 (temporal, level 0.9973)<br>campaign `mc_fine_img` / ape_los_p9973 (temporal, level 0.9973)<br>campaign `mc_fine_img` / ape_los_eclipse_60s_p9973 (temporal, level 0.9973)<br>campaign `mc_slew_cmg` / ape_los_on_target_p9973 (temporal, level 0.9973)<br>campaign `mc_slew_img` / ape_los_on_target_p9973 (temporal, level 0.9973) | 0.004248 ✅<br>0.006347 ✅<br>0.00639 ✅<br>0.006168 ✅<br>0.01368 ❌<br>0.005194 ✅<br>0.005187 ✅<br>0.005202 ✅<br>0.005267 ✅<br>0.005158 ✅<br>0.005187 ✅<br>0.005284 ✅<br>0.005288 ✅<br>0.005227 ✅<br>0.004603 ✅<br>0.004595 ✅<br>0.00478 ✅<br>0.009314 ✅<br>0.005407 ✅<br>1.221 ❌<br>0.4763 ❌<br>0.003989 ✅<br>0.004892 ✅<br>0.004892 ✅<br>0.005196 ✅<br>0.004539 ✅<br>0.004074 ✅<br>0.01084 ❌<br>0.005201 ✅<br>0.00634 ✅<br>0.04748 ❌<br>0.004147 ✅<br>0.004835 ✅<br>0.004835 ✅<br>0.00537 ✅<br>0.005329 ✅<br>0.006756 ✅<br>0.003635 ✅<br>0.006018 ✅<br>0.006018 ✅<br>0.006371 ✅<br>0.004667 ✅<br>0.009949 ✅<br>0.006384 ✅<br>0.007263 ✅<br>0.01716 ❌<br>0.005397 ✅<br>0.005389 ✅<br>0.005364 ✅<br>0.005375 ✅<br>0.005372 ✅<br>0.005367 ✅<br>0.005373 ✅<br>0.005379 ✅<br>0.005376 ✅<br>0.00539 ✅<br>0.005369 ✅<br>0.005378 ✅<br>0.003851 ✅<br>1092 of 1109 runs ❌<br>1018 of 1109 runs ❌<br>1076 of 1109 runs ❌<br>1019 of 1109 runs ❌<br>1032 of 1109 runs ❌ | not met (mc_agile_rw_rcs / ape_los_on_target_p9973: 1092 of 1109 runs, fail (R <= 0.9902 at 95 %); mc_fine_img / ape_los_p9973: 1018 of 1109 runs, fail (R <= 0.9311 at 95 %); mc_fine_img / ape_los_eclipse_60s_p9973: 1076 of 1109 runs, fail (R <= 0.9781 at 95 %); mc_slew_cmg / ape_los_on_target_p9973: 1019 of 1109 runs, fail (R <= 0.9319 at 95 %); mc_slew_img / ape_los_on_target_p9973: 1032 of 1109 runs, fail (R <= 0.9427 at 95 %); 6 of 54) |
| Absolute knowledge error (AKE) (`req.ake`) | 0.005 Degree | flight `env_activity_high_img` / ake_los_p9973<br>flight `env_activity_low_img` / ake_los_p9973<br>flight `env_activity_moderate_img` / ake_los_p9973<br>flight `env_beta_max_img` / ake_los_p9973<br>flight `env_beta_min_img` / ake_los_p9973<br>flight `env_season_img_dec` / ake_los_p9973<br>flight `env_season_img_jun` / ake_los_p9973<br>flight `env_season_img_mar` / ake_los_p9973<br>flight `env_season_img_sep` / ake_los_p9973<br>flight `fault_clock_jitter_1us` / ake_los_p9973<br>flight `fault_clock_jitter_5ms` / ake_los_p9973<br>flight `fault_gimbal_cmg` / ake_los_p9973<br>flight `fault_gps_img` / ake_los_p9973<br>flight `fault_st_img` / ake_los_p9973<br>flight `fault_valve_rcs` / ake_los_p9973<br>flight `fault_wheel_img` / ake_los_p9973<br>flight `fine_hold_cmg` / ake_los_p9973<br>flight `fine_hold_fmr` / ake_los_p9973<br>flight `fine_hold_fmr_rcs` / ake_los_p9973<br>flight `fine_hold_img` / ake_los_p9973<br>flight `fine_hold_img_lqr` / ake_los_p9973<br>flight `fine_hold_img_smc` / ake_los_p9973<br>flight `fine_hold_rw_rcs` / ake_los_p9973<br>flight `fine_hold_vscmg` / ake_los_p9973<br>flight `target_img` / ake_los_p9973<br>design loop: nadir_pointing / ake_los_p9973<br>campaign `mc_fine_img` / ake_los_p9973 (temporal, level 0.9973) | 0.002494 ✅<br>0.002495 ✅<br>0.002494 ✅<br>0.002501 ✅<br>0.002436 ✅<br>0.002448 ✅<br>0.002583 ✅<br>0.002629 ✅<br>0.002629 ✅<br>0.002222 ✅<br>0.002221 ✅<br>0.002784 ✅<br>0.002782 ✅<br>0.003041 ✅<br>0.002793 ✅<br>0.00274 ✅<br>0.002492 ✅<br>0.002497 ✅<br>0.002497 ✅<br>0.002497 ✅<br>0.002501 ✅<br>0.002508 ✅<br>0.002493 ✅<br>0.002502 ✅<br>0.01695 ❌<br>0.00147 ✅<br>1009 of 1109 runs ❌ | not met (mc_fine_img / ake_los_p9973: 1009 of 1109 runs, fail (R <= 0.9236 at 95 %)) |
| Rate stability (`req.rks`) | 0.005 DegreePerSecond | flight `env_activity_high_img` / rate_stability_p9973<br>flight `env_activity_low_img` / rate_stability_p9973<br>flight `env_activity_moderate_img` / rate_stability_p9973<br>flight `env_beta_max_img` / rate_stability_p9973<br>flight `env_beta_min_img` / rate_stability_p9973<br>flight `env_season_img_dec` / rate_stability_p9973<br>flight `env_season_img_jun` / rate_stability_p9973<br>flight `env_season_img_mar` / rate_stability_p9973<br>flight `env_season_img_sep` / rate_stability_p9973<br>flight `fault_gimbal_cmg` / rate_stability_p9973<br>flight `fault_st_img` / rate_stability_p9973<br>flight `fault_wheel_img` / rate_stability_p9973<br>flight `fine_hold_cmg` / rate_stability_p9973<br>flight `fine_hold_fmr` / rate_stability_p9973<br>flight `fine_hold_fmr_rcs` / rate_stability_p9973<br>flight `fine_hold_img` / rate_stability_p9973<br>flight `fine_hold_img_lqr` / rate_stability_p9973<br>flight `fine_hold_img_smc` / rate_stability_p9973<br>flight `fine_hold_rw_rcs` / rate_stability_p9973<br>flight `fine_hold_vscmg` / rate_stability_p9973<br>design loop: nadir_pointing / rate_stability_p9973<br>campaign `mc_fine_img` / rate_stability_p9973 (temporal, level 0.9973) | 0.003653 ✅<br>0.003661 ✅<br>0.003662 ✅<br>0.003654 ✅<br>0.003652 ✅<br>0.003657 ✅<br>0.003642 ✅<br>0.003663 ✅<br>0.003663 ✅<br>0.003314 ✅<br>0.003558 ✅<br>0.04236 ❌<br>0.002688 ✅<br>0.00496 ✅<br>0.00496 ✅<br>0.003658 ✅<br>0.006687 ❌<br>0.003465 ✅<br>0.003644 ✅<br>0.004635 ✅<br>0.004139 ✅<br>1109 of 1109 runs ✅ | not met (2 of 20) |
| Reference slew time (`req.slew`) | 60 Second | profile `slew_cmg`: 30° in 60 s<br>profile `slew_fmr`: 30° in 60 s<br>profile `slew_fmr_rcs`: 30° in 60 s<br>profile `slew_img`: 30° in 60 s<br>profile `slew_img_lqr`: 30° in 60 s<br>profile `slew_img_smc`: 30° in 60 s<br>profile `slew_rw_rcs`: 30° in 60 s<br>profile `slew_vscmg`: 30° in 60 s | ✅<br>✅<br>✅<br>✅<br>✅<br>✅<br>✅<br>✅ | met |
| Settling time after a slew (`req.settle`) | 20 Second | flight `slew_cmg` / settle_time_after_slew<br>flight `slew_fmr` / settle_time_after_slew<br>flight `slew_fmr_rcs` / settle_time_after_slew<br>flight `slew_img` / settle_time_after_slew<br>flight `slew_img_lqr` / settle_time_after_slew<br>flight `slew_img_smc` / settle_time_after_slew<br>flight `slew_rw_rcs` / settle_time_after_slew<br>flight `slew_vscmg` / settle_time_after_slew<br>campaign `mc_slew_cmg` / settle_time_after_slew (each_run, level 0)<br>campaign `mc_slew_img` / settle_time_after_slew (each_run, level 0) | 5.3 ✅<br>3.9 ✅<br>3.9 ✅<br>8.8 ✅<br>0 ✅<br>0.3 ✅<br>8.8 ✅<br>8.8 ✅<br>1045 of 1109 runs ❌<br>1063 of 1109 runs ❌ | not met (mc_slew_cmg / settle_time_after_slew: 1045 of 1109 runs, fail; mc_slew_img / settle_time_after_slew: 1063 of 1109 runs, fail) |
| Maximum body rate (`req.wmax`) | 2 DegreePerSecond | flight `mission_img` / body_rate_max<br>flight `slew_cmg` / body_rate_max<br>flight `slew_fmr` / body_rate_max<br>flight `slew_fmr_rcs` / body_rate_max<br>flight `slew_img` / body_rate_max<br>flight `slew_img_lqr` / body_rate_max<br>flight `slew_img_smc` / body_rate_max<br>flight `slew_rw_rcs` / body_rate_max<br>flight `slew_vscmg` / body_rate_max<br>flight `sun_acq_rotor_img` / body_rate_max<br>campaign `mc_slew_cmg` / body_rate_max (each_run, level 0)<br>campaign `mc_slew_img` / body_rate_max (each_run, level 0) | 0.9731 ✅<br>1.125 ✅<br>1.115 ✅<br>1.115 ✅<br>1.123 ✅<br>1.165 ✅<br>1.035 ✅<br>1.123 ✅<br>1.123 ✅<br>1.066 ✅<br>1106 of 1109 runs ❌<br>1107 of 1109 runs ❌ | not met (mc_slew_cmg / body_rate_max: 1106 of 1109 runs, fail; mc_slew_img / body_rate_max: 1107 of 1109 runs, fail) (open: F5, the owner's word 13 Dec 2026) |
| Detumble time (`req.detumble`) | 284 Minute | flight `detumble_img` / detumble_time<br>flight `detumble_rcs` / detumble_time<br>flight `leop_img` / detumble_time<br>flight `mission_cmg` / detumble_time<br>flight `mission_fmr` / detumble_time<br>flight `mission_fmr_rcs` / detumble_time<br>flight `mission_img` / detumble_time<br>flight `mission_rw_rcs` / detumble_time<br>flight `mission_vscmg` / detumble_time<br>flight `tipoff_img_intermediate_02` / detumble_time<br>flight `tipoff_img_intermediate_10` / detumble_time<br>flight `tipoff_img_intermediate_20` / detumble_time<br>flight `tipoff_img_intermediate_30` / detumble_time<br>flight `tipoff_img_major_02` / detumble_time<br>flight `tipoff_img_major_10` / detumble_time<br>flight `tipoff_img_major_20` / detumble_time<br>flight `tipoff_img_major_30` / detumble_time<br>flight `tipoff_img_minor_02` / detumble_time<br>flight `tipoff_img_minor_10` / detumble_time<br>flight `tipoff_img_minor_20` / detumble_time<br>flight `tipoff_img_minor_30` / detumble_time<br>design loop: detumble / detumble_time | 47.51 ✅<br>— ❌<br>49.79 ✅<br>57.08 ✅<br>61.38 ✅<br>61.38 ✅<br>49.79 ✅<br>49.89 ✅<br>57.11 ✅<br>20.54 ✅<br>50.73 ✅<br>71.88 ✅<br>82.83 ✅<br>20.98 ✅<br>50.26 ✅<br>70.12 ✅<br>77.29 ✅<br>9.292 ✅<br>16.73 ✅<br>21.04 ✅<br>29.32 ✅<br>1.092 ✅ | not met (1 of 22) |
| Momentum dump interval (`req.dump`) | 6 Hour | flight `dump_hold_fmr_rcs` / momentum_hold_time<br>flight `dump_hold_img` / momentum_hold_time | 7 ✅<br>7 ✅ | met |
| ADCS mass (`req.mass`) | 1.85 Kilogram | design: selected `mtq_fmr_rcs` budget | 15.12 ❌ | not met (1 of 1) |
| ADCS orbit-average power (`req.pavg`) | 6 Watt | flight `env_activity_high_img` / power_mean<br>flight `env_activity_low_img` / power_mean<br>flight `env_activity_moderate_img` / power_mean<br>flight `env_beta_max_img` / power_mean<br>flight `env_beta_min_img` / power_mean<br>flight `env_season_img_dec` / power_mean<br>flight `env_season_img_jun` / power_mean<br>flight `env_season_img_mar` / power_mean<br>flight `env_season_img_sep` / power_mean<br>flight `fault_gimbal_cmg` / power_mean<br>flight `fault_gps_img` / power_mean<br>flight `fault_st_img` / power_mean<br>flight `fault_valve_rcs` / power_mean<br>flight `fault_wheel_img` / power_mean<br>flight `fine_hold_cmg` / power_mean<br>flight `fine_hold_fmr` / power_mean<br>flight `fine_hold_fmr_rcs` / power_mean<br>flight `fine_hold_img` / power_mean<br>flight `fine_hold_img_lqr` / power_mean<br>flight `fine_hold_img_smc` / power_mean<br>flight `fine_hold_rw_rcs` / power_mean<br>flight `fine_hold_vscmg` / power_mean<br>flight `sun_fine_img` / power_mean<br>flight `target_img` / power_mean<br>design loop: nadir_pointing / power_mean<br>design loop: sun_acquisition / power_mean<br>design loop: sun_referencing / power_mean<br>campaign `mc_fine_img` / power_mean (each_run, level 0) | 5.065 ✅<br>5.065 ✅<br>5.065 ✅<br>5.064 ✅<br>5.068 ✅<br>5.062 ✅<br>5.072 ✅<br>5.062 ✅<br>5.067 ✅<br>5.11 ✅<br>5.059 ✅<br>5.059 ✅<br>5.013 ✅<br>4.641 ✅<br>5.11 ✅<br>3.581 ✅<br>3.581 ✅<br>5.065 ✅<br>5.066 ✅<br>5.065 ✅<br>5.037 ✅<br>5.515 ✅<br>5.026 ✅<br>5.065 ✅<br>6.4 ❌<br>4.369 ✅<br>7.453 ❌<br>1109 of 1109 runs ✅ | not met (2 of 26) |
| ADCS volume (`req.vol`) | 1 Litre | design: selected `mtq_fmr_rcs` budget | 1.394 ❌ | not met (1 of 1) |

Not stated by the case (nothing to check): `req.rpe`, `req.pde`, `req.rke`, `req.spo`, `req.track`, `req.sunacq`, `req.faults`, `req.recover`, `req.hsat`, `req.ppk`, `req.prop`, `req.temp_op`, `req.cleanliness`, `req.leop_energy`, `req.avail`, `req.data`.

## Metrics that report without judging

| scenario | metric | why |
|---|---|---|
| `agile_slew_cmg` | settle_time_after_slew | a 90 deg agile slew: the case states settling (req.settle) for the 30 deg reference slew, judged in slew_* |
| `agile_slew_cmg` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `agile_slew_fmr_rcs` | settle_time_after_slew | a 90 deg agile slew: the case states settling (req.settle) for the 30 deg reference slew, judged in slew_* |
| `agile_slew_fmr_rcs` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `agile_slew_img` | settle_time_after_slew | a 90 deg agile slew: the case states settling (req.settle) for the 30 deg reference slew, judged in slew_* |
| `agile_slew_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `agile_slew_rw_rcs` | settle_time_after_slew | a 90 deg agile slew: the case states settling (req.settle) for the 30 deg reference slew, judged in slew_* |
| `agile_slew_rw_rcs` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `agile_slew_vscmg` | settle_time_after_slew | a 90 deg agile slew: the case states settling (req.settle) for the 30 deg reference slew, judged in slew_* |
| `agile_slew_vscmg` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `detumble_rcs` | propellant | the propellant a thruster detumble costs: the case states no propellant budget (req.prop) |
| `dump_hold_fmr_rcs` | wheel_momentum_peak | the largest stored momentum with no dump, beside the hold time: the case does not state the margin req.hsat |
| `dump_hold_img` | wheel_momentum_peak | the largest stored momentum with no dump, beside the hold time: the case does not state the margin req.hsat |
| `env_activity_high_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_activity_high_ais` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_activity_high_img` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_activity_high_img` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_activity_high_img` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_activity_high_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_activity_high_img` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_activity_high_img` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_activity_high_img` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_activity_high_img` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_activity_low_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_activity_low_ais` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_activity_low_img` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_activity_low_img` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_activity_low_img` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_activity_low_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_activity_low_img` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_activity_low_img` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_activity_low_img` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_activity_low_img` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_activity_moderate_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_activity_moderate_ais` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_activity_moderate_img` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_activity_moderate_img` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_activity_moderate_img` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_activity_moderate_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_activity_moderate_img` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_activity_moderate_img` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_activity_moderate_img` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_activity_moderate_img` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_beta_max_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_beta_max_ais` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_beta_max_img` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_beta_max_img` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_beta_max_img` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_beta_max_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_beta_max_img` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_beta_max_img` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_beta_max_img` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_beta_max_img` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_beta_min_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_beta_min_ais` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_beta_min_img` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_beta_min_img` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_beta_min_img` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_beta_min_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_beta_min_img` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_beta_min_img` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_beta_min_img` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_beta_min_img` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_season_ais_dec` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_season_ais_dec` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_season_ais_jun` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_season_ais_jun` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_season_ais_mar` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_season_ais_mar` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_season_ais_sep` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `env_season_ais_sep` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_season_img_dec` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_season_img_dec` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_season_img_dec` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_season_img_dec` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_season_img_dec` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_season_img_dec` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_season_img_dec` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_season_img_dec` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_season_img_jun` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_season_img_jun` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_season_img_jun` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_season_img_jun` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_season_img_jun` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_season_img_jun` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_season_img_jun` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_season_img_jun` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_season_img_mar` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_season_img_mar` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_season_img_mar` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_season_img_mar` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_season_img_mar` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_season_img_mar` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_season_img_mar` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_season_img_mar` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `env_season_img_sep` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `env_season_img_sep` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `env_season_img_sep` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `env_season_img_sep` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `env_season_img_sep` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `env_season_img_sep` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `env_season_img_sep` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `env_season_img_sep` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `fault_bus_coils_brownout` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_coils_brownout` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_coils_nack` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_coils_nack` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_coils_stuck` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_coils_stuck` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_gnss_brownout` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_gnss_brownout` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_gnss_crc` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_gnss_crc` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_gnss_nack` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_gnss_nack` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_gnss_stuck` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_gnss_stuck` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_gyro_brownout` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_gyro_brownout` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_gyro_delay` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_gyro_delay` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_gyro_nack` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_gyro_nack` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_gyro_stuck` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_gyro_stuck` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_mag_brownout` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_mag_brownout` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_mag_nack` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_mag_nack` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_mag_stuck` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_mag_stuck` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_mex_brownout` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_mex_brownout` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_mex_can_error` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_mex_can_error` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_mex_nack` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_mex_nack` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_mex_stuck` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_mex_stuck` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_st_brownout` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_st_brownout` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_st_crc` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_st_crc` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_st_nack` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_st_nack` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_st_stuck` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_st_stuck` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_sun_brownout` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_sun_brownout` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_sun_nack` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_sun_nack` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_bus_sun_stuck` | ake_los_max | the knowledge error across the line of sight over the run, beside the flag |
| `fault_bus_sun_stuck` | ape_los_max | the performance error across the line of sight after 60 s (the 2 deg start settled): what the fault does to the pointing (a bus delay shows here) |
| `fault_clock_step_back` | ape_los_last_orbit | the performance error beside the judged knowledge error: this product's line of sight does not meet req.ape on its case in a clean run either |
| `fault_clock_step_fwd` | ape_los_last_orbit | the performance error beside the judged knowledge error: this product's line of sight does not meet req.ape on its case in a clean run either |
| `fault_fsw_reset_day30` | ape_los_last_orbit | the performance error beside the judged knowledge error: this product's line of sight does not meet req.ape on its case in a clean run either |
| `fault_gimbal_cmg` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fault_gimbal_cmg` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fault_gimbal_cmg` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fault_gimbal_cmg` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fault_gyro_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `fault_gyro_silent` | ake_los_max | the knowledge error across the line of sight, beside the judged three-axis bound (a clean run holds 0.004 deg) |
| `fault_gyro_silent` | ape_los_max | the performance error across the line of sight (a clean run holds 0.008 deg) |
| `fault_st_img` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fault_st_img` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fault_st_img` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fault_st_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fault_wheel_img` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fault_wheel_img` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fault_wheel_img` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fault_wheel_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fine_hold_cmg` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fine_hold_cmg` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fine_hold_cmg` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fine_hold_cmg` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fine_hold_fmr` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fine_hold_fmr` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fine_hold_fmr` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fine_hold_fmr` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fine_hold_fmr_rcs` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fine_hold_fmr_rcs` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fine_hold_fmr_rcs` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fine_hold_fmr_rcs` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fine_hold_img` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fine_hold_img` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fine_hold_img` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fine_hold_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fine_hold_img` | rpe_los_10s_p9973 | ECSS relative pointing error over 10 s windows: the case does not state req.rpe |
| `fine_hold_img` | pde_los_10s_60s_max | ECSS pointing drift between 10 s windows 60 s apart: the case does not state req.pde |
| `fine_hold_img` | rke_los_10s_p9973 | ECSS relative knowledge error over 10 s windows: the case does not state req.rke |
| `fine_hold_img` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `fine_hold_img_lqr` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fine_hold_img_lqr` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fine_hold_img_lqr` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fine_hold_img_lqr` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fine_hold_img_smc` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fine_hold_img_smc` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fine_hold_img_smc` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fine_hold_img_smc` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fine_hold_rw_rcs` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fine_hold_rw_rcs` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fine_hold_rw_rcs` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fine_hold_rw_rcs` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `fine_hold_vscmg` | ape_los_max | the worst sample, beside the judged p99.73: req.ape is a 3-sigma requirement |
| `fine_hold_vscmg` | ape_3ax_p9973 | the three-axis error, beside the judged line of sight: req.ape is on the imager's line of sight |
| `fine_hold_vscmg` | time_to_0p01_deg | acquisition from the initial error: no requirement states it (req.settle is after a slew) |
| `fine_hold_vscmg` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `leop_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `leop_ais` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `leop_ais` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `leop_img` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `leop_img` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `mission_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `mission_ais` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `mission_img` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `nadir_hold_ais` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `nadir_hold_ais` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `nadir_hold_ais_css` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `safe_mode_ais` | safe_mode_entry | the minute safe mode began: the fault at 100 min plus the 60 s the flight software waits |
| `safe_mode_ais` | recovery_to_ape | from the magnetometer's return to 10 min held inside the APE: the case does not state req.recover |
| `slew_cmg` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `slew_fmr` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `slew_fmr_rcs` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `slew_img` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `slew_img_lqr` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `slew_img_smc` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `slew_rw_rcs` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `slew_vscmg` | wheel_momentum_peak | momentum used, for sizing: the case does not state the margin req.hsat |
| `sun_acq_rotor_img` | power_margin_orbit | the orbit that includes the acquisition: a deficit here is drawn from the battery |
| `sun_acq_rotor_img` | battery_dod_orbit | the deepest discharge of the acquisition orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_intermediate_02` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_intermediate_02` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_intermediate_02` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_intermediate_10` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_intermediate_10` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_intermediate_10` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_intermediate_20` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_intermediate_20` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_intermediate_20` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_intermediate_30` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_intermediate_30` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_intermediate_30` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_major_02` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_major_02` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_major_02` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_major_10` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_major_10` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_major_10` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_major_20` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_major_20` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_major_20` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_major_30` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_major_30` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_major_30` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_minor_02` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_minor_02` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_minor_02` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_minor_10` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_minor_10` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_minor_10` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_minor_20` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_minor_20` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_minor_20` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_ais_minor_30` | ape_3axis_last_orbit | yaw about the antenna axis is not required: the line of sight is judged (ape_los_last_orbit) |
| `tipoff_ais_minor_30` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_ais_minor_30` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_intermediate_02` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_intermediate_02` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_intermediate_10` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_intermediate_10` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_intermediate_20` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_intermediate_20` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_intermediate_30` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_intermediate_30` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_major_02` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_major_02` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_major_10` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_major_10` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_major_20` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_major_20` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_major_30` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_major_30` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_minor_02` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_minor_02` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_minor_10` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_minor_10` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_minor_20` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_minor_20` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
| `tipoff_img_minor_30` | battery_dod_last_orbit | the deepest battery discharge over the orbit: the case does not state a depth-of-discharge limit |
| `tipoff_img_minor_30` | nadir_entry | the second the chain enters its nadir hold: no requirement states it (req.detumble is the detumble time) |
