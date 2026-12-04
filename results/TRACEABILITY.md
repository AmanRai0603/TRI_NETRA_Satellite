# Requirements traceability

> **Answer first.** 20 stated requirements across 2 cases; 6 met, 8 not met, 0 not yet flown, 5 with nothing checking them. Of 475 shipped metrics, 252 judge and 223 report with a stated reason.

> **Kind:** generated (`python3 tools/trace.py`) · **Source:** the cases, the scenarios, the latest stored runs, the design loop's selection

A requirement marked † is UNCONFIRMED in its case (a plan value a person has not confirmed).

## ais_3u

| requirement | value | checked by | latest | status |
|---|---|---|---|---|
| Absolute pointing error (APE) (`req.ape`) | 10 Degree | flight `env_activity_high_ais` / ape_los_last_orbit<br>flight `env_activity_low_ais` / ape_los_last_orbit<br>flight `env_activity_moderate_ais` / ape_los_last_orbit<br>flight `env_beta_max_ais` / ape_los_last_orbit<br>flight `env_beta_min_ais` / ape_los_last_orbit<br>flight `env_season_ais_dec` / ape_los_last_orbit<br>flight `env_season_ais_jun` / ape_los_last_orbit<br>flight `env_season_ais_mar` / ape_los_last_orbit<br>flight `env_season_ais_sep` / ape_los_last_orbit<br>flight `fault_gyro_ais` / ape_los_last_orbit<br>flight `mission_ais` / ape_los_last_orbit<br>flight `nadir_hold_ais` / ape_los_last_orbit<br>flight `nadir_hold_ais_css` / ape_los_last_orbit<br>flight `safe_mode_ais` / ape_los_last_orbit<br>design loop: nadir_pointing / ape_los_p9973 | 12.51 ❌<br>4.756 ✅<br>9.977 ✅<br>10.08 ❌<br>15.24 ❌<br>8.834 ✅<br>10.23 ❌<br>13.03 ❌<br>12.98 ❌<br>13 ❌<br>10.89 ❌<br>10.78 ❌<br>10.15 ❌<br>13.89 ❌<br>6.491 ✅ | not met (11 of 15) |
| Absolute knowledge error (AKE) (`req.ake`) | 5 Degree | flight `env_activity_high_ais` / ake_los_last_orbit<br>flight `env_activity_low_ais` / ake_los_last_orbit<br>flight `env_activity_moderate_ais` / ake_los_last_orbit<br>flight `env_beta_max_ais` / ake_los_last_orbit<br>flight `env_beta_min_ais` / ake_los_last_orbit<br>flight `env_season_ais_dec` / ake_los_last_orbit<br>flight `env_season_ais_jun` / ake_los_last_orbit<br>flight `env_season_ais_mar` / ake_los_last_orbit<br>flight `env_season_ais_sep` / ake_los_last_orbit<br>flight `fault_clock_step_back` / ake_los_last_orbit<br>flight `fault_clock_step_fwd` / ake_los_last_orbit<br>flight `fault_fsw_reset_day30` / ake_los_last_orbit<br>flight `fault_gyro_ais` / ake_los_last_orbit<br>flight `mission_ais` / ake_los_last_orbit<br>flight `nadir_hold_ais` / ake_los_last_orbit<br>flight `nadir_hold_ais_css` / ake_los_last_orbit<br>design loop: nadir_pointing / ake_los_p9973 | 0.9637 ✅<br>1.821 ✅<br>1.528 ✅<br>0.8262 ✅<br>1.024 ✅<br>0.964 ✅<br>0.9293 ✅<br>0.6857 ✅<br>1.352 ✅<br>1.246 ✅<br>1.246 ✅<br>1.188 ✅<br>1.107 ✅<br>0.9039 ✅<br>1.136 ✅<br>1.605 ✅<br>0.3657 ✅ | met |
| Reference slew time (`req.slew`) | 60 Second | — | — | owed: nothing checks it |
| Maximum body rate (`req.wmax`) | 2 DegreePerSecond | — | — | owed: nothing checks it |
| Detumble time (`req.detumble`) | 284 Minute | flight `detumble_ais` / detumble_time<br>flight `detumble_ais_bangbang` / detumble_time<br>flight `detumble_ais_mag` / detumble_time<br>flight `fault_coil_ais` / detumble_time<br>flight `mission_ais` / detumble_time<br>design loop: detumble / detumble_time | 38.16 ✅<br>36.92 ✅<br>41.84 ✅<br>79.62 ✅<br>38.16 ✅<br>50.74 ✅ | met |
| Momentum dump interval (`req.dump`) | 6 Hour | — | — | owed: nothing checks it |
| ADCS mass (`req.mass`) | 1.6 Kilogram | design: selected `mtq_fmr` budget | 11.32 ❌ | not met (1 of 1) |
| ADCS orbit-average power (`req.pavg`) | 2 Watt | flight `detumble_ais` / power_mean<br>flight `detumble_ais_bangbang` / power_mean<br>flight `detumble_ais_mag` / power_mean<br>flight `env_activity_high_ais` / power_mean<br>flight `env_activity_low_ais` / power_mean<br>flight `env_activity_moderate_ais` / power_mean<br>flight `env_beta_max_ais` / power_mean<br>flight `env_beta_min_ais` / power_mean<br>flight `env_season_ais_dec` / power_mean<br>flight `env_season_ais_jun` / power_mean<br>flight `env_season_ais_mar` / power_mean<br>flight `env_season_ais_sep` / power_mean<br>flight `fault_coil_ais` / power_mean<br>flight `fault_gyro_ais` / power_mean<br>flight `nadir_hold_ais` / power_mean<br>flight `nadir_hold_ais_css` / power_mean<br>flight `sun_mtq_ais` / power_mean<br>flight `sun_spin_ais` / power_mean<br>design loop: nadir_pointing / power_mean<br>design loop: sun_acquisition / power_mean<br>design loop: sun_referencing / power_mean | 1.522 ❌<br>1.962 ❌<br>1.575 ❌<br>1.511 ❌<br>1.51 ❌<br>1.511 ❌<br>1.511 ❌<br>1.511 ❌<br>1.511 ❌<br>1.511 ❌<br>1.511 ❌<br>1.511 ❌<br>1.519 ❌<br>1.511 ❌<br>1.511 ❌<br>1.231 ❌<br>1.511 ❌<br>1.932 ❌<br>1.624 ✅<br>1.702 ✅<br>1.612 ✅ | not met (18 of 21) |
| ADCS volume (`req.vol`) | 1 Litre | design: selected `mtq_fmr` budget | 0.538 ✅ | met |

Not stated by the case (nothing to check): `req.rpe`, `req.pde`, `req.rks`, `req.rke`, `req.settle`, `req.spo`, `req.track`, `req.sunacq`, `req.faults`, `req.recover`, `req.hsat`, `req.ppk`, `req.prop`, `req.temp_op`, `req.cleanliness`, `req.leop_energy`, `req.avail`, `req.data`.

## ais_img_3u

| requirement | value | checked by | latest | status |
|---|---|---|---|---|
| Absolute pointing error (APE) (`req.ape`) | 0.01 Degree | flight `agile_slew_cmg` / ape_los_on_target_p9973<br>flight `agile_slew_fmr_rcs` / ape_los_on_target_p9973<br>flight `agile_slew_img` / ape_los_on_target_p9973<br>flight `agile_slew_rw_rcs` / ape_los_on_target_p9973<br>flight `agile_slew_vscmg` / ape_los_on_target_p9973<br>flight `env_activity_high_img` / ape_los_p9973<br>flight `env_activity_low_img` / ape_los_p9973<br>flight `env_activity_moderate_img` / ape_los_p9973<br>flight `env_beta_max_img` / ape_los_p9973<br>flight `env_beta_min_img` / ape_los_p9973<br>flight `env_season_img_dec` / ape_los_p9973<br>flight `env_season_img_jun` / ape_los_p9973<br>flight `env_season_img_mar` / ape_los_p9973<br>flight `env_season_img_sep` / ape_los_p9973<br>flight `fault_clock_jitter_1us` / ape_los_p9973<br>flight `fault_clock_jitter_5ms` / ape_los_p9973<br>flight `fault_gimbal_cmg` / ape_los_p9973<br>flight `fault_gps_img` / ape_los_p9973<br>flight `fault_st_img` / ape_los_p9973<br>flight `fault_valve_rcs` / ape_los_p9973<br>flight `fault_wheel_img` / ape_los_p9973<br>flight `fine_hold_cmg` / ape_los_p9973<br>flight `fine_hold_fmr` / ape_los_p9973<br>flight `fine_hold_fmr_rcs` / ape_los_p9973<br>flight `fine_hold_img` / ape_los_p9973<br>flight `fine_hold_img_lqr` / ape_los_p9973<br>flight `fine_hold_img_smc` / ape_los_p9973<br>flight `fine_hold_rw_rcs` / ape_los_p9973<br>flight `fine_hold_vscmg` / ape_los_p9973<br>flight `mission_cmg` / ape_los_last_half_orbit_p9973<br>flight `mission_fmr` / ape_los_last_half_orbit_p9973<br>flight `mission_fmr_rcs` / ape_los_last_half_orbit_p9973<br>flight `mission_img` / ape_los_last_half_orbit_p9973<br>flight `mission_rw_rcs` / ape_los_last_half_orbit_p9973<br>flight `mission_vscmg` / ape_los_last_half_orbit_p9973<br>flight `slew_cmg` / ape_los_on_target_p9973<br>flight `slew_fmr` / ape_los_on_target_p9973<br>flight `slew_fmr_rcs` / ape_los_on_target_p9973<br>flight `slew_img` / ape_los_on_target_p9973<br>flight `slew_img_lqr` / ape_los_on_target_p9973<br>flight `slew_img_smc` / ape_los_on_target_p9973<br>flight `slew_rw_rcs` / ape_los_on_target_p9973<br>flight `slew_vscmg` / ape_los_on_target_p9973<br>flight `target_img` / ape_los_p9973<br>design loop: nadir_pointing / ape_los_p9973 | 0.004441 ✅<br>0.006555 ✅<br>0.006626 ✅<br>0.006452 ✅<br>0.009719 ✅<br>0.005188 ✅<br>0.005185 ✅<br>0.005172 ✅<br>0.00526 ✅<br>0.005152 ✅<br>0.005181 ✅<br>0.005285 ✅<br>0.005287 ✅<br>0.005227 ✅<br>0.004595 ✅<br>0.004591 ✅<br>0.004814 ✅<br>0.009312 ✅<br>0.00541 ✅<br>1.221 ❌<br>0.4766 ❌<br>0.003971 ✅<br>0.004887 ✅<br>0.004887 ✅<br>0.005188 ✅<br>0.004072 ✅<br>0.01084 ❌<br>0.005189 ✅<br>0.006326 ✅<br>0.004123 ✅<br>0.004837 ✅<br>0.004837 ✅<br>0.005384 ✅<br>0.005274 ✅<br>0.006804 ✅<br>0.003726 ✅<br>0.005894 ✅<br>0.005894 ✅<br>0.006151 ✅<br>0.004619 ✅<br>0.01105 ❌<br>0.006168 ✅<br>0.007204 ✅<br>0.01721 ❌<br>30.96 ❌ | not met (6 of 45) |
| Absolute knowledge error (AKE) (`req.ake`) | 0.005 Degree | flight `env_activity_high_img` / ake_los_p9973<br>flight `env_activity_low_img` / ake_los_p9973<br>flight `env_activity_moderate_img` / ake_los_p9973<br>flight `env_beta_max_img` / ake_los_p9973<br>flight `env_beta_min_img` / ake_los_p9973<br>flight `env_season_img_dec` / ake_los_p9973<br>flight `env_season_img_jun` / ake_los_p9973<br>flight `env_season_img_mar` / ake_los_p9973<br>flight `env_season_img_sep` / ake_los_p9973<br>flight `fault_clock_jitter_1us` / ake_los_p9973<br>flight `fault_clock_jitter_5ms` / ake_los_p9973<br>flight `fault_gimbal_cmg` / ake_los_p9973<br>flight `fault_gps_img` / ake_los_p9973<br>flight `fault_st_img` / ake_los_p9973<br>flight `fault_valve_rcs` / ake_los_p9973<br>flight `fault_wheel_img` / ake_los_p9973<br>flight `fine_hold_cmg` / ake_los_p9973<br>flight `fine_hold_fmr` / ake_los_p9973<br>flight `fine_hold_fmr_rcs` / ake_los_p9973<br>flight `fine_hold_img` / ake_los_p9973<br>flight `fine_hold_img_lqr` / ake_los_p9973<br>flight `fine_hold_img_smc` / ake_los_p9973<br>flight `fine_hold_rw_rcs` / ake_los_p9973<br>flight `fine_hold_vscmg` / ake_los_p9973<br>flight `target_img` / ake_los_p9973<br>design loop: nadir_pointing / ake_los_p9973 | 0.002473 ✅<br>0.002473 ✅<br>0.00247 ✅<br>0.002503 ✅<br>0.002436 ✅<br>0.002437 ✅<br>0.002586 ✅<br>0.002627 ✅<br>0.002613 ✅<br>0.002222 ✅<br>0.00222 ✅<br>0.002766 ✅<br>0.00276 ✅<br>0.003023 ✅<br>0.002798 ✅<br>0.002702 ✅<br>0.00245 ✅<br>0.002463 ✅<br>0.002463 ✅<br>0.002471 ✅<br>0.002475 ✅<br>0.002479 ✅<br>0.002471 ✅<br>0.002471 ✅<br>0.01701 ❌<br>0.00278 ✅ | not demonstrated (R >= 0.82 at 95 %) |
| Rate stability (`req.rks`) | 0.005 DegreePerSecond | flight `env_activity_high_img` / rate_stability_p9973<br>flight `env_activity_low_img` / rate_stability_p9973<br>flight `env_activity_moderate_img` / rate_stability_p9973<br>flight `env_beta_max_img` / rate_stability_p9973<br>flight `env_beta_min_img` / rate_stability_p9973<br>flight `env_season_img_dec` / rate_stability_p9973<br>flight `env_season_img_jun` / rate_stability_p9973<br>flight `env_season_img_mar` / rate_stability_p9973<br>flight `env_season_img_sep` / rate_stability_p9973<br>flight `fault_gimbal_cmg` / rate_stability_p9973<br>flight `fault_st_img` / rate_stability_p9973<br>flight `fault_wheel_img` / rate_stability_p9973<br>flight `fine_hold_cmg` / rate_stability_p9973<br>flight `fine_hold_fmr` / rate_stability_p9973<br>flight `fine_hold_fmr_rcs` / rate_stability_p9973<br>flight `fine_hold_img` / rate_stability_p9973<br>flight `fine_hold_img_lqr` / rate_stability_p9973<br>flight `fine_hold_img_smc` / rate_stability_p9973<br>flight `fine_hold_rw_rcs` / rate_stability_p9973<br>flight `fine_hold_vscmg` / rate_stability_p9973<br>design loop: nadir_pointing / rate_stability_p9973 | 0.003662 ✅<br>0.003661 ✅<br>0.00366 ✅<br>0.003659 ✅<br>0.003655 ✅<br>0.003658 ✅<br>0.003652 ✅<br>0.00367 ✅<br>0.003669 ✅<br>0.003315 ✅<br>0.003555 ✅<br>0.04211 ❌<br>0.002695 ✅<br>0.004955 ✅<br>0.004955 ✅<br>0.00366 ✅<br>0.006689 ❌<br>0.003469 ✅<br>0.003644 ✅<br>0.004639 ✅<br>0.1408 ❌ | not met (3 of 21) |
| Reference slew time (`req.slew`) | 60 Second | profile `slew_cmg`: 30° in 60 s<br>profile `slew_fmr`: 30° in 60 s<br>profile `slew_fmr_rcs`: 30° in 60 s<br>profile `slew_img`: 30° in 60 s<br>profile `slew_img_lqr`: 30° in 60 s<br>profile `slew_img_smc`: 30° in 60 s<br>profile `slew_rw_rcs`: 30° in 60 s<br>profile `slew_vscmg`: 30° in 60 s | ✅<br>✅<br>✅<br>✅<br>✅<br>✅<br>✅<br>✅ | met |
| Settling time after a slew (`req.settle`) | 20 Second | flight `slew_cmg` / settle_time_after_slew<br>flight `slew_fmr` / settle_time_after_slew<br>flight `slew_fmr_rcs` / settle_time_after_slew<br>flight `slew_img` / settle_time_after_slew<br>flight `slew_img_lqr` / settle_time_after_slew<br>flight `slew_img_smc` / settle_time_after_slew<br>flight `slew_rw_rcs` / settle_time_after_slew<br>flight `slew_vscmg` / settle_time_after_slew | 5.8 ✅<br>10.2 ✅<br>10.2 ✅<br>8.9 ✅<br>0 ✅<br>8.9 ✅<br>8.9 ✅<br>9 ✅ | met |
| Maximum body rate (`req.wmax`) | 2 DegreePerSecond | — | — | owed: nothing checks it |
| Detumble time (`req.detumble`) | 284 Minute | flight `detumble_img` / detumble_time<br>flight `detumble_rcs` / detumble_time<br>flight `mission_cmg` / detumble_time<br>flight `mission_fmr` / detumble_time<br>flight `mission_fmr_rcs` / detumble_time<br>flight `mission_img` / detumble_time<br>flight `mission_rw_rcs` / detumble_time<br>flight `mission_vscmg` / detumble_time<br>design loop: detumble / detumble_time | 47.51 ✅<br>— ❌<br>57.04 ✅<br>61.38 ✅<br>61.38 ✅<br>49.69 ✅<br>49.69 ✅<br>57.09 ✅<br>56.37 ✅ | not met (1 of 9) |
| Momentum dump interval (`req.dump`) | 6 Hour | — | — | owed: nothing checks it |
| ADCS mass (`req.mass`) | 1.85 Kilogram | design: selected `mtq_fmr` budget | 12 ❌ | not met (1 of 1) |
| ADCS orbit-average power (`req.pavg`) | 6 Watt | flight `env_activity_high_img` / power_mean<br>flight `env_activity_low_img` / power_mean<br>flight `env_activity_moderate_img` / power_mean<br>flight `env_beta_max_img` / power_mean<br>flight `env_beta_min_img` / power_mean<br>flight `env_season_img_dec` / power_mean<br>flight `env_season_img_jun` / power_mean<br>flight `env_season_img_mar` / power_mean<br>flight `env_season_img_sep` / power_mean<br>flight `fault_gimbal_cmg` / power_mean<br>flight `fault_gps_img` / power_mean<br>flight `fault_st_img` / power_mean<br>flight `fault_valve_rcs` / power_mean<br>flight `fault_wheel_img` / power_mean<br>flight `fine_hold_cmg` / power_mean<br>flight `fine_hold_fmr` / power_mean<br>flight `fine_hold_fmr_rcs` / power_mean<br>flight `fine_hold_img` / power_mean<br>flight `fine_hold_img_lqr` / power_mean<br>flight `fine_hold_img_smc` / power_mean<br>flight `fine_hold_rw_rcs` / power_mean<br>flight `fine_hold_vscmg` / power_mean<br>flight `sun_fine_img` / power_mean<br>flight `target_img` / power_mean<br>design loop: nadir_pointing / power_mean<br>design loop: sun_acquisition / power_mean<br>design loop: sun_referencing / power_mean | 5.065 ❌<br>5.065 ❌<br>5.065 ❌<br>5.064 ❌<br>5.068 ❌<br>5.062 ❌<br>5.072 ❌<br>5.062 ❌<br>5.067 ❌<br>5.11 ❌<br>5.059 ❌<br>5.059 ❌<br>5.013 ❌<br>4.641 ❌<br>5.11 ❌<br>3.609 ❌<br>3.609 ❌<br>5.065 ❌<br>5.066 ❌<br>5.065 ❌<br>5.037 ❌<br>5.515 ❌<br>5.026 ❌<br>5.065 ❌<br>3.619 ✅<br>1.641 ✅<br>4.01 ✅ | not met (24 of 27) |
| ADCS volume (`req.vol`) | 1 Litre | design: selected `mtq_fmr` budget | 0.5363 ✅ | met |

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
