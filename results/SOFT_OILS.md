# Soft OILS: SILS and the flight software on the virtual OBC, side by side

Owner: Agastya. `tools/engine.py oils` flies every scenario twice on the Rust engine (POP in the loop):
**SILS** with the C flight software in-process, and **soft OILS** with the flight software built for the
OBC (arm-none-eabi-gcc, Cortex-M4F hard-float) running as firmware in QEMU mps2-an386 (`--fsw qemu`)
behind adcs-link/1. In soft OILS every command reaches the actuators only after the OBC has read its
sensors on the buses, executed the step and sent its CAN frames; the previous command holds until then
(docs/SOFT_OILS.md). The step's execution is its **exact** instruction count (QEMU plugin
fsw/targets/qemu-mps2/insn_count.c) x CPI 1.25 / 168 MHz;
buses: I2C 400 kHz, SPI 1 MHz, CAN 1 Mbit/s.
Time base of the runs: qemu insn_count plugin (exact guest instructions).
Runs are deterministic: the same scenario gives the same instruction counts and trajectory every time.

**Verdict agreement SILS vs soft OILS: 329 of 344 judged metrics** over 124 scenarios.
**Accepted at the TEST_BENCH_PLAN section 5 tolerance** (difference <= 5%; a flipped verdict only within 5% of the requirement): 302 of 344.

## OBC timing budget

| scenario | period [ms] | instructions mean / max | exec max [ms] | latency mean / max [ms] | CPU load mean / max | overruns | deadline margin min [ms] |
|---|---:|---:|---:|---:|---:|---:|---:|
| agile_slew_cmg | 100 | 5.657e+05 / 1.866e+06 | 13.88 | 5.803 / 15.48 | 4.2 % / 13.9 % | 0 | 84.52 |
| agile_slew_fmr_rcs | 100 | 6.096e+05 / 1.909e+06 | 14.21 | 5.61 / 15.28 | 4.5 % / 14.2 % | 0 | 84.72 |
| agile_slew_img | 100 | 6.01e+05 / 1.902e+06 | 14.15 | 5.416 / 15.1 | 4.5 % / 14.2 % | 0 | 84.9 |
| agile_slew_rw_rcs | 100 | 6.131e+05 / 1.915e+06 | 14.24 | 5.636 / 15.32 | 4.6 % / 14.2 % | 0 | 84.68 |
| agile_slew_vscmg | 100 | 5.79e+05 / 1.883e+06 | 14.01 | 5.902 / 15.6 | 4.3 % / 14.0 % | 0 | 84.4 |
| detumble_ais | 200 | 3.244e+05 / 1.277e+06 | 9.499 | 2.968 / 10.05 | 1.2 % / 4.7 % | 0 | 189.9 |
| detumble_ais_bangbang | 200 | 3.228e+05 / 1.277e+06 | 9.503 | 2.956 / 10.06 | 1.2 % / 4.8 % | 0 | 189.9 |
| detumble_ais_mag | 200 | 3.24e+05 / 1.277e+06 | 9.501 | 2.964 / 10.06 | 1.2 % / 4.8 % | 0 | 189.9 |
| detumble_img | 100 | 2.205e+05 / 1.308e+06 | 9.73 | 2.584 / 10.67 | 1.6 % / 9.7 % | 0 | 89.33 |
| detumble_rcs | 100 | 2.204e+05 / 1.32e+06 | 9.821 | 2.714 / 10.9 | 1.6 % / 9.8 % | 0 | 89.1 |
| env_activity_high_ais | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_activity_high_img | 100 | 6.001e+05 / 1.912e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| env_activity_low_ais | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_activity_low_img | 100 | 6.001e+05 / 1.912e+06 | 14.22 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| env_activity_moderate_ais | 200 | 4.309e+05 / 1.465e+06 | 10.9 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_activity_moderate_img | 100 | 6.001e+05 / 1.913e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| env_beta_max_ais | 200 | 4.375e+05 / 1.464e+06 | 10.89 | 3.809 / 11.44 | 1.6 % / 5.4 % | 0 | 188.6 |
| env_beta_max_img | 100 | 5.988e+05 / 1.906e+06 | 14.18 | 5.399 / 15.13 | 4.5 % / 14.2 % | 0 | 84.87 |
| env_beta_min_ais | 200 | 4.277e+05 / 1.451e+06 | 10.79 | 3.736 / 11.35 | 1.6 % / 5.4 % | 0 | 188.7 |
| env_beta_min_img | 100 | 5.991e+05 / 1.897e+06 | 14.11 | 5.402 / 15.05 | 4.5 % / 14.1 % | 0 | 84.95 |
| env_season_ais_dec | 200 | 4.281e+05 / 1.45e+06 | 10.79 | 3.739 / 11.35 | 1.6 % / 5.4 % | 0 | 188.7 |
| env_season_ais_jun | 200 | 4.364e+05 / 1.467e+06 | 10.91 | 3.801 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_season_ais_mar | 200 | 4.314e+05 / 1.438e+06 | 10.7 | 3.764 / 11.26 | 1.6 % / 5.4 % | 0 | 188.7 |
| env_season_ais_sep | 200 | 4.371e+05 / 1.462e+06 | 10.87 | 3.807 / 11.43 | 1.6 % / 5.4 % | 0 | 188.6 |
| env_season_img_dec | 100 | 5.984e+05 / 1.9e+06 | 14.14 | 5.396 / 15.08 | 4.5 % / 14.1 % | 0 | 84.92 |
| env_season_img_jun | 100 | 5.982e+05 / 1.906e+06 | 14.18 | 5.395 / 15.12 | 4.5 % / 14.2 % | 0 | 84.88 |
| env_season_img_mar | 100 | 5.925e+05 / 1.883e+06 | 14.01 | 5.352 / 14.96 | 4.4 % / 14.0 % | 0 | 85.04 |
| env_season_img_sep | 100 | 6.001e+05 / 1.91e+06 | 14.21 | 5.409 / 15.15 | 4.5 % / 14.2 % | 0 | 84.85 |
| fault_bus_coils_brownout | 100 | 5.759e+05 / 1.898e+06 | 14.12 | 5.229 / 15.06 | 4.3 % / 14.1 % | 0 | 84.94 |
| fault_bus_coils_nack | 100 | 5.757e+05 / 1.894e+06 | 14.09 | 5.228 / 15.04 | 4.3 % / 14.1 % | 0 | 84.96 |
| fault_bus_coils_stuck | 100 | 5.758e+05 / 1.895e+06 | 14.1 | 5.228 / 15.04 | 4.3 % / 14.1 % | 0 | 84.96 |
| fault_bus_gnss_brownout | 100 | 5.55e+05 / 1.898e+06 | 14.12 | 5.074 / 15.06 | 4.1 % / 14.1 % | 0 | 84.94 |
| fault_bus_gnss_crc | 100 | 5.395e+05 / 1.683e+06 | 12.52 | 4.958 / 13.47 | 4.0 % / 12.5 % | 0 | 86.53 |
| fault_bus_gnss_nack | 100 | 5.391e+05 / 1.683e+06 | 12.52 | 4.955 / 13.47 | 4.0 % / 12.5 % | 0 | 86.53 |
| fault_bus_gnss_stuck | 100 | 5.126e+05 / 1.686e+06 | 12.54 | 4.758 / 13.49 | 3.8 % / 12.5 % | 0 | 86.51 |
| fault_bus_gyro_brownout | 100 | 3.725e+05 / 1.901e+06 | 14.14 | 3.66 / 14.98 | 2.8 % / 14.1 % | 0 | 85.02 |
| fault_bus_gyro_delay | 100 | 5.759e+05 / 1.897e+06 | 14.11 | 61.23 / 75.06 | 4.3 % / 14.1 % | 0 | 24.94 |
| fault_bus_gyro_nack | 100 | 3.721e+05 / 1.901e+06 | 14.14 | 3.615 / 14.98 | 2.8 % / 14.1 % | 0 | 85.02 |
| fault_bus_gyro_stuck | 100 | 3.734e+05 / 1.898e+06 | 14.12 | 3.723 / 15.07 | 2.8 % / 14.1 % | 0 | 84.93 |
| fault_bus_mag_brownout | 100 | 3.601e+05 / 1.889e+06 | 14.06 | 3.503 / 14.78 | 2.7 % / 14.1 % | 0 | 85.22 |
| fault_bus_mag_nack | 100 | 3.57e+05 / 1.889e+06 | 14.06 | 3.39 / 14.78 | 2.7 % / 14.1 % | 0 | 85.22 |
| fault_bus_mag_stuck | 100 | 5.759e+05 / 1.9e+06 | 14.14 | 5.229 / 15.08 | 4.3 % / 14.1 % | 0 | 84.92 |
| fault_bus_mex_brownout | 100 | 5.308e+05 / 1.882e+06 | 14 | 4.894 / 14.95 | 3.9 % / 14.0 % | 0 | 85.05 |
| fault_bus_mex_can_error | 100 | 5.331e+05 / 1.868e+06 | 13.9 | 4.547 / 14.45 | 4.0 % / 13.9 % | 0 | 85.55 |
| fault_bus_mex_nack | 100 | 5.331e+05 / 1.868e+06 | 13.9 | 4.547 / 14.45 | 4.0 % / 13.9 % | 0 | 85.55 |
| fault_bus_mex_stuck | 100 | 5.338e+05 / 1.866e+06 | 13.88 | 4.916 / 14.83 | 4.0 % / 13.9 % | 0 | 85.17 |
| fault_bus_st_brownout | 100 | 4.906e+05 / 1.898e+06 | 14.12 | 4.594 / 15.07 | 3.7 % / 14.1 % | 0 | 84.93 |
| fault_bus_st_crc | 100 | 4.116e+05 / 1.683e+06 | 12.52 | 4.007 / 13.47 | 3.1 % / 12.5 % | 0 | 86.53 |
| fault_bus_st_nack | 100 | 4.093e+05 / 1.683e+06 | 12.52 | 3.989 / 13.47 | 3.0 % / 12.5 % | 0 | 86.53 |
| fault_bus_st_stuck | 100 | 4.623e+05 / 1.683e+06 | 12.52 | 4.384 / 13.47 | 3.4 % / 12.5 % | 0 | 86.53 |
| fault_bus_sun_brownout | 100 | 5.747e+05 / 1.896e+06 | 14.11 | 5.1 / 15.05 | 4.3 % / 14.1 % | 0 | 84.95 |
| fault_bus_sun_nack | 100 | 5.739e+05 / 1.897e+06 | 14.12 | 5.004 / 14.84 | 4.3 % / 14.1 % | 0 | 85.16 |
| fault_bus_sun_stuck | 100 | 5.758e+05 / 1.895e+06 | 14.1 | 5.229 / 15.04 | 4.3 % / 14.1 % | 0 | 84.96 |
| fault_clock_jitter_1us | 100 | 6.155e+05 / 1.905e+06 | 14.17 | 5.523 / 15.11 | 4.6 % / 14.2 % | 0 | 84.89 |
| fault_clock_jitter_5ms | 100 | 6.155e+05 / 1.906e+06 | 14.18 | 5.523 / 15.13 | 4.6 % / 14.2 % | 0 | 84.87 |
| fault_clock_step_back | 200 | 4.317e+05 / 1.465e+06 | 10.9 | 3.766 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_clock_step_fwd | 200 | 4.317e+05 / 1.465e+06 | 10.9 | 3.766 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_coil_ais | 200 | 3.244e+05 / 1.277e+06 | 9.499 | 2.968 / 10.05 | 1.2 % / 4.7 % | 0 | 189.9 |
| fault_fsw_reset_day30 | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_gimbal_cmg | 100 | 5.608e+05 / 1.872e+06 | 13.93 | 5.766 / 15.52 | 4.2 % / 13.9 % | 0 | 84.48 |
| fault_gps_img | 100 | 5.877e+05 / 1.91e+06 | 14.21 | 5.317 / 15.16 | 4.4 % / 14.2 % | 0 | 84.84 |
| fault_gyro_ais | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_gyro_silent | 100 | 3.074e+05 / 1.904e+06 | 14.17 | 3.231 / 15.11 | 2.3 % / 14.2 % | 0 | 84.89 |
| fault_st_blind | 100 | 4.368e+05 / 1.904e+06 | 14.17 | 4.194 / 15.11 | 3.2 % / 14.2 % | 0 | 84.89 |
| fault_st_img | 100 | 5.366e+05 / 1.904e+06 | 14.17 | 4.937 / 15.11 | 4.0 % / 14.2 % | 0 | 84.89 |
| fault_valve_rcs | 100 | 6.097e+05 / 1.926e+06 | 14.33 | 5.61 / 15.4 | 4.5 % / 14.3 % | 0 | 84.6 |
| fault_wheel_img | 100 | 5.832e+05 / 1.904e+06 | 14.17 | 5.283 / 15.11 | 4.3 % / 14.2 % | 0 | 84.89 |
| fine_hold_cmg | 100 | 5.609e+05 / 1.871e+06 | 13.92 | 5.767 / 15.52 | 4.2 % / 13.9 % | 0 | 84.48 |
| fine_hold_fmr | 100 | 6.001e+05 / 1.912e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| fine_hold_fmr_rcs | 100 | 6.046e+05 / 1.916e+06 | 14.25 | 5.572 / 15.33 | 4.5 % / 14.3 % | 0 | 84.67 |
| fine_hold_img | 100 | 6.001e+05 / 1.912e+06 | 14.22 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| fine_hold_img_lqr | 100 | 6.002e+05 / 1.911e+06 | 14.22 | 5.409 / 15.16 | 4.5 % / 14.2 % | 0 | 84.84 |
| fine_hold_img_smc | 100 | 6.031e+05 / 1.914e+06 | 14.24 | 5.432 / 15.19 | 4.5 % / 14.2 % | 0 | 84.81 |
| fine_hold_rw_rcs | 100 | 6.09e+05 / 1.923e+06 | 14.31 | 5.605 / 15.38 | 4.5 % / 14.3 % | 0 | 84.62 |
| fine_hold_vscmg | 100 | 5.821e+05 / 1.894e+06 | 14.09 | 5.925 / 15.69 | 4.3 % / 14.1 % | 0 | 84.31 |
| leop_ais | 200 | 4.27e+05 / 1.469e+06 | 10.93 | 3.731 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| leop_img | 100 | 5.849e+05 / 1.916e+06 | 14.25 | 5.296 / 15.2 | 4.4 % / 14.3 % | 0 | 84.8 |
| mission_ais | 200 | 4.201e+05 / 1.469e+06 | 10.93 | 3.68 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| mission_cmg | 100 | 4.909e+05 / 1.875e+06 | 13.95 | 5.246 / 15.54 | 3.7 % / 13.9 % | 0 | 84.46 |
| mission_fmr | 100 | 5.211e+05 / 1.913e+06 | 14.23 | 4.821 / 15.18 | 3.9 % / 14.2 % | 0 | 84.82 |
| mission_fmr_rcs | 100 | 5.251e+05 / 1.919e+06 | 14.28 | 4.981 / 15.35 | 3.9 % / 14.3 % | 0 | 84.65 |
| mission_img | 100 | 5.322e+05 / 1.914e+06 | 14.24 | 4.904 / 15.18 | 4.0 % / 14.2 % | 0 | 84.82 |
| mission_rw_rcs | 100 | 5.397e+05 / 1.922e+06 | 14.3 | 5.09 / 15.37 | 4.0 % / 14.3 % | 0 | 84.63 |
| mission_vscmg | 100 | 5.085e+05 / 1.893e+06 | 14.09 | 5.377 / 15.68 | 3.8 % / 14.1 % | 0 | 84.32 |
| nadir_hold_ais | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| nadir_hold_ais_css | 200 | 4.308e+05 / 1.466e+06 | 10.9 | 3.759 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| safe_mode_ais | 200 | 4.21e+05 / 1.466e+06 | 10.91 | 3.686 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| slew_cmg | 100 | 5.647e+05 / 1.864e+06 | 13.87 | 5.796 / 15.46 | 4.2 % / 13.9 % | 0 | 84.54 |
| slew_fmr | 100 | 6.035e+05 / 1.903e+06 | 14.16 | 5.435 / 15.1 | 4.5 % / 14.2 % | 0 | 84.9 |
| slew_fmr_rcs | 100 | 6.08e+05 / 1.907e+06 | 14.19 | 5.598 / 15.26 | 4.5 % / 14.2 % | 0 | 84.74 |
| slew_img | 100 | 6.045e+05 / 1.903e+06 | 14.16 | 5.442 / 15.1 | 4.5 % / 14.2 % | 0 | 84.9 |
| slew_img_lqr | 100 | 6.032e+05 / 1.901e+06 | 14.15 | 5.432 / 15.09 | 4.5 % / 14.1 % | 0 | 84.91 |
| slew_img_smc | 100 | 6.08e+05 / 1.908e+06 | 14.2 | 5.468 / 15.14 | 4.5 % / 14.2 % | 0 | 84.86 |
| slew_rw_rcs | 100 | 6.108e+05 / 1.911e+06 | 14.22 | 5.619 / 15.29 | 4.5 % / 14.2 % | 0 | 84.71 |
| slew_vscmg | 100 | 5.86e+05 / 1.887e+06 | 14.04 | 5.954 / 15.64 | 4.4 % / 14.0 % | 0 | 84.36 |
| sun_acq_rotor_img | 100 | 5.032e+05 / 1.878e+06 | 13.97 | 4.688 / 14.92 | 3.7 % / 14.0 % | 0 | 85.08 |
| sun_fine_img | 100 | 5.827e+05 / 1.927e+06 | 14.34 | 5.28 / 15.29 | 4.3 % / 14.3 % | 0 | 84.71 |
| sun_mtq_ais | 200 | 4.352e+05 / 1.465e+06 | 10.9 | 3.792 / 11.45 | 1.6 % / 5.5 % | 0 | 188.5 |
| sun_spin_ais | 200 | 3.261e+05 / 1.286e+06 | 9.567 | 2.98 / 10.12 | 1.2 % / 4.8 % | 0 | 189.9 |
| target_img | 100 | 6.071e+05 / 1.922e+06 | 14.3 | 5.461 / 15.24 | 4.5 % / 14.3 % | 0 | 84.76 |
| tipoff_ais_intermediate_02 | 200 | 4.226e+05 / 1.469e+06 | 10.93 | 3.698 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_intermediate_10 | 200 | 4.169e+05 / 1.468e+06 | 10.92 | 3.656 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_intermediate_20 | 200 | 4.114e+05 / 1.469e+06 | 10.93 | 3.615 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_intermediate_30 | 200 | 4.088e+05 / 1.468e+06 | 10.92 | 3.596 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_major_02 | 200 | 4.222e+05 / 1.468e+06 | 10.93 | 3.695 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_major_10 | 200 | 4.162e+05 / 1.468e+06 | 10.92 | 3.651 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_major_20 | 200 | 4.101e+05 / 1.468e+06 | 10.92 | 3.606 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_major_30 | 200 | 4.033e+05 / 1.468e+06 | 10.92 | 3.555 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_minor_02 | 200 | 4.3e+05 / 1.468e+06 | 10.92 | 3.753 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_minor_10 | 200 | 4.284e+05 / 1.469e+06 | 10.93 | 3.741 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_minor_20 | 200 | 4.286e+05 / 1.468e+06 | 10.92 | 3.743 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_minor_30 | 200 | 4.245e+05 / 1.468e+06 | 10.93 | 3.712 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_img_intermediate_02 | 100 | 5.739e+05 / 1.914e+06 | 14.24 | 5.214 / 15.18 | 4.3 % / 14.2 % | 0 | 84.82 |
| tipoff_img_intermediate_10 | 100 | 5.331e+05 / 1.913e+06 | 14.23 | 4.91 / 15.17 | 4.0 % / 14.2 % | 0 | 84.83 |
| tipoff_img_intermediate_20 | 100 | 5.016e+05 / 1.912e+06 | 14.23 | 4.676 / 15.17 | 3.7 % / 14.2 % | 0 | 84.83 |
| tipoff_img_intermediate_30 | 100 | 4.89e+05 / 1.911e+06 | 14.22 | 4.583 / 15.17 | 3.6 % / 14.2 % | 0 | 84.83 |
| tipoff_img_major_02 | 100 | 5.745e+05 / 1.913e+06 | 14.23 | 5.218 / 15.17 | 4.3 % / 14.2 % | 0 | 84.83 |
| tipoff_img_major_10 | 100 | 5.313e+05 / 1.916e+06 | 14.25 | 4.897 / 15.2 | 4.0 % / 14.3 % | 0 | 84.8 |
| tipoff_img_major_20 | 100 | 5.069e+05 / 1.911e+06 | 14.22 | 4.716 / 15.17 | 3.8 % / 14.2 % | 0 | 84.83 |
| tipoff_img_major_30 | 100 | 4.966e+05 / 1.913e+06 | 14.23 | 4.639 / 15.18 | 3.7 % / 14.2 % | 0 | 84.82 |
| tipoff_img_minor_02 | 100 | 5.906e+05 / 1.913e+06 | 14.23 | 5.338 / 15.18 | 4.4 % / 14.2 % | 0 | 84.82 |
| tipoff_img_minor_10 | 100 | 5.8e+05 / 1.914e+06 | 14.24 | 5.259 / 15.19 | 4.3 % / 14.2 % | 0 | 84.81 |
| tipoff_img_minor_20 | 100 | 5.75e+05 / 1.916e+06 | 14.26 | 5.222 / 15.2 | 4.3 % / 14.3 % | 0 | 84.8 |
| tipoff_img_minor_30 | 100 | 5.62e+05 / 1.914e+06 | 14.24 | 5.125 / 15.18 | 4.2 % / 14.2 % | 0 | 84.82 |

## The deadline, judged on the worst case

Each step's worst case: execution at CPI 2.0 (not 1.25), plus 50 us of interrupts that may
preempt it, plus the bus time; the command must land within 50 % of the control period. Both are
judged metrics of every soft-OILS run (`oils_overruns`, `oils_worst_case_margin`). The instruction count includes the HAL's
copies inside the step (on a real OBC those are the bus transfers, timed separately: counted twice, so conservative);
the adcs-link framing outside the step is the simulation's, not the OBC's, and is not counted.

| scenario | deadline [ms] | worst-case margin [ms] | verdict |
|---|---:|---:|---|
| agile_slew_cmg | 50 | 26.14 | pass |
| agile_slew_fmr_rcs | 50 | 26.15 | pass |
| agile_slew_img | 50 | 26.36 | pass |
| agile_slew_rw_rcs | 50 | 26.08 | pass |
| agile_slew_vscmg | 50 | 25.94 | pass |
| detumble_ais | 100 | 84.2 | pass |
| detumble_ais_bangbang | 100 | 84.19 | pass |
| detumble_ais_mag | 100 | 84.19 | pass |
| detumble_img | 50 | 33.44 | pass |
| detumble_rcs | 50 | 33.16 | pass |
| env_activity_high_ais | 100 | 81.94 | pass |
| env_activity_high_img | 50 | 26.24 | pass |
| env_activity_low_ais | 100 | 81.95 | pass |
| env_activity_low_img | 50 | 26.25 | pass |
| env_activity_moderate_ais | 100 | 81.95 | pass |
| env_activity_moderate_img | 50 | 26.24 | pass |
| env_beta_max_ais | 100 | 81.97 | pass |
| env_beta_max_img | 50 | 26.31 | pass |
| env_beta_min_ais | 100 | 82.13 | pass |
| env_beta_min_img | 50 | 26.43 | pass |
| env_season_ais_dec | 100 | 82.13 | pass |
| env_season_ais_jun | 100 | 81.94 | pass |
| env_season_ais_mar | 100 | 82.27 | pass |
| env_season_ais_sep | 100 | 82 | pass |
| env_season_img_dec | 50 | 26.39 | pass |
| env_season_img_jun | 50 | 26.32 | pass |
| env_season_img_mar | 50 | 26.59 | pass |
| env_season_img_sep | 50 | 26.27 | pass |
| fault_bus_coils_brownout | 50 | 26.42 | pass |
| fault_bus_coils_nack | 50 | 26.46 | pass |
| fault_bus_coils_stuck | 50 | 26.45 | pass |
| fault_bus_gnss_brownout | 50 | 26.41 | pass |
| fault_bus_gnss_crc | 50 | 28.97 | pass |
| fault_bus_gnss_nack | 50 | 28.97 | pass |
| fault_bus_gnss_stuck | 50 | 28.94 | pass |
| fault_bus_gyro_brownout | 50 | 26.48 | pass |
| fault_bus_gyro_delay | 50 | -33.58 | FAIL |
| fault_bus_gyro_nack | 50 | 26.48 | pass |
| fault_bus_gyro_stuck | 50 | 26.41 | pass |
| fault_bus_mag_brownout | 50 | 26.74 | pass |
| fault_bus_mag_nack | 50 | 26.74 | pass |
| fault_bus_mag_stuck | 50 | 26.39 | pass |
| fault_bus_mex_brownout | 50 | 26.6 | pass |
| fault_bus_mex_can_error | 50 | 27.16 | pass |
| fault_bus_mex_nack | 50 | 27.16 | pass |
| fault_bus_mex_stuck | 50 | 26.8 | pass |
| fault_bus_st_brownout | 50 | 26.41 | pass |
| fault_bus_st_crc | 50 | 28.97 | pass |
| fault_bus_st_nack | 50 | 28.97 | pass |
| fault_bus_st_stuck | 50 | 28.97 | pass |
| fault_bus_sun_brownout | 50 | 26.43 | pass |
| fault_bus_sun_nack | 50 | 26.64 | pass |
| fault_bus_sun_stuck | 50 | 26.45 | pass |
| fault_clock_jitter_1us | 50 | 26.33 | pass |
| fault_clock_jitter_5ms | 50 | 26.31 | pass |
| fault_clock_step_back | 100 | 81.95 | pass |
| fault_clock_step_fwd | 100 | 81.95 | pass |
| fault_coil_ais | 100 | 84.2 | pass |
| fault_fsw_reset_day30 | 100 | 81.94 | pass |
| fault_gimbal_cmg | 50 | 26.07 | pass |
| fault_gps_img | 50 | 26.27 | pass |
| fault_gyro_ais | 100 | 81.94 | pass |
| fault_gyro_silent | 50 | 26.34 | pass |
| fault_st_blind | 50 | 26.34 | pass |
| fault_st_img | 50 | 26.34 | pass |
| fault_valve_rcs | 50 | 25.95 | pass |
| fault_wheel_img | 50 | 26.34 | pass |
| fine_hold_cmg | 50 | 26.08 | pass |
| fine_hold_fmr | 50 | 26.24 | pass |
| fine_hold_fmr_rcs | 50 | 26.07 | pass |
| fine_hold_img | 50 | 26.25 | pass |
| fine_hold_img_lqr | 50 | 26.26 | pass |
| fine_hold_img_smc | 50 | 26.21 | pass |
| fine_hold_rw_rcs | 50 | 25.98 | pass |
| fine_hold_vscmg | 50 | 25.81 | pass |
| leop_ais | 100 | 81.91 | pass |
| leop_img | 50 | 26.2 | pass |
| mission_ais | 100 | 81.91 | pass |
| mission_cmg | 50 | 26.04 | pass |
| mission_fmr | 50 | 26.23 | pass |
| mission_fmr_rcs | 50 | 26.03 | pass |
| mission_img | 50 | 26.22 | pass |
| mission_rw_rcs | 50 | 26 | pass |
| mission_vscmg | 50 | 25.82 | pass |
| nadir_hold_ais | 100 | 81.94 | pass |
| nadir_hold_ais_css | 100 | 81.95 | pass |
| safe_mode_ais | 100 | 81.94 | pass |
| slew_cmg | 50 | 26.17 | pass |
| slew_fmr | 50 | 26.35 | pass |
| slew_fmr_rcs | 50 | 26.17 | pass |
| slew_img | 50 | 26.35 | pass |
| slew_img_lqr | 50 | 26.37 | pass |
| slew_img_smc | 50 | 26.29 | pass |
| slew_rw_rcs | 50 | 26.13 | pass |
| slew_vscmg | 50 | 25.89 | pass |
| sun_acq_rotor_img | 50 | 26.65 | pass |
| sun_fine_img | 50 | 26.06 | pass |
| sun_mtq_ais | 100 | 81.95 | pass |
| sun_spin_ais | 100 | 84.09 | pass |
| target_img | 50 | 26.13 | pass |
| tipoff_ais_intermediate_02 | 100 | 81.91 | pass |
| tipoff_ais_intermediate_10 | 100 | 81.92 | pass |
| tipoff_ais_intermediate_20 | 100 | 81.91 | pass |
| tipoff_ais_intermediate_30 | 100 | 81.92 | pass |
| tipoff_ais_major_02 | 100 | 81.92 | pass |
| tipoff_ais_major_10 | 100 | 81.92 | pass |
| tipoff_ais_major_20 | 100 | 81.92 | pass |
| tipoff_ais_major_30 | 100 | 81.92 | pass |
| tipoff_ais_minor_02 | 100 | 81.92 | pass |
| tipoff_ais_minor_10 | 100 | 81.91 | pass |
| tipoff_ais_minor_20 | 100 | 81.92 | pass |
| tipoff_ais_minor_30 | 100 | 81.91 | pass |
| tipoff_img_intermediate_02 | 50 | 26.22 | pass |
| tipoff_img_intermediate_10 | 50 | 26.24 | pass |
| tipoff_img_intermediate_20 | 50 | 26.25 | pass |
| tipoff_img_intermediate_30 | 50 | 26.25 | pass |
| tipoff_img_major_02 | 50 | 26.24 | pass |
| tipoff_img_major_10 | 50 | 26.2 | pass |
| tipoff_img_major_20 | 50 | 26.25 | pass |
| tipoff_img_major_30 | 50 | 26.23 | pass |
| tipoff_img_minor_02 | 50 | 26.23 | pass |
| tipoff_img_minor_10 | 50 | 26.22 | pass |
| tipoff_img_minor_20 | 50 | 26.2 | pass |
| tipoff_img_minor_30 | 50 | 26.22 | pass |

## Metrics: SILS vs soft OILS

| scenario | metric | req | SILS | soft OILS | SILS | soft OILS |
|---|---|---:|---:|---:|---|---|
| agile_slew_cmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.004248 | 0.004231 | pass | pass |
| agile_slew_fmr_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006347 | 0.006427 | pass | pass |
| agile_slew_img | ape_los_on_target_p9973 (deg) | 0.01 | 0.00639 | 0.006401 | pass | pass |
| agile_slew_rw_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006168 | 0.006253 | pass | pass |
| agile_slew_vscmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.01368 | 0.009278 | FAIL | pass ⚠ REJECTED: differs by 32.2% (limit 5%) |
| detumble_ais | detumble_time (min) | 284 | 38.16 | 39.34 | pass | pass |
| detumble_ais | power_mean (W) | 2 | 1.522 | 1.522 | pass | pass |
| detumble_ais | power_peak (W) | 1.5 | 2.054 | 2.054 | FAIL | FAIL |
| detumble_ais_bangbang | detumble_time (min) | 284 | 36.92 | 30.19 | pass | pass |
| detumble_ais_bangbang | power_mean (W) | 2 | 1.962 | 1.966 | pass | pass |
| detumble_ais_bangbang | power_peak (W) | 1.5 | 2.217 | 2.217 | FAIL | FAIL |
| detumble_ais_mag | detumble_time (min) | 284 | 41.84 | 36.79 | pass | pass |
| detumble_ais_mag | power_mean (W) | 2 | 1.575 | 1.574 | pass | pass |
| detumble_ais_mag | power_peak (W) | 1.5 | 2.123 | 2.21 | FAIL | FAIL |
| detumble_img | detumble_time (min) | 284 | 47.51 | 47.38 | pass | pass |
| detumble_rcs | detumble_time (min) | 284 | — | — | FAIL | FAIL |
| env_activity_high_ais | ape_los_last_orbit (deg) | 10 | 12.51 | 12.9 | FAIL | FAIL |
| env_activity_high_ais | ake_los_last_orbit (deg) | 5 | 0.9627 | 0.9821 | pass | pass |
| env_activity_high_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_activity_high_ais | power_margin_last_orbit (W) | 0 | 5.417 | 5.473 | pass | pass |
| env_activity_high_img | ape_los_p9973 (deg) | 0.01 | 0.005194 | 0.005198 | pass | pass |
| env_activity_high_img | ake_los_p9973 (deg) | 0.005 | 0.002494 | 0.002495 | pass | pass |
| env_activity_high_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003653 | 0.003706 | pass | pass |
| env_activity_high_img | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| env_activity_high_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_activity_low_ais | ape_los_last_orbit (deg) | 10 | 4.755 | 4.55 | pass | pass |
| env_activity_low_ais | ake_los_last_orbit (deg) | 5 | 1.821 | 1.837 | pass | pass |
| env_activity_low_ais | power_mean (W) | 2 | 1.51 | 1.51 | pass | pass |
| env_activity_low_ais | power_margin_last_orbit (W) | 0 | 4.672 | 4.689 | pass | pass |
| env_activity_low_img | ape_los_p9973 (deg) | 0.01 | 0.005187 | 0.005201 | pass | pass |
| env_activity_low_img | ake_los_p9973 (deg) | 0.005 | 0.002495 | 0.002491 | pass | pass |
| env_activity_low_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003661 | 0.003707 | pass | pass |
| env_activity_low_img | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| env_activity_low_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_activity_moderate_ais | ape_los_last_orbit (deg) | 10 | 9.977 | 14.69 | pass | FAIL ⚠ REJECTED: differs by 32.1% (limit 5%) |
| env_activity_moderate_ais | ake_los_last_orbit (deg) | 5 | 1.528 | 1.534 | pass | pass |
| env_activity_moderate_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_activity_moderate_ais | power_margin_last_orbit (W) | 0 | 5.558 | 5.621 | pass | pass |
| env_activity_moderate_img | ape_los_p9973 (deg) | 0.01 | 0.005202 | 0.005202 | pass | pass |
| env_activity_moderate_img | ake_los_p9973 (deg) | 0.005 | 0.002494 | 0.002493 | pass | pass |
| env_activity_moderate_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003662 | 0.003706 | pass | pass |
| env_activity_moderate_img | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| env_activity_moderate_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_beta_max_ais | ape_los_last_orbit (deg) | 10 | 10.08 | 9.865 | FAIL | pass ⚠ |
| env_beta_max_ais | ake_los_last_orbit (deg) | 5 | 0.8263 | 0.8243 | pass | pass |
| env_beta_max_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_beta_max_ais | power_margin_last_orbit (W) | 0 | 8.599 | 8.641 | pass | pass |
| env_beta_max_img | ape_los_p9973 (deg) | 0.01 | 0.005267 | 0.005264 | pass | pass |
| env_beta_max_img | ake_los_p9973 (deg) | 0.005 | 0.002501 | 0.0025 | pass | pass |
| env_beta_max_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003654 | 0.003686 | pass | pass |
| env_beta_max_img | power_mean (W) | 6 | 5.064 | 5.063 | pass | pass |
| env_beta_max_img | power_margin_last_orbit (W) | 0 | -1.166 | -1.166 | FAIL | FAIL |
| env_beta_min_ais | ape_los_last_orbit (deg) | 10 | 15.24 | 12.01 | FAIL | FAIL REJECTED: differs by 21.2% (limit 5%) |
| env_beta_min_ais | ake_los_last_orbit (deg) | 5 | 1.024 | 1.148 | pass | pass |
| env_beta_min_ais | power_mean (W) | 2 | 1.511 | 1.51 | pass | pass |
| env_beta_min_ais | power_margin_last_orbit (W) | 0 | 5.343 | 5.175 | pass | pass |
| env_beta_min_img | ape_los_p9973 (deg) | 0.01 | 0.005158 | 0.005141 | pass | pass |
| env_beta_min_img | ake_los_p9973 (deg) | 0.005 | 0.002436 | 0.002437 | pass | pass |
| env_beta_min_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003652 | 0.003682 | pass | pass |
| env_beta_min_img | power_mean (W) | 6 | 5.068 | 5.068 | pass | pass |
| env_beta_min_img | power_margin_last_orbit (W) | 0 | -2.059 | -2.059 | FAIL | FAIL |
| env_season_ais_dec | ape_los_last_orbit (deg) | 10 | 8.835 | 9.026 | pass | pass |
| env_season_ais_dec | ake_los_last_orbit (deg) | 5 | 0.9635 | 0.8798 | pass | pass |
| env_season_ais_dec | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_season_ais_dec | power_margin_last_orbit (W) | 0 | 5.552 | 4.329 | pass | pass REJECTED: differs by 22.0% (limit 5%) |
| env_season_ais_jun | ape_los_last_orbit (deg) | 10 | 10.22 | 11.11 | FAIL | FAIL REJECTED: differs by 8.0% (limit 5%) |
| env_season_ais_jun | ake_los_last_orbit (deg) | 5 | 0.93 | 0.8522 | pass | pass |
| env_season_ais_jun | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_season_ais_jun | power_margin_last_orbit (W) | 0 | 8.545 | 7.846 | pass | pass REJECTED: differs by 8.2% (limit 5%) |
| env_season_ais_mar | ape_los_last_orbit (deg) | 10 | 13.01 | 14.07 | FAIL | FAIL REJECTED: differs by 7.6% (limit 5%) |
| env_season_ais_mar | ake_los_last_orbit (deg) | 5 | 0.6855 | 0.7306 | pass | pass |
| env_season_ais_mar | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_season_ais_mar | power_margin_last_orbit (W) | 0 | 8.269 | 8.634 | pass | pass |
| env_season_ais_sep | ape_los_last_orbit (deg) | 10 | 12.96 | 11.6 | FAIL | FAIL REJECTED: differs by 10.5% (limit 5%) |
| env_season_ais_sep | ake_los_last_orbit (deg) | 5 | 1.353 | 0.7565 | pass | pass REJECTED: differs by 11.9% (limit 5%) |
| env_season_ais_sep | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_season_ais_sep | power_margin_last_orbit (W) | 0 | 8.002 | 8.811 | pass | pass REJECTED: differs by 9.2% (limit 5%) |
| env_season_img_dec | ape_los_p9973 (deg) | 0.01 | 0.005187 | 0.005177 | pass | pass |
| env_season_img_dec | ake_los_p9973 (deg) | 0.005 | 0.002448 | 0.002444 | pass | pass |
| env_season_img_dec | rate_stability_p9973 (deg/s) | 0.005 | 0.003657 | 0.003696 | pass | pass |
| env_season_img_dec | power_mean (W) | 6 | 5.062 | 5.062 | pass | pass |
| env_season_img_dec | power_margin_last_orbit (W) | 0 | -1.912 | -1.912 | FAIL | FAIL |
| env_season_img_jun | ape_los_p9973 (deg) | 0.01 | 0.005284 | 0.005306 | pass | pass |
| env_season_img_jun | ake_los_p9973 (deg) | 0.005 | 0.002583 | 0.002584 | pass | pass |
| env_season_img_jun | rate_stability_p9973 (deg/s) | 0.005 | 0.003642 | 0.003672 | pass | pass |
| env_season_img_jun | power_mean (W) | 6 | 5.072 | 5.072 | pass | pass |
| env_season_img_jun | power_margin_last_orbit (W) | 0 | -1.291 | -1.291 | FAIL | FAIL |
| env_season_img_mar | ape_los_p9973 (deg) | 0.01 | 0.005288 | 0.005311 | pass | pass |
| env_season_img_mar | ake_los_p9973 (deg) | 0.005 | 0.002629 | 0.002631 | pass | pass |
| env_season_img_mar | rate_stability_p9973 (deg/s) | 0.005 | 0.003663 | 0.003691 | pass | pass |
| env_season_img_mar | power_mean (W) | 6 | 5.062 | 5.062 | pass | pass |
| env_season_img_mar | power_margin_last_orbit (W) | 0 | -1.226 | -1.226 | FAIL | FAIL |
| env_season_img_sep | ape_los_p9973 (deg) | 0.01 | 0.005227 | 0.005232 | pass | pass |
| env_season_img_sep | ake_los_p9973 (deg) | 0.005 | 0.002629 | 0.002628 | pass | pass |
| env_season_img_sep | rate_stability_p9973 (deg/s) | 0.005 | 0.003663 | 0.003701 | pass | pass |
| env_season_img_sep | power_mean (W) | 6 | 5.067 | 5.067 | pass | pass |
| env_season_img_sep | power_margin_last_orbit (W) | 0 | -1.524 | -1.524 | FAIL | FAIL |
| fault_bus_coils_brownout | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_coils_nack | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_coils_stuck | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_gnss_brownout | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_gnss_crc | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_gnss_nack | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_gnss_stuck | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_gyro_brownout | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_gyro_delay | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_gyro_nack | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_gyro_stuck | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_mag_brownout | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_mag_nack | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_mag_stuck | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_mex_brownout | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_mex_can_error | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_mex_nack | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_mex_stuck | fault_flag (count) | 1 | 1 | 1 | pass | pass |
| fault_bus_st_brownout | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_st_crc | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_st_nack | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_st_stuck | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_sun_brownout | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_sun_nack | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_bus_sun_stuck | fault_flag (count) | 1 | 0 | 0 | FAIL | FAIL |
| fault_clock_jitter_1us | fine_law_fraction (%) | 99.9 | 100 | 100 | pass | pass |
| fault_clock_jitter_1us | ape_los_p9973 (deg) | 0.01 | 0.004603 | 0.004579 | pass | pass |
| fault_clock_jitter_1us | ake_los_p9973 (deg) | 0.005 | 0.002222 | 0.002218 | pass | pass |
| fault_clock_jitter_5ms | fine_law_fraction (%) | 99.9 | 100 | 100 | pass | pass |
| fault_clock_jitter_5ms | ape_los_p9973 (deg) | 0.01 | 0.004595 | 0.004572 | pass | pass |
| fault_clock_jitter_5ms | ake_los_p9973 (deg) | 0.005 | 0.002221 | 0.002219 | pass | pass |
| fault_clock_step_back | ake_los_last_orbit (deg) | 5 | 1.231 | 1.302 | pass | pass |
| fault_clock_step_back | date_error_s (s) | 0.001 | 4.47e-06 | 4.47e-06 | pass | pass |
| fault_clock_step_back | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_clock_step_fwd | ake_los_last_orbit (deg) | 5 | 1.231 | 1.302 | pass | pass |
| fault_clock_step_fwd | date_error_s (s) | 0.001 | 1.819e-12 | 1.819e-12 | pass | pass |
| fault_clock_step_fwd | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_coil_ais | detumble_time (min) | 284 | 79.62 | 80.81 | pass | pass |
| fault_coil_ais | power_mean (W) | 2 | 1.519 | 1.518 | pass | pass |
| fault_coil_ais | power_peak (W) | 1.5 | 2.054 | 2.054 | FAIL | FAIL |
| fault_fsw_reset_day30 | ake_los_last_orbit (deg) | 5 | 1.186 | 1.147 | pass | pass |
| fault_fsw_reset_day30 | date_error_s (s) | 0.001 | 4.471e-06 | 4.471e-06 | pass | pass |
| fault_fsw_reset_day30 | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_gimbal_cmg | ape_los_p9973 (deg) | 0.01 | 0.00478 | 0.004805 | pass | pass |
| fault_gimbal_cmg | ake_los_p9973 (deg) | 0.005 | 0.002784 | 0.00278 | pass | pass |
| fault_gimbal_cmg | rate_stability_p9973 (deg/s) | 0.005 | 0.003314 | 0.003353 | pass | pass |
| fault_gimbal_cmg | power_mean (W) | 6 | 5.11 | 5.11 | pass | pass |
| fault_gps_img | ape_los_p9973 (deg) | 0.01 | 0.009314 | 0.009351 | pass | pass |
| fault_gps_img | ake_los_p9973 (deg) | 0.005 | 0.002782 | 0.002783 | pass | pass |
| fault_gps_img | power_mean (W) | 6 | 5.059 | 5.059 | pass | pass |
| fault_gyro_ais | ape_los_last_orbit (deg) | 10 | 13.15 | 14.81 | FAIL | FAIL REJECTED: differs by 11.2% (limit 5%) |
| fault_gyro_ais | ake_los_last_orbit (deg) | 5 | 1.136 | 1.462 | pass | pass REJECTED: differs by 6.5% (limit 5%) |
| fault_gyro_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| fault_gyro_silent | ake_3ax_max (deg) | 1 | 0.1847 | 0.1909 | pass | pass |
| fault_st_blind | rate_max_blind (deg/s) | 0.2 | 0.09561 | 0.09617 | pass | pass |
| fault_st_img | ape_los_p9973 (deg) | 0.01 | 0.005407 | 0.005427 | pass | pass |
| fault_st_img | ake_los_p9973 (deg) | 0.005 | 0.003041 | 0.003041 | pass | pass |
| fault_st_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003558 | 0.003578 | pass | pass |
| fault_st_img | power_mean (W) | 6 | 5.059 | 5.059 | pass | pass |
| fault_valve_rcs | ape_los_p9973 (deg) | 0.01 | 1.221 | 1.221 | FAIL | FAIL |
| fault_valve_rcs | ake_los_p9973 (deg) | 0.005 | 0.002793 | 0.002806 | pass | pass |
| fault_valve_rcs | power_mean (W) | 6 | 5.013 | 5.013 | pass | pass |
| fault_wheel_img | ape_los_p9973 (deg) | 0.01 | 0.4763 | 0.4728 | FAIL | FAIL |
| fault_wheel_img | ake_los_p9973 (deg) | 0.005 | 0.00274 | 0.002846 | pass | pass |
| fault_wheel_img | rate_stability_p9973 (deg/s) | 0.005 | 0.04236 | 0.04183 | FAIL | FAIL |
| fault_wheel_img | power_mean (W) | 6 | 4.641 | 4.645 | pass | pass |
| fine_hold_cmg | ape_los_p9973 (deg) | 0.01 | 0.003989 | 0.00399 | pass | pass |
| fine_hold_cmg | ake_los_p9973 (deg) | 0.005 | 0.002492 | 0.002491 | pass | pass |
| fine_hold_cmg | rate_stability_p9973 (deg/s) | 0.005 | 0.002688 | 0.00271 | pass | pass |
| fine_hold_cmg | power_mean (W) | 6 | 5.11 | 5.11 | pass | pass |
| fine_hold_fmr | ape_los_p9973 (deg) | 0.01 | 0.004892 | 0.004905 | pass | pass |
| fine_hold_fmr | ake_los_p9973 (deg) | 0.005 | 0.002497 | 0.002494 | pass | pass |
| fine_hold_fmr | rate_stability_p9973 (deg/s) | 0.005 | 0.00496 | 0.005075 | pass | FAIL ⚠ |
| fine_hold_fmr | power_mean (W) | 6 | 3.581 | 3.59 | pass | pass |
| fine_hold_fmr_rcs | ape_los_p9973 (deg) | 0.01 | 0.004892 | 0.004913 | pass | pass |
| fine_hold_fmr_rcs | ake_los_p9973 (deg) | 0.005 | 0.002497 | 0.002492 | pass | pass |
| fine_hold_fmr_rcs | rate_stability_p9973 (deg/s) | 0.005 | 0.00496 | 0.005062 | pass | FAIL ⚠ |
| fine_hold_fmr_rcs | power_mean (W) | 6 | 3.581 | 3.59 | pass | pass |
| fine_hold_img | ape_los_p9973 (deg) | 0.01 | 0.005196 | 0.005195 | pass | pass |
| fine_hold_img | ape_los_eclipse_60s_p9973 (deg) | 0.01 | 0.004539 | 0.004519 | pass | pass |
| fine_hold_img | ake_los_p9973 (deg) | 0.005 | 0.002497 | 0.002495 | pass | pass |
| fine_hold_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003658 | 0.003709 | pass | pass |
| fine_hold_img | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| fine_hold_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| fine_hold_img_lqr | ape_los_p9973 (deg) | 0.01 | 0.004074 | 0.004102 | pass | pass |
| fine_hold_img_lqr | ake_los_p9973 (deg) | 0.005 | 0.002501 | 0.002501 | pass | pass |
| fine_hold_img_lqr | rate_stability_p9973 (deg/s) | 0.005 | 0.006687 | 0.006794 | FAIL | FAIL |
| fine_hold_img_lqr | power_mean (W) | 6 | 5.066 | 5.065 | pass | pass |
| fine_hold_img_smc | ape_los_p9973 (deg) | 0.01 | 0.01084 | 0.01089 | FAIL | FAIL |
| fine_hold_img_smc | ake_los_p9973 (deg) | 0.005 | 0.002508 | 0.002507 | pass | pass |
| fine_hold_img_smc | rate_stability_p9973 (deg/s) | 0.005 | 0.003465 | 0.003518 | pass | pass |
| fine_hold_img_smc | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| fine_hold_rw_rcs | ape_los_p9973 (deg) | 0.01 | 0.005201 | 0.005212 | pass | pass |
| fine_hold_rw_rcs | ake_los_p9973 (deg) | 0.005 | 0.002493 | 0.002494 | pass | pass |
| fine_hold_rw_rcs | rate_stability_p9973 (deg/s) | 0.005 | 0.003644 | 0.003686 | pass | pass |
| fine_hold_rw_rcs | power_mean (W) | 6 | 5.037 | 5.037 | pass | pass |
| fine_hold_vscmg | ape_los_p9973 (deg) | 0.01 | 0.00634 | 0.006347 | pass | pass |
| fine_hold_vscmg | ake_los_p9973 (deg) | 0.005 | 0.002502 | 0.002503 | pass | pass |
| fine_hold_vscmg | rate_stability_p9973 (deg/s) | 0.005 | 0.004635 | 0.004685 | pass | pass |
| fine_hold_vscmg | power_mean (W) | 6 | 5.515 | 5.515 | pass | pass |
| leop_ais | detumble_time (min) | 284 | 38.16 | 39.32 | pass | pass |
| leop_ais | ape_los_last_orbit (deg) | 10 | 8.181 | 11.64 | pass | FAIL ⚠ REJECTED: differs by 29.7% (limit 5%) |
| leop_ais | ake_los_last_orbit (deg) | 5 | 0.8588 | 1.198 | pass | pass REJECTED: differs by 6.8% (limit 5%) |
| leop_ais | power_margin_last_orbit (W) | 0 | 5.439 | 5.517 | pass | pass |
| leop_img | detumble_time (min) | 284 | 49.79 | 50.24 | pass | pass |
| leop_img | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.04748 | 0.04775 | FAIL | FAIL |
| leop_img | power_margin_last_orbit (W) | 0 | -1.792 | -1.792 | FAIL | FAIL |
| mission_ais | detumble_time (min) | 284 | 38.16 | 39.32 | pass | pass |
| mission_ais | ape_los_last_orbit (deg) | 10 | 10.88 | 9.595 | FAIL | pass ⚠ REJECTED: differs by 11.8% (limit 5%) |
| mission_ais | ake_los_last_orbit (deg) | 5 | 0.902 | 1.03 | pass | pass |
| mission_ais | power_margin_last_orbit (W) | 0 | 4.879 | 5.273 | pass | pass REJECTED: differs by 7.5% (limit 5%) |
| mission_cmg | detumble_time (min) | 284 | 57.08 | 57.77 | pass | pass |
| mission_cmg | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004147 | 0.004118 | pass | pass |
| mission_fmr | detumble_time (min) | 284 | 61.38 | 60.96 | pass | pass |
| mission_fmr | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004835 | 0.00478 | pass | pass |
| mission_fmr_rcs | detumble_time (min) | 284 | 61.38 | 61.04 | pass | pass |
| mission_fmr_rcs | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004835 | 0.004785 | pass | pass |
| mission_img | detumble_time (min) | 284 | 49.79 | 50.24 | pass | pass |
| mission_img | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.00537 | 0.005313 | pass | pass |
| mission_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| mission_rw_rcs | detumble_time (min) | 284 | 49.89 | 50.24 | pass | pass |
| mission_rw_rcs | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005329 | 0.005306 | pass | pass |
| mission_vscmg | detumble_time (min) | 284 | 57.11 | 57.73 | pass | pass |
| mission_vscmg | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.006756 | 0.006843 | pass | pass |
| nadir_hold_ais | ape_los_last_orbit (deg) | 10 | 10.8 | 9.936 | FAIL | pass ⚠ REJECTED: differs by 8.0% (limit 5%) |
| nadir_hold_ais | ake_los_last_orbit (deg) | 5 | 1.134 | 1.147 | pass | pass |
| nadir_hold_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| nadir_hold_ais | power_margin_last_orbit (W) | 0 | 5.088 | 5.217 | pass | pass |
| nadir_hold_ais_css | ape_los_last_orbit (deg) | 10 | 10.15 | 15.71 | FAIL | FAIL REJECTED: differs by 35.4% (limit 5%) |
| nadir_hold_ais_css | ake_los_last_orbit (deg) | 5 | 1.605 | 1.099 | pass | pass REJECTED: differs by 10.1% (limit 5%) |
| nadir_hold_ais_css | power_mean (W) | 2 | 1.231 | 1.231 | pass | pass |
| safe_mode_ais | ape_los_last_orbit (deg) | 10 | 13.87 | 13.46 | FAIL | FAIL |
| slew_cmg | settle_time_after_slew (s) | 20 | 5.3 | 5.3 | pass | pass |
| slew_cmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.003635 | 0.003633 | pass | pass |
| slew_fmr | settle_time_after_slew (s) | 20 | 3.9 | 10.1 | pass | pass REJECTED: differs by 31.0% (limit 5%) |
| slew_fmr | ape_los_on_target_p9973 (deg) | 0.01 | 0.006018 | 0.00602 | pass | pass |
| slew_fmr_rcs | settle_time_after_slew (s) | 20 | 3.9 | 10.1 | pass | pass REJECTED: differs by 31.0% (limit 5%) |
| slew_fmr_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006018 | 0.006081 | pass | pass |
| slew_img | settle_time_after_slew (s) | 20 | 8.8 | 8.8 | pass | pass |
| slew_img | ape_los_on_target_p9973 (deg) | 0.01 | 0.006371 | 0.006381 | pass | pass |
| slew_img_lqr | settle_time_after_slew (s) | 20 | 0 | 0 | pass | pass |
| slew_img_lqr | ape_los_on_target_p9973 (deg) | 0.01 | 0.004667 | 0.00466 | pass | pass |
| slew_img_smc | settle_time_after_slew (s) | 20 | 0.3 | 0.3 | pass | pass |
| slew_img_smc | ape_los_on_target_p9973 (deg) | 0.01 | 0.009949 | 0.009987 | pass | pass |
| slew_rw_rcs | settle_time_after_slew (s) | 20 | 8.8 | 8.8 | pass | pass |
| slew_rw_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006384 | 0.006406 | pass | pass |
| slew_vscmg | settle_time_after_slew (s) | 20 | 8.8 | 8.6 | pass | pass |
| slew_vscmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.007263 | 0.007265 | pass | pass |
| sun_acq_rotor_img | sun_acquisition_time (min) | 95 | 2.208 | 2.208 | pass | pass |
| sun_fine_img | sun_angle_p95 (deg) | 5 | 0.006021 | 0.006056 | pass | pass |
| sun_fine_img | power_margin_orbit (W) | 0 | -1.184 | -1.184 | FAIL | FAIL |
| sun_fine_img | power_mean (W) | 6 | 5.026 | 5.026 | pass | pass |
| sun_mtq_ais | sun_angle_last_orbit_p95 (deg) | 20 | 88.39 | 88.71 | FAIL | FAIL |
| sun_mtq_ais | power_margin_last_orbit (W) | 0 | 4.794 | 4.797 | pass | pass |
| sun_mtq_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| sun_spin_ais | sun_spin_entry (min) | 95 | 70.52 | 100.3 | pass | FAIL ⚠ REJECTED: differs by 29.7% (limit 5%) |
| sun_spin_ais | sun_angle_last_orbit (deg) | 20 | 165.2 | 38.37 | FAIL | FAIL REJECTED: differs by 76.8% (limit 5%) |
| sun_spin_ais | spin_rate_error_last_orbit (deg/s) | 0.5 | 1.804 | 0.4316 | FAIL | pass ⚠ REJECTED: differs by 76.1% (limit 5%) |
| sun_spin_ais | sun_spin_share_last_orbit (%) | 90 | 0 | 29.38 | FAIL | FAIL REJECTED: differs by 32.6% (limit 5%) |
| sun_spin_ais | power_mean (W) | 2 | 1.955 | 1.889 | pass | pass |
| target_img | ape_los_p9973 (deg) | 0.01 | 0.01716 | 0.01719 | FAIL | FAIL |
| target_img | ake_los_p9973 (deg) | 0.005 | 0.01695 | 0.01699 | FAIL | FAIL |
| target_img | power_mean (W) | 6 | 5.065 | 5.064 | pass | pass |
| tipoff_ais_intermediate_02 | detumble_time (min) | 284 | 28.87 | 28.76 | pass | pass |
| tipoff_ais_intermediate_02 | ape_los_last_orbit (deg) | 10 | 11.48 | 8.425 | FAIL | pass ⚠ REJECTED: differs by 26.6% (limit 5%) |
| tipoff_ais_intermediate_02 | ake_los_last_orbit (deg) | 5 | 0.9775 | 1.079 | pass | pass |
| tipoff_ais_intermediate_02 | power_margin_last_orbit (W) | 0 | 5.398 | 4.936 | pass | pass REJECTED: differs by 8.6% (limit 5%) |
| tipoff_ais_intermediate_10 | detumble_time (min) | 284 | 71.39 | 57.52 | pass | pass |
| tipoff_ais_intermediate_10 | ape_los_last_orbit (deg) | 10 | 11.68 | 9.845 | FAIL | pass ⚠ REJECTED: differs by 15.7% (limit 5%) |
| tipoff_ais_intermediate_10 | ake_los_last_orbit (deg) | 5 | 0.9671 | 1.213 | pass | pass |
| tipoff_ais_intermediate_10 | power_margin_last_orbit (W) | 0 | 5.354 | 5.096 | pass | pass |
| tipoff_ais_intermediate_20 | detumble_time (min) | 284 | 78.24 | 78.01 | pass | pass |
| tipoff_ais_intermediate_20 | ape_los_last_orbit (deg) | 10 | 14.3 | 12.48 | FAIL | FAIL REJECTED: differs by 12.7% (limit 5%) |
| tipoff_ais_intermediate_20 | ake_los_last_orbit (deg) | 5 | 1.201 | 0.9427 | pass | pass REJECTED: differs by 5.2% (limit 5%) |
| tipoff_ais_intermediate_20 | power_margin_last_orbit (W) | 0 | 4.975 | 5.101 | pass | pass |
| tipoff_ais_intermediate_30 | detumble_time (min) | 284 | 90.06 | 88.56 | pass | pass |
| tipoff_ais_intermediate_30 | ape_los_last_orbit (deg) | 10 | 9.095 | 11.06 | pass | FAIL ⚠ REJECTED: differs by 17.8% (limit 5%) |
| tipoff_ais_intermediate_30 | ake_los_last_orbit (deg) | 5 | 1.087 | 0.9827 | pass | pass |
| tipoff_ais_intermediate_30 | power_margin_last_orbit (W) | 0 | 5.377 | 5.396 | pass | pass |
| tipoff_ais_major_02 | detumble_time (min) | 284 | 20.76 | 20.52 | pass | pass |
| tipoff_ais_major_02 | ape_los_last_orbit (deg) | 10 | 9.557 | 10.87 | pass | FAIL ⚠ REJECTED: differs by 12.1% (limit 5%) |
| tipoff_ais_major_02 | ake_los_last_orbit (deg) | 5 | 1.174 | 0.8885 | pass | pass REJECTED: differs by 5.7% (limit 5%) |
| tipoff_ais_major_02 | power_margin_last_orbit (W) | 0 | 4.934 | 4.896 | pass | pass |
| tipoff_ais_major_10 | detumble_time (min) | 284 | 80.06 | 62.44 | pass | pass REJECTED: differs by 6.2% (limit 5%) |
| tipoff_ais_major_10 | ape_los_last_orbit (deg) | 10 | 10.85 | 9.502 | FAIL | pass ⚠ REJECTED: differs by 12.4% (limit 5%) |
| tipoff_ais_major_10 | ake_los_last_orbit (deg) | 5 | 1.283 | 1.175 | pass | pass |
| tipoff_ais_major_10 | power_margin_last_orbit (W) | 0 | 5.071 | 5.14 | pass | pass |
| tipoff_ais_major_20 | detumble_time (min) | 284 | 72.57 | 69.19 | pass | pass |
| tipoff_ais_major_20 | ape_los_last_orbit (deg) | 10 | 10.1 | 10.68 | FAIL | FAIL REJECTED: differs by 5.4% (limit 5%) |
| tipoff_ais_major_20 | ake_los_last_orbit (deg) | 5 | 1.227 | 1.276 | pass | pass |
| tipoff_ais_major_20 | power_margin_last_orbit (W) | 0 | 5.079 | 5.06 | pass | pass |
| tipoff_ais_major_30 | detumble_time (min) | 284 | 96.19 | 95.29 | pass | pass |
| tipoff_ais_major_30 | ape_los_last_orbit (deg) | 10 | 10.61 | 10.53 | FAIL | FAIL |
| tipoff_ais_major_30 | ake_los_last_orbit (deg) | 5 | 1.265 | 1.011 | pass | pass REJECTED: differs by 5.1% (limit 5%) |
| tipoff_ais_major_30 | power_margin_last_orbit (W) | 0 | 5.099 | 5.441 | pass | pass REJECTED: differs by 6.3% (limit 5%) |
| tipoff_ais_minor_02 | detumble_time (min) | 284 | 2.523 | 2.49 | pass | pass |
| tipoff_ais_minor_02 | ape_los_last_orbit (deg) | 10 | 12.13 | 11.63 | FAIL | FAIL |
| tipoff_ais_minor_02 | ake_los_last_orbit (deg) | 5 | 0.8541 | 0.8621 | pass | pass |
| tipoff_ais_minor_02 | power_margin_last_orbit (W) | 0 | 5.262 | 5.146 | pass | pass |
| tipoff_ais_minor_10 | detumble_time (min) | 284 | 9.39 | 9.357 | pass | pass |
| tipoff_ais_minor_10 | ape_los_last_orbit (deg) | 10 | 12.62 | 10.95 | FAIL | FAIL REJECTED: differs by 13.2% (limit 5%) |
| tipoff_ais_minor_10 | ake_los_last_orbit (deg) | 5 | 0.928 | 0.8794 | pass | pass |
| tipoff_ais_minor_10 | power_margin_last_orbit (W) | 0 | 5.096 | 4.992 | pass | pass |
| tipoff_ais_minor_20 | detumble_time (min) | 284 | 8.107 | 8.223 | pass | pass |
| tipoff_ais_minor_20 | ape_los_last_orbit (deg) | 10 | 10.83 | 11.96 | FAIL | FAIL REJECTED: differs by 9.4% (limit 5%) |
| tipoff_ais_minor_20 | ake_los_last_orbit (deg) | 5 | 0.9189 | 0.8571 | pass | pass |
| tipoff_ais_minor_20 | power_margin_last_orbit (W) | 0 | 5.072 | 5.184 | pass | pass |
| tipoff_ais_minor_30 | detumble_time (min) | 284 | 22.71 | 18.96 | pass | pass |
| tipoff_ais_minor_30 | ape_los_last_orbit (deg) | 10 | 12.54 | 10.19 | FAIL | FAIL REJECTED: differs by 18.7% (limit 5%) |
| tipoff_ais_minor_30 | ake_los_last_orbit (deg) | 5 | 0.9299 | 1.012 | pass | pass |
| tipoff_ais_minor_30 | power_margin_last_orbit (W) | 0 | 5.083 | 5.402 | pass | pass REJECTED: differs by 5.9% (limit 5%) |
| tipoff_img_intermediate_02 | detumble_time (min) | 284 | 20.54 | 20.52 | pass | pass |
| tipoff_img_intermediate_02 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005397 | 0.005317 | pass | pass |
| tipoff_img_intermediate_02 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_intermediate_10 | detumble_time (min) | 284 | 50.73 | 50.01 | pass | pass |
| tipoff_img_intermediate_10 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005389 | 0.005322 | pass | pass |
| tipoff_img_intermediate_10 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_intermediate_20 | detumble_time (min) | 284 | 71.88 | 72.71 | pass | pass |
| tipoff_img_intermediate_20 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005364 | 0.005313 | pass | pass |
| tipoff_img_intermediate_20 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_intermediate_30 | detumble_time (min) | 284 | 82.83 | 81.59 | pass | pass |
| tipoff_img_intermediate_30 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005375 | 0.005317 | pass | pass |
| tipoff_img_intermediate_30 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_major_02 | detumble_time (min) | 284 | 20.98 | 20.46 | pass | pass |
| tipoff_img_major_02 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005372 | 0.005308 | pass | pass |
| tipoff_img_major_02 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_major_10 | detumble_time (min) | 284 | 50.26 | 50.88 | pass | pass |
| tipoff_img_major_10 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005367 | 0.00532 | pass | pass |
| tipoff_img_major_10 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_major_20 | detumble_time (min) | 284 | 70.12 | 68.11 | pass | pass |
| tipoff_img_major_20 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005373 | 0.00531 | pass | pass |
| tipoff_img_major_20 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_major_30 | detumble_time (min) | 284 | 77.29 | 76.12 | pass | pass |
| tipoff_img_major_30 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005379 | 0.005318 | pass | pass |
| tipoff_img_major_30 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_minor_02 | detumble_time (min) | 284 | 9.292 | 8.725 | pass | pass |
| tipoff_img_minor_02 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005376 | 0.005303 | pass | pass |
| tipoff_img_minor_02 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_minor_10 | detumble_time (min) | 284 | 16.73 | 16.23 | pass | pass |
| tipoff_img_minor_10 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.00539 | 0.005307 | pass | pass |
| tipoff_img_minor_10 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_minor_20 | detumble_time (min) | 284 | 21.04 | 20.49 | pass | pass |
| tipoff_img_minor_20 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005369 | 0.005313 | pass | pass |
| tipoff_img_minor_20 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_minor_30 | detumble_time (min) | 284 | 29.32 | 29.32 | pass | pass |
| tipoff_img_minor_30 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005378 | 0.005308 | pass | pass |
| tipoff_img_minor_30 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
