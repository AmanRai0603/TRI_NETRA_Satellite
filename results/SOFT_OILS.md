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

**Verdict agreement SILS vs soft OILS: 328 of 344 judged metrics** over 124 scenarios.
**Accepted at the TEST_BENCH_PLAN section 5 tolerance** (difference <= 5%; a flipped verdict only within 5% of the requirement): 300 of 344.

## OBC timing budget

| scenario | period [ms] | instructions mean / max | exec max [ms] | latency mean / max [ms] | CPU load mean / max | overruns | deadline margin min [ms] |
|---|---:|---:|---:|---:|---:|---:|---:|
| agile_slew_cmg | 100 | 5.656e+05 / 1.864e+06 | 13.87 | 5.803 / 15.46 | 4.2 % / 13.9 % | 0 | 84.54 |
| agile_slew_fmr_rcs | 100 | 6.096e+05 / 1.909e+06 | 14.2 | 5.61 / 15.28 | 4.5 % / 14.2 % | 0 | 84.72 |
| agile_slew_img | 100 | 6.01e+05 / 1.907e+06 | 14.19 | 5.416 / 15.13 | 4.5 % / 14.2 % | 0 | 84.87 |
| agile_slew_rw_rcs | 100 | 6.131e+05 / 1.914e+06 | 14.24 | 5.636 / 15.32 | 4.6 % / 14.2 % | 0 | 84.68 |
| agile_slew_vscmg | 100 | 5.791e+05 / 1.882e+06 | 14 | 5.903 / 15.59 | 4.3 % / 14.0 % | 0 | 84.41 |
| detumble_ais | 200 | 3.244e+05 / 1.277e+06 | 9.5 | 2.968 / 10.05 | 1.2 % / 4.7 % | 0 | 189.9 |
| detumble_ais_bangbang | 200 | 3.228e+05 / 1.277e+06 | 9.504 | 2.956 / 10.06 | 1.2 % / 4.8 % | 0 | 189.9 |
| detumble_ais_mag | 200 | 3.24e+05 / 1.277e+06 | 9.501 | 2.964 / 10.06 | 1.2 % / 4.8 % | 0 | 189.9 |
| detumble_img | 100 | 2.205e+05 / 1.308e+06 | 9.73 | 2.584 / 10.67 | 1.6 % / 9.7 % | 0 | 89.33 |
| detumble_rcs | 100 | 2.204e+05 / 1.32e+06 | 9.821 | 2.714 / 10.9 | 1.6 % / 9.8 % | 0 | 89.1 |
| env_activity_high_ais | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_activity_high_img | 100 | 6.001e+05 / 1.911e+06 | 14.22 | 5.409 / 15.16 | 4.5 % / 14.2 % | 0 | 84.84 |
| env_activity_low_ais | 200 | 4.309e+05 / 1.466e+06 | 10.9 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_activity_low_img | 100 | 6.001e+05 / 1.912e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| env_activity_moderate_ais | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_activity_moderate_img | 100 | 6.001e+05 / 1.912e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| env_beta_max_ais | 200 | 4.375e+05 / 1.464e+06 | 10.89 | 3.809 / 11.45 | 1.6 % / 5.4 % | 0 | 188.6 |
| env_beta_max_img | 100 | 5.988e+05 / 1.908e+06 | 14.2 | 5.399 / 15.14 | 4.5 % / 14.2 % | 0 | 84.86 |
| env_beta_min_ais | 200 | 4.277e+05 / 1.45e+06 | 10.79 | 3.736 / 11.34 | 1.6 % / 5.4 % | 0 | 188.7 |
| env_beta_min_img | 100 | 5.991e+05 / 1.893e+06 | 14.09 | 5.402 / 15.03 | 4.5 % / 14.1 % | 0 | 84.97 |
| env_season_ais_dec | 200 | 4.281e+05 / 1.45e+06 | 10.79 | 3.739 / 11.35 | 1.6 % / 5.4 % | 0 | 188.7 |
| env_season_ais_jun | 200 | 4.364e+05 / 1.467e+06 | 10.91 | 3.801 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_season_ais_mar | 200 | 4.314e+05 / 1.438e+06 | 10.7 | 3.764 / 11.25 | 1.6 % / 5.3 % | 0 | 188.7 |
| env_season_ais_sep | 200 | 4.371e+05 / 1.461e+06 | 10.87 | 3.807 / 11.42 | 1.6 % / 5.4 % | 0 | 188.6 |
| env_season_img_dec | 100 | 5.984e+05 / 1.895e+06 | 14.1 | 5.396 / 15.05 | 4.5 % / 14.1 % | 0 | 84.95 |
| env_season_img_jun | 100 | 5.982e+05 / 1.906e+06 | 14.19 | 5.395 / 15.13 | 4.5 % / 14.2 % | 0 | 84.87 |
| env_season_img_mar | 100 | 5.925e+05 / 1.884e+06 | 14.02 | 5.352 / 14.96 | 4.4 % / 14.0 % | 0 | 85.04 |
| env_season_img_sep | 100 | 6.001e+05 / 1.911e+06 | 14.22 | 5.409 / 15.16 | 4.5 % / 14.2 % | 0 | 84.84 |
| fault_bus_coils_brownout | 100 | 5.758e+05 / 1.898e+06 | 14.13 | 5.228 / 15.07 | 4.3 % / 14.1 % | 0 | 84.93 |
| fault_bus_coils_nack | 100 | 5.758e+05 / 1.895e+06 | 14.1 | 5.228 / 15.04 | 4.3 % / 14.1 % | 0 | 84.96 |
| fault_bus_coils_stuck | 100 | 5.758e+05 / 1.899e+06 | 14.13 | 5.228 / 15.07 | 4.3 % / 14.1 % | 0 | 84.93 |
| fault_bus_gnss_brownout | 100 | 5.55e+05 / 1.896e+06 | 14.11 | 5.074 / 15.05 | 4.1 % / 14.1 % | 0 | 84.95 |
| fault_bus_gnss_crc | 100 | 5.395e+05 / 1.683e+06 | 12.52 | 4.958 / 13.47 | 4.0 % / 12.5 % | 0 | 86.53 |
| fault_bus_gnss_nack | 100 | 5.391e+05 / 1.683e+06 | 12.52 | 4.955 / 13.47 | 4.0 % / 12.5 % | 0 | 86.53 |
| fault_bus_gnss_stuck | 100 | 5.126e+05 / 1.686e+06 | 12.54 | 4.758 / 13.49 | 3.8 % / 12.5 % | 0 | 86.51 |
| fault_bus_gyro_brownout | 100 | 3.725e+05 / 1.904e+06 | 14.17 | 3.66 / 15.01 | 2.8 % / 14.2 % | 0 | 84.99 |
| fault_bus_gyro_delay | 100 | 5.758e+05 / 1.898e+06 | 14.12 | 61.23 / 75.07 | 4.3 % / 14.1 % | 0 | 24.93 |
| fault_bus_gyro_nack | 100 | 3.721e+05 / 1.904e+06 | 14.17 | 3.615 / 15.01 | 2.8 % / 14.2 % | 0 | 84.99 |
| fault_bus_gyro_stuck | 100 | 3.733e+05 / 1.897e+06 | 14.11 | 3.722 / 15.06 | 2.8 % / 14.1 % | 0 | 84.94 |
| fault_bus_mag_brownout | 100 | 3.601e+05 / 1.89e+06 | 14.07 | 3.503 / 14.78 | 2.7 % / 14.1 % | 0 | 85.22 |
| fault_bus_mag_nack | 100 | 3.57e+05 / 1.89e+06 | 14.07 | 3.39 / 14.78 | 2.7 % / 14.1 % | 0 | 85.22 |
| fault_bus_mag_stuck | 100 | 5.758e+05 / 1.896e+06 | 14.11 | 5.229 / 15.05 | 4.3 % / 14.1 % | 0 | 84.95 |
| fault_bus_mex_brownout | 100 | 5.309e+05 / 1.885e+06 | 14.03 | 4.894 / 14.97 | 4.0 % / 14.0 % | 0 | 85.03 |
| fault_bus_mex_can_error | 100 | 5.332e+05 / 1.864e+06 | 13.87 | 4.547 / 14.42 | 4.0 % / 13.9 % | 0 | 85.58 |
| fault_bus_mex_nack | 100 | 5.332e+05 / 1.864e+06 | 13.87 | 4.547 / 14.42 | 4.0 % / 13.9 % | 0 | 85.58 |
| fault_bus_mex_stuck | 100 | 5.339e+05 / 1.867e+06 | 13.89 | 4.916 / 14.84 | 4.0 % / 13.9 % | 0 | 85.16 |
| fault_bus_st_brownout | 100 | 4.906e+05 / 1.897e+06 | 14.11 | 4.595 / 15.06 | 3.7 % / 14.1 % | 0 | 84.94 |
| fault_bus_st_crc | 100 | 4.116e+05 / 1.683e+06 | 12.52 | 4.007 / 13.47 | 3.1 % / 12.5 % | 0 | 86.53 |
| fault_bus_st_nack | 100 | 4.094e+05 / 1.683e+06 | 12.52 | 3.99 / 13.47 | 3.0 % / 12.5 % | 0 | 86.53 |
| fault_bus_st_stuck | 100 | 4.624e+05 / 1.683e+06 | 12.52 | 4.384 / 13.47 | 3.4 % / 12.5 % | 0 | 86.53 |
| fault_bus_sun_brownout | 100 | 5.748e+05 / 1.898e+06 | 14.12 | 5.101 / 15.07 | 4.3 % / 14.1 % | 0 | 84.93 |
| fault_bus_sun_nack | 100 | 5.74e+05 / 1.891e+06 | 14.07 | 5.005 / 14.79 | 4.3 % / 14.1 % | 0 | 85.21 |
| fault_bus_sun_stuck | 100 | 5.758e+05 / 1.895e+06 | 14.1 | 5.228 / 15.04 | 4.3 % / 14.1 % | 0 | 84.96 |
| fault_clock_jitter_1us | 100 | 6.155e+05 / 1.906e+06 | 14.18 | 5.523 / 15.13 | 4.6 % / 14.2 % | 0 | 84.87 |
| fault_clock_jitter_5ms | 100 | 6.155e+05 / 1.905e+06 | 14.17 | 5.523 / 15.11 | 4.6 % / 14.2 % | 0 | 84.89 |
| fault_clock_step_back | 200 | 4.317e+05 / 1.466e+06 | 10.91 | 3.766 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_clock_step_fwd | 200 | 4.317e+05 / 1.466e+06 | 10.91 | 3.766 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_coil_ais | 200 | 3.244e+05 / 1.277e+06 | 9.5 | 2.968 / 10.05 | 1.2 % / 4.7 % | 0 | 189.9 |
| fault_fsw_reset_day30 | 200 | 4.308e+05 / 1.465e+06 | 10.9 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_gimbal_cmg | 100 | 5.607e+05 / 1.872e+06 | 13.93 | 5.766 / 15.52 | 4.2 % / 13.9 % | 0 | 84.48 |
| fault_gps_img | 100 | 5.877e+05 / 1.912e+06 | 14.23 | 5.317 / 15.17 | 4.4 % / 14.2 % | 0 | 84.83 |
| fault_gyro_ais | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_gyro_silent | 100 | 3.074e+05 / 1.905e+06 | 14.18 | 3.231 / 15.12 | 2.3 % / 14.2 % | 0 | 84.88 |
| fault_st_blind | 100 | 4.368e+05 / 1.905e+06 | 14.18 | 4.194 / 15.12 | 3.2 % / 14.2 % | 0 | 84.88 |
| fault_st_img | 100 | 5.366e+05 / 1.905e+06 | 14.18 | 4.936 / 15.12 | 4.0 % / 14.2 % | 0 | 84.88 |
| fault_valve_rcs | 100 | 6.096e+05 / 1.923e+06 | 14.31 | 5.61 / 15.38 | 4.5 % / 14.3 % | 0 | 84.62 |
| fault_wheel_img | 100 | 5.832e+05 / 1.905e+06 | 14.18 | 5.283 / 15.12 | 4.3 % / 14.2 % | 0 | 84.88 |
| fine_hold_cmg | 100 | 5.609e+05 / 1.874e+06 | 13.94 | 5.767 / 15.54 | 4.2 % / 13.9 % | 0 | 84.46 |
| fine_hold_fmr | 100 | 6.001e+05 / 1.912e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| fine_hold_fmr_rcs | 100 | 6.046e+05 / 1.915e+06 | 14.25 | 5.572 / 15.33 | 4.5 % / 14.3 % | 0 | 84.67 |
| fine_hold_img | 100 | 6.001e+05 / 1.912e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| fine_hold_img_lqr | 100 | 6.002e+05 / 1.913e+06 | 14.23 | 5.409 / 15.18 | 4.5 % / 14.2 % | 0 | 84.82 |
| fine_hold_img_smc | 100 | 6.031e+05 / 1.915e+06 | 14.25 | 5.432 / 15.19 | 4.5 % / 14.2 % | 0 | 84.81 |
| fine_hold_rw_rcs | 100 | 6.09e+05 / 1.922e+06 | 14.3 | 5.605 / 15.37 | 4.5 % / 14.3 % | 0 | 84.63 |
| fine_hold_vscmg | 100 | 5.821e+05 / 1.893e+06 | 14.08 | 5.925 / 15.68 | 4.3 % / 14.1 % | 0 | 84.32 |
| leop_ais | 200 | 4.27e+05 / 1.468e+06 | 10.93 | 3.731 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| leop_img | 100 | 5.849e+05 / 1.917e+06 | 14.27 | 5.296 / 15.21 | 4.4 % / 14.3 % | 0 | 84.79 |
| mission_ais | 200 | 4.201e+05 / 1.468e+06 | 10.93 | 3.68 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| mission_cmg | 100 | 4.908e+05 / 1.874e+06 | 13.94 | 5.246 / 15.54 | 3.7 % / 13.9 % | 0 | 84.46 |
| mission_fmr | 100 | 5.208e+05 / 1.915e+06 | 14.25 | 4.819 / 15.19 | 3.9 % / 14.2 % | 0 | 84.81 |
| mission_fmr_rcs | 100 | 5.251e+05 / 1.918e+06 | 14.27 | 4.981 / 15.35 | 3.9 % / 14.3 % | 0 | 84.65 |
| mission_img | 100 | 5.322e+05 / 1.913e+06 | 14.24 | 4.904 / 15.18 | 4.0 % / 14.2 % | 0 | 84.82 |
| mission_rw_rcs | 100 | 5.397e+05 / 1.924e+06 | 14.31 | 5.09 / 15.39 | 4.0 % / 14.3 % | 0 | 84.61 |
| mission_vscmg | 100 | 5.085e+05 / 1.896e+06 | 14.11 | 5.377 / 15.7 | 3.8 % / 14.1 % | 0 | 84.3 |
| nadir_hold_ais | 200 | 4.309e+05 / 1.466e+06 | 10.91 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| nadir_hold_ais_css | 200 | 4.308e+05 / 1.465e+06 | 10.9 | 3.759 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| safe_mode_ais | 200 | 4.21e+05 / 1.466e+06 | 10.91 | 3.686 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| slew_cmg | 100 | 5.647e+05 / 1.862e+06 | 13.86 | 5.796 / 15.45 | 4.2 % / 13.9 % | 0 | 84.55 |
| slew_fmr | 100 | 6.035e+05 / 1.903e+06 | 14.16 | 5.435 / 15.1 | 4.5 % / 14.2 % | 0 | 84.9 |
| slew_fmr_rcs | 100 | 6.08e+05 / 1.909e+06 | 14.21 | 5.598 / 15.28 | 4.5 % / 14.2 % | 0 | 84.72 |
| slew_img | 100 | 6.046e+05 / 1.904e+06 | 14.17 | 5.442 / 15.11 | 4.5 % / 14.2 % | 0 | 84.89 |
| slew_img_lqr | 100 | 6.033e+05 / 1.903e+06 | 14.16 | 5.433 / 15.1 | 4.5 % / 14.2 % | 0 | 84.9 |
| slew_img_smc | 100 | 6.08e+05 / 1.905e+06 | 14.18 | 5.468 / 15.12 | 4.5 % / 14.2 % | 0 | 84.88 |
| slew_rw_rcs | 100 | 6.108e+05 / 1.913e+06 | 14.23 | 5.619 / 15.31 | 4.5 % / 14.2 % | 0 | 84.69 |
| slew_vscmg | 100 | 5.86e+05 / 1.884e+06 | 14.02 | 5.954 / 15.61 | 4.4 % / 14.0 % | 0 | 84.39 |
| sun_acq_rotor_img | 100 | 5.032e+05 / 1.878e+06 | 13.97 | 4.688 / 14.92 | 3.7 % / 14.0 % | 0 | 85.08 |
| sun_fine_img | 100 | 5.827e+05 / 1.927e+06 | 14.34 | 5.28 / 15.28 | 4.3 % / 14.3 % | 0 | 84.72 |
| sun_mtq_ais | 200 | 4.352e+05 / 1.466e+06 | 10.91 | 3.792 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| sun_spin_ais | 200 | 3.262e+05 / 1.286e+06 | 9.57 | 2.981 / 10.12 | 1.2 % / 4.8 % | 0 | 189.9 |
| target_img | 100 | 6.071e+05 / 1.919e+06 | 14.27 | 5.461 / 15.22 | 4.5 % / 14.3 % | 0 | 84.78 |
| tipoff_ais_intermediate_02 | 200 | 4.226e+05 / 1.469e+06 | 10.93 | 3.698 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_intermediate_10 | 200 | 4.169e+05 / 1.468e+06 | 10.92 | 3.656 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_intermediate_20 | 200 | 4.114e+05 / 1.469e+06 | 10.93 | 3.615 / 11.49 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_intermediate_30 | 200 | 4.088e+05 / 1.468e+06 | 10.92 | 3.596 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_major_02 | 200 | 4.222e+05 / 1.469e+06 | 10.93 | 3.695 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_major_10 | 200 | 4.162e+05 / 1.469e+06 | 10.93 | 3.651 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_major_20 | 200 | 4.101e+05 / 1.468e+06 | 10.92 | 3.606 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_major_30 | 200 | 4.033e+05 / 1.468e+06 | 10.92 | 3.555 / 11.48 | 1.5 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_minor_02 | 200 | 4.3e+05 / 1.468e+06 | 10.92 | 3.753 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_minor_10 | 200 | 4.284e+05 / 1.468e+06 | 10.93 | 3.741 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_minor_20 | 200 | 4.286e+05 / 1.468e+06 | 10.92 | 3.743 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_ais_minor_30 | 200 | 4.245e+05 / 1.468e+06 | 10.92 | 3.712 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| tipoff_img_intermediate_02 | 100 | 5.739e+05 / 1.914e+06 | 14.24 | 5.214 / 15.18 | 4.3 % / 14.2 % | 0 | 84.82 |
| tipoff_img_intermediate_10 | 100 | 5.331e+05 / 1.916e+06 | 14.25 | 4.91 / 15.2 | 4.0 % / 14.3 % | 0 | 84.8 |
| tipoff_img_intermediate_20 | 100 | 5.019e+05 / 1.913e+06 | 14.23 | 4.678 / 15.18 | 3.7 % / 14.2 % | 0 | 84.82 |
| tipoff_img_intermediate_30 | 100 | 4.89e+05 / 1.916e+06 | 14.26 | 4.583 / 15.2 | 3.6 % / 14.3 % | 0 | 84.8 |
| tipoff_img_major_02 | 100 | 5.745e+05 / 1.912e+06 | 14.23 | 5.218 / 15.17 | 4.3 % / 14.2 % | 0 | 84.83 |
| tipoff_img_major_10 | 100 | 5.312e+05 / 1.914e+06 | 14.24 | 4.897 / 15.18 | 4.0 % / 14.2 % | 0 | 84.82 |
| tipoff_img_major_20 | 100 | 5.069e+05 / 1.912e+06 | 14.23 | 4.716 / 15.17 | 3.8 % / 14.2 % | 0 | 84.83 |
| tipoff_img_major_30 | 100 | 4.966e+05 / 1.914e+06 | 14.24 | 4.639 / 15.19 | 3.7 % / 14.2 % | 0 | 84.81 |
| tipoff_img_minor_02 | 100 | 5.906e+05 / 1.913e+06 | 14.24 | 5.338 / 15.18 | 4.4 % / 14.2 % | 0 | 84.82 |
| tipoff_img_minor_10 | 100 | 5.8e+05 / 1.914e+06 | 14.24 | 5.259 / 15.19 | 4.3 % / 14.2 % | 0 | 84.81 |
| tipoff_img_minor_20 | 100 | 5.75e+05 / 1.913e+06 | 14.23 | 5.222 / 15.18 | 4.3 % / 14.2 % | 0 | 84.82 |
| tipoff_img_minor_30 | 100 | 5.62e+05 / 1.915e+06 | 14.25 | 5.126 / 15.19 | 4.2 % / 14.3 % | 0 | 84.81 |

## The deadline, judged on the worst case

Each step's worst case: execution at CPI 2.0 (not 1.25), plus 50 us of interrupts that may
preempt it, plus the bus time; the command must land within 50 % of the control period. Both are
judged metrics of every soft-OILS run (`oils_overruns`, `oils_worst_case_margin`). The instruction count includes the HAL's
copies inside the step (on a real OBC those are the bus transfers, timed separately: counted twice, so conservative);
the adcs-link framing outside the step is the simulation's, not the OBC's, and is not counted.

| scenario | deadline [ms] | worst-case margin [ms] | verdict |
|---|---:|---:|---|
| agile_slew_cmg | 50 | 26.17 | pass |
| agile_slew_fmr_rcs | 50 | 26.15 | pass |
| agile_slew_img | 50 | 26.31 | pass |
| agile_slew_rw_rcs | 50 | 26.09 | pass |
| agile_slew_vscmg | 50 | 25.96 | pass |
| detumble_ais | 100 | 84.2 | pass |
| detumble_ais_bangbang | 100 | 84.19 | pass |
| detumble_ais_mag | 100 | 84.19 | pass |
| detumble_img | 50 | 33.44 | pass |
| detumble_rcs | 50 | 33.16 | pass |
| env_activity_high_ais | 100 | 81.94 | pass |
| env_activity_high_img | 50 | 26.26 | pass |
| env_activity_low_ais | 100 | 81.95 | pass |
| env_activity_low_img | 50 | 26.24 | pass |
| env_activity_moderate_ais | 100 | 81.94 | pass |
| env_activity_moderate_img | 50 | 26.24 | pass |
| env_beta_max_ais | 100 | 81.97 | pass |
| env_beta_max_img | 50 | 26.29 | pass |
| env_beta_min_ais | 100 | 82.13 | pass |
| env_beta_min_img | 50 | 26.46 | pass |
| env_season_ais_dec | 100 | 82.13 | pass |
| env_season_ais_jun | 100 | 81.93 | pass |
| env_season_ais_mar | 100 | 82.28 | pass |
| env_season_ais_sep | 100 | 82 | pass |
| env_season_img_dec | 50 | 26.44 | pass |
| env_season_img_jun | 50 | 26.31 | pass |
| env_season_img_mar | 50 | 26.58 | pass |
| env_season_img_sep | 50 | 26.26 | pass |
| fault_bus_coils_brownout | 50 | 26.41 | pass |
| fault_bus_coils_nack | 50 | 26.45 | pass |
| fault_bus_coils_stuck | 50 | 26.4 | pass |
| fault_bus_gnss_brownout | 50 | 26.44 | pass |
| fault_bus_gnss_crc | 50 | 28.97 | pass |
| fault_bus_gnss_nack | 50 | 28.97 | pass |
| fault_bus_gnss_stuck | 50 | 28.94 | pass |
| fault_bus_gyro_brownout | 50 | 26.44 | pass |
| fault_bus_gyro_delay | 50 | -33.59 | FAIL |
| fault_bus_gyro_nack | 50 | 26.44 | pass |
| fault_bus_gyro_stuck | 50 | 26.43 | pass |
| fault_bus_mag_brownout | 50 | 26.73 | pass |
| fault_bus_mag_nack | 50 | 26.73 | pass |
| fault_bus_mag_stuck | 50 | 26.43 | pass |
| fault_bus_mex_brownout | 50 | 26.56 | pass |
| fault_bus_mex_can_error | 50 | 27.21 | pass |
| fault_bus_mex_nack | 50 | 27.21 | pass |
| fault_bus_mex_stuck | 50 | 26.78 | pass |
| fault_bus_st_brownout | 50 | 26.43 | pass |
| fault_bus_st_crc | 50 | 28.97 | pass |
| fault_bus_st_nack | 50 | 28.97 | pass |
| fault_bus_st_stuck | 50 | 28.97 | pass |
| fault_bus_sun_brownout | 50 | 26.41 | pass |
| fault_bus_sun_nack | 50 | 26.72 | pass |
| fault_bus_sun_stuck | 50 | 26.45 | pass |
| fault_clock_jitter_1us | 50 | 26.31 | pass |
| fault_clock_jitter_5ms | 50 | 26.33 | pass |
| fault_clock_step_back | 100 | 81.95 | pass |
| fault_clock_step_fwd | 100 | 81.95 | pass |
| fault_coil_ais | 100 | 84.2 | pass |
| fault_fsw_reset_day30 | 100 | 81.95 | pass |
| fault_gimbal_cmg | 50 | 26.07 | pass |
| fault_gps_img | 50 | 26.24 | pass |
| fault_gyro_ais | 100 | 81.95 | pass |
| fault_gyro_silent | 50 | 26.32 | pass |
| fault_st_blind | 50 | 26.32 | pass |
| fault_st_img | 50 | 26.32 | pass |
| fault_valve_rcs | 50 | 25.98 | pass |
| fault_wheel_img | 50 | 26.32 | pass |
| fine_hold_cmg | 50 | 26.05 | pass |
| fine_hold_fmr | 50 | 26.24 | pass |
| fine_hold_fmr_rcs | 50 | 26.07 | pass |
| fine_hold_img | 50 | 26.24 | pass |
| fine_hold_img_lqr | 50 | 26.23 | pass |
| fine_hold_img_smc | 50 | 26.21 | pass |
| fine_hold_rw_rcs | 50 | 26 | pass |
| fine_hold_vscmg | 50 | 25.82 | pass |
| leop_ais | 100 | 81.91 | pass |
| leop_img | 50 | 26.18 | pass |
| mission_ais | 100 | 81.91 | pass |
| mission_cmg | 50 | 26.05 | pass |
| mission_fmr | 50 | 26.21 | pass |
| mission_fmr_rcs | 50 | 26.04 | pass |
| mission_img | 50 | 26.23 | pass |
| mission_rw_rcs | 50 | 25.97 | pass |
| mission_vscmg | 50 | 25.78 | pass |
| nadir_hold_ais | 100 | 81.95 | pass |
| nadir_hold_ais_css | 100 | 81.95 | pass |
| safe_mode_ais | 100 | 81.95 | pass |
| slew_cmg | 50 | 26.18 | pass |
| slew_fmr | 50 | 26.35 | pass |
| slew_fmr_rcs | 50 | 26.14 | pass |
| slew_img | 50 | 26.34 | pass |
| slew_img_lqr | 50 | 26.35 | pass |
| slew_img_smc | 50 | 26.32 | pass |
| slew_rw_rcs | 50 | 26.1 | pass |
| slew_vscmg | 50 | 25.93 | pass |
| sun_acq_rotor_img | 50 | 26.65 | pass |
| sun_fine_img | 50 | 26.07 | pass |
| sun_mtq_ais | 100 | 81.95 | pass |
| sun_spin_ais | 100 | 84.08 | pass |
| target_img | 50 | 26.17 | pass |
| tipoff_ais_intermediate_02 | 100 | 81.91 | pass |
| tipoff_ais_intermediate_10 | 100 | 81.92 | pass |
| tipoff_ais_intermediate_20 | 100 | 81.91 | pass |
| tipoff_ais_intermediate_30 | 100 | 81.92 | pass |
| tipoff_ais_major_02 | 100 | 81.91 | pass |
| tipoff_ais_major_10 | 100 | 81.91 | pass |
| tipoff_ais_major_20 | 100 | 81.92 | pass |
| tipoff_ais_major_30 | 100 | 81.92 | pass |
| tipoff_ais_minor_02 | 100 | 81.92 | pass |
| tipoff_ais_minor_10 | 100 | 81.91 | pass |
| tipoff_ais_minor_20 | 100 | 81.92 | pass |
| tipoff_ais_minor_30 | 100 | 81.92 | pass |
| tipoff_img_intermediate_02 | 50 | 26.22 | pass |
| tipoff_img_intermediate_10 | 50 | 26.2 | pass |
| tipoff_img_intermediate_20 | 50 | 26.24 | pass |
| tipoff_img_intermediate_30 | 50 | 26.2 | pass |
| tipoff_img_major_02 | 50 | 26.24 | pass |
| tipoff_img_major_10 | 50 | 26.22 | pass |
| tipoff_img_major_20 | 50 | 26.24 | pass |
| tipoff_img_major_30 | 50 | 26.21 | pass |
| tipoff_img_minor_02 | 50 | 26.23 | pass |
| tipoff_img_minor_10 | 50 | 26.22 | pass |
| tipoff_img_minor_20 | 50 | 26.23 | pass |
| tipoff_img_minor_30 | 50 | 26.21 | pass |

## Metrics: SILS vs soft OILS

| scenario | metric | req | SILS | soft OILS | SILS | soft OILS |
|---|---|---:|---:|---:|---|---|
| agile_slew_cmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.00433 | 0.004288 | pass | pass |
| agile_slew_fmr_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006327 | 0.006397 | pass | pass |
| agile_slew_img | ape_los_on_target_p9973 (deg) | 0.01 | 0.006396 | 0.006419 | pass | pass |
| agile_slew_rw_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006217 | 0.006238 | pass | pass |
| agile_slew_vscmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.01462 | 0.00924 | FAIL | pass ⚠ REJECTED: differs by 36.8% (limit 5%) |
| detumble_ais | detumble_time (min) | 284 | 38.16 | 39.32 | pass | pass |
| detumble_ais | power_mean (W) | 2 | 1.522 | 1.522 | pass | pass |
| detumble_ais | power_peak (W) | 1.5 | 2.054 | 2.054 | FAIL | FAIL |
| detumble_ais_bangbang | detumble_time (min) | 284 | 36.92 | 30.19 | pass | pass |
| detumble_ais_bangbang | power_mean (W) | 2 | 1.962 | 1.964 | pass | pass |
| detumble_ais_bangbang | power_peak (W) | 1.5 | 2.217 | 2.217 | FAIL | FAIL |
| detumble_ais_mag | detumble_time (min) | 284 | 41.84 | 36.79 | pass | pass |
| detumble_ais_mag | power_mean (W) | 2 | 1.575 | 1.574 | pass | pass |
| detumble_ais_mag | power_peak (W) | 1.5 | 2.123 | 2.209 | FAIL | FAIL |
| detumble_img | detumble_time (min) | 284 | 47.51 | 47.38 | pass | pass |
| detumble_rcs | detumble_time (min) | 284 | — | — | FAIL | FAIL |
| env_activity_high_ais | ape_los_last_orbit (deg) | 10 | 12.51 | 12.9 | FAIL | FAIL |
| env_activity_high_ais | ake_los_last_orbit (deg) | 5 | 0.9627 | 0.9822 | pass | pass |
| env_activity_high_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_activity_high_ais | power_margin_last_orbit (W) | 0 | 5.417 | 5.473 | pass | pass |
| env_activity_high_img | ape_los_p9973 (deg) | 0.01 | 0.005192 | 0.005207 | pass | pass |
| env_activity_high_img | ake_los_p9973 (deg) | 0.005 | 0.002492 | 0.002494 | pass | pass |
| env_activity_high_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003652 | 0.003713 | pass | pass |
| env_activity_high_img | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| env_activity_high_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_activity_low_ais | ape_los_last_orbit (deg) | 10 | 4.755 | 4.549 | pass | pass |
| env_activity_low_ais | ake_los_last_orbit (deg) | 5 | 1.821 | 1.837 | pass | pass |
| env_activity_low_ais | power_mean (W) | 2 | 1.51 | 1.51 | pass | pass |
| env_activity_low_ais | power_margin_last_orbit (W) | 0 | 4.672 | 4.689 | pass | pass |
| env_activity_low_img | ape_los_p9973 (deg) | 0.01 | 0.00519 | 0.005206 | pass | pass |
| env_activity_low_img | ake_los_p9973 (deg) | 0.005 | 0.002492 | 0.00249 | pass | pass |
| env_activity_low_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003656 | 0.003711 | pass | pass |
| env_activity_low_img | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| env_activity_low_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_activity_moderate_ais | ape_los_last_orbit (deg) | 10 | 9.977 | 14.69 | pass | FAIL ⚠ REJECTED: differs by 32.1% (limit 5%) |
| env_activity_moderate_ais | ake_los_last_orbit (deg) | 5 | 1.529 | 1.534 | pass | pass |
| env_activity_moderate_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_activity_moderate_ais | power_margin_last_orbit (W) | 0 | 5.558 | 5.628 | pass | pass |
| env_activity_moderate_img | ape_los_p9973 (deg) | 0.01 | 0.005192 | 0.005201 | pass | pass |
| env_activity_moderate_img | ake_los_p9973 (deg) | 0.005 | 0.002497 | 0.002493 | pass | pass |
| env_activity_moderate_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003658 | 0.003708 | pass | pass |
| env_activity_moderate_img | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| env_activity_moderate_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_beta_max_ais | ape_los_last_orbit (deg) | 10 | 10.08 | 9.864 | FAIL | pass ⚠ |
| env_beta_max_ais | ake_los_last_orbit (deg) | 5 | 0.8263 | 0.8243 | pass | pass |
| env_beta_max_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_beta_max_ais | power_margin_last_orbit (W) | 0 | 8.599 | 8.641 | pass | pass |
| env_beta_max_img | ape_los_p9973 (deg) | 0.01 | 0.00526 | 0.005268 | pass | pass |
| env_beta_max_img | ake_los_p9973 (deg) | 0.005 | 0.002501 | 0.002502 | pass | pass |
| env_beta_max_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003657 | 0.003689 | pass | pass |
| env_beta_max_img | power_mean (W) | 6 | 5.064 | 5.063 | pass | pass |
| env_beta_max_img | power_margin_last_orbit (W) | 0 | -1.166 | -1.166 | FAIL | FAIL |
| env_beta_min_ais | ape_los_last_orbit (deg) | 10 | 15.24 | 12.01 | FAIL | FAIL REJECTED: differs by 21.2% (limit 5%) |
| env_beta_min_ais | ake_los_last_orbit (deg) | 5 | 1.024 | 1.148 | pass | pass |
| env_beta_min_ais | power_mean (W) | 2 | 1.511 | 1.51 | pass | pass |
| env_beta_min_ais | power_margin_last_orbit (W) | 0 | 5.343 | 5.176 | pass | pass |
| env_beta_min_img | ape_los_p9973 (deg) | 0.01 | 0.00516 | 0.005147 | pass | pass |
| env_beta_min_img | ake_los_p9973 (deg) | 0.005 | 0.002438 | 0.002435 | pass | pass |
| env_beta_min_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003656 | 0.003676 | pass | pass |
| env_beta_min_img | power_mean (W) | 6 | 5.068 | 5.068 | pass | pass |
| env_beta_min_img | power_margin_last_orbit (W) | 0 | -2.059 | -2.059 | FAIL | FAIL |
| env_season_ais_dec | ape_los_last_orbit (deg) | 10 | 8.835 | 9.024 | pass | pass |
| env_season_ais_dec | ake_los_last_orbit (deg) | 5 | 0.9635 | 0.8796 | pass | pass |
| env_season_ais_dec | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_season_ais_dec | power_margin_last_orbit (W) | 0 | 5.552 | 4.327 | pass | pass REJECTED: differs by 22.1% (limit 5%) |
| env_season_ais_jun | ape_los_last_orbit (deg) | 10 | 10.22 | 11.11 | FAIL | FAIL REJECTED: differs by 8.0% (limit 5%) |
| env_season_ais_jun | ake_los_last_orbit (deg) | 5 | 0.93 | 0.8522 | pass | pass |
| env_season_ais_jun | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_season_ais_jun | power_margin_last_orbit (W) | 0 | 8.545 | 7.846 | pass | pass REJECTED: differs by 8.2% (limit 5%) |
| env_season_ais_mar | ape_los_last_orbit (deg) | 10 | 13.01 | 14.07 | FAIL | FAIL REJECTED: differs by 7.6% (limit 5%) |
| env_season_ais_mar | ake_los_last_orbit (deg) | 5 | 0.6855 | 0.7306 | pass | pass |
| env_season_ais_mar | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_season_ais_mar | power_margin_last_orbit (W) | 0 | 8.269 | 8.634 | pass | pass |
| env_season_ais_sep | ape_los_last_orbit (deg) | 10 | 12.96 | 11.6 | FAIL | FAIL REJECTED: differs by 10.5% (limit 5%) |
| env_season_ais_sep | ake_los_last_orbit (deg) | 5 | 1.353 | 0.7568 | pass | pass REJECTED: differs by 11.9% (limit 5%) |
| env_season_ais_sep | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| env_season_ais_sep | power_margin_last_orbit (W) | 0 | 8.002 | 8.811 | pass | pass REJECTED: differs by 9.2% (limit 5%) |
| env_season_img_dec | ape_los_p9973 (deg) | 0.01 | 0.005189 | 0.005182 | pass | pass |
| env_season_img_dec | ake_los_p9973 (deg) | 0.005 | 0.002449 | 0.002445 | pass | pass |
| env_season_img_dec | rate_stability_p9973 (deg/s) | 0.005 | 0.003658 | 0.003694 | pass | pass |
| env_season_img_dec | power_mean (W) | 6 | 5.062 | 5.062 | pass | pass |
| env_season_img_dec | power_margin_last_orbit (W) | 0 | -1.912 | -1.912 | FAIL | FAIL |
| env_season_img_jun | ape_los_p9973 (deg) | 0.01 | 0.005282 | 0.005302 | pass | pass |
| env_season_img_jun | ake_los_p9973 (deg) | 0.005 | 0.002583 | 0.002585 | pass | pass |
| env_season_img_jun | rate_stability_p9973 (deg/s) | 0.005 | 0.003642 | 0.003671 | pass | pass |
| env_season_img_jun | power_mean (W) | 6 | 5.072 | 5.072 | pass | pass |
| env_season_img_jun | power_margin_last_orbit (W) | 0 | -1.291 | -1.291 | FAIL | FAIL |
| env_season_img_mar | ape_los_p9973 (deg) | 0.01 | 0.005282 | 0.005319 | pass | pass |
| env_season_img_mar | ake_los_p9973 (deg) | 0.005 | 0.00263 | 0.002628 | pass | pass |
| env_season_img_mar | rate_stability_p9973 (deg/s) | 0.005 | 0.003664 | 0.003688 | pass | pass |
| env_season_img_mar | power_mean (W) | 6 | 5.062 | 5.062 | pass | pass |
| env_season_img_mar | power_margin_last_orbit (W) | 0 | -1.226 | -1.226 | FAIL | FAIL |
| env_season_img_sep | ape_los_p9973 (deg) | 0.01 | 0.005219 | 0.00523 | pass | pass |
| env_season_img_sep | ake_los_p9973 (deg) | 0.005 | 0.002628 | 0.002627 | pass | pass |
| env_season_img_sep | rate_stability_p9973 (deg/s) | 0.005 | 0.003668 | 0.003704 | pass | pass |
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
| fault_clock_jitter_1us | ape_los_p9973 (deg) | 0.01 | 0.004605 | 0.004581 | pass | pass |
| fault_clock_jitter_1us | ake_los_p9973 (deg) | 0.005 | 0.002219 | 0.00222 | pass | pass |
| fault_clock_jitter_5ms | fine_law_fraction (%) | 99.9 | 100 | 100 | pass | pass |
| fault_clock_jitter_5ms | ape_los_p9973 (deg) | 0.01 | 0.004596 | 0.004595 | pass | pass |
| fault_clock_jitter_5ms | ake_los_p9973 (deg) | 0.005 | 0.002222 | 0.002223 | pass | pass |
| fault_clock_step_back | ake_los_last_orbit (deg) | 5 | 1.231 | 1.302 | pass | pass |
| fault_clock_step_back | date_error_s (s) | 0.001 | 4.47e-06 | 4.47e-06 | pass | pass |
| fault_clock_step_back | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_clock_step_fwd | ake_los_last_orbit (deg) | 5 | 1.231 | 1.302 | pass | pass |
| fault_clock_step_fwd | date_error_s (s) | 0.001 | 1.819e-12 | 1.819e-12 | pass | pass |
| fault_clock_step_fwd | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_coil_ais | detumble_time (min) | 284 | 79.62 | 80.81 | pass | pass |
| fault_coil_ais | power_mean (W) | 2 | 1.519 | 1.518 | pass | pass |
| fault_coil_ais | power_peak (W) | 1.5 | 2.054 | 2.054 | FAIL | FAIL |
| fault_fsw_reset_day30 | ake_los_last_orbit (deg) | 5 | 1.186 | 1.146 | pass | pass |
| fault_fsw_reset_day30 | date_error_s (s) | 0.001 | 4.471e-06 | 4.471e-06 | pass | pass |
| fault_fsw_reset_day30 | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_gimbal_cmg | ape_los_p9973 (deg) | 0.01 | 0.004768 | 0.004794 | pass | pass |
| fault_gimbal_cmg | ake_los_p9973 (deg) | 0.005 | 0.00278 | 0.002782 | pass | pass |
| fault_gimbal_cmg | rate_stability_p9973 (deg/s) | 0.005 | 0.003306 | 0.003356 | pass | pass |
| fault_gimbal_cmg | power_mean (W) | 6 | 5.11 | 5.11 | pass | pass |
| fault_gps_img | ape_los_p9973 (deg) | 0.01 | 0.009312 | 0.009349 | pass | pass |
| fault_gps_img | ake_los_p9973 (deg) | 0.005 | 0.002778 | 0.002778 | pass | pass |
| fault_gps_img | power_mean (W) | 6 | 5.059 | 5.059 | pass | pass |
| fault_gyro_ais | ape_los_last_orbit (deg) | 10 | 13.15 | 14.81 | FAIL | FAIL REJECTED: differs by 11.2% (limit 5%) |
| fault_gyro_ais | ake_los_last_orbit (deg) | 5 | 1.136 | 1.462 | pass | pass REJECTED: differs by 6.5% (limit 5%) |
| fault_gyro_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| fault_gyro_silent | ake_3ax_max (deg) | 1 | 0.1847 | 0.1909 | pass | pass |
| fault_st_blind | rate_max_blind (deg/s) | 0.2 | 0.09564 | 0.09615 | pass | pass |
| fault_st_img | ape_los_p9973 (deg) | 0.01 | 0.00541 | 0.005425 | pass | pass |
| fault_st_img | ake_los_p9973 (deg) | 0.005 | 0.003041 | 0.003042 | pass | pass |
| fault_st_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003546 | 0.00357 | pass | pass |
| fault_st_img | power_mean (W) | 6 | 5.059 | 5.059 | pass | pass |
| fault_valve_rcs | ape_los_p9973 (deg) | 0.01 | 1.221 | 1.221 | FAIL | FAIL |
| fault_valve_rcs | ake_los_p9973 (deg) | 0.005 | 0.002797 | 0.002808 | pass | pass |
| fault_valve_rcs | power_mean (W) | 6 | 5.013 | 5.013 | pass | pass |
| fault_wheel_img | ape_los_p9973 (deg) | 0.01 | 0.4754 | 0.4463 | FAIL | FAIL REJECTED: differs by 6.1% (limit 5%) |
| fault_wheel_img | ake_los_p9973 (deg) | 0.005 | 0.002739 | 0.002884 | pass | pass |
| fault_wheel_img | rate_stability_p9973 (deg/s) | 0.005 | 0.04224 | 0.03919 | FAIL | FAIL REJECTED: differs by 7.2% (limit 5%) |
| fault_wheel_img | power_mean (W) | 6 | 4.641 | 4.645 | pass | pass |
| fine_hold_cmg | ape_los_p9973 (deg) | 0.01 | 0.003991 | 0.004001 | pass | pass |
| fine_hold_cmg | ake_los_p9973 (deg) | 0.005 | 0.002491 | 0.002491 | pass | pass |
| fine_hold_cmg | rate_stability_p9973 (deg/s) | 0.005 | 0.002686 | 0.002707 | pass | pass |
| fine_hold_cmg | power_mean (W) | 6 | 5.11 | 5.11 | pass | pass |
| fine_hold_fmr | ape_los_p9973 (deg) | 0.01 | 0.00487 | 0.004897 | pass | pass |
| fine_hold_fmr | ake_los_p9973 (deg) | 0.005 | 0.002494 | 0.002492 | pass | pass |
| fine_hold_fmr | rate_stability_p9973 (deg/s) | 0.005 | 0.004971 | 0.005053 | pass | FAIL ⚠ |
| fine_hold_fmr | power_mean (W) | 6 | 3.581 | 3.59 | pass | pass |
| fine_hold_fmr_rcs | ape_los_p9973 (deg) | 0.01 | 0.00487 | 0.004911 | pass | pass |
| fine_hold_fmr_rcs | ake_los_p9973 (deg) | 0.005 | 0.002494 | 0.002499 | pass | pass |
| fine_hold_fmr_rcs | rate_stability_p9973 (deg/s) | 0.005 | 0.004971 | 0.005054 | pass | FAIL ⚠ |
| fine_hold_fmr_rcs | power_mean (W) | 6 | 3.581 | 3.59 | pass | pass |
| fine_hold_img | ape_los_p9973 (deg) | 0.01 | 0.005186 | 0.005195 | pass | pass |
| fine_hold_img | ape_los_eclipse_60s_p9973 (deg) | 0.01 | 0.004542 | 0.004524 | pass | pass |
| fine_hold_img | ake_los_p9973 (deg) | 0.005 | 0.002495 | 0.002492 | pass | pass |
| fine_hold_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003656 | 0.00371 | pass | pass |
| fine_hold_img | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| fine_hold_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| fine_hold_img_lqr | ape_los_p9973 (deg) | 0.01 | 0.004081 | 0.004099 | pass | pass |
| fine_hold_img_lqr | ake_los_p9973 (deg) | 0.005 | 0.002505 | 0.0025 | pass | pass |
| fine_hold_img_lqr | rate_stability_p9973 (deg/s) | 0.005 | 0.006688 | 0.006784 | FAIL | FAIL |
| fine_hold_img_lqr | power_mean (W) | 6 | 5.066 | 5.065 | pass | pass |
| fine_hold_img_smc | ape_los_p9973 (deg) | 0.01 | 0.01084 | 0.0109 | FAIL | FAIL |
| fine_hold_img_smc | ake_los_p9973 (deg) | 0.005 | 0.00251 | 0.002503 | pass | pass |
| fine_hold_img_smc | rate_stability_p9973 (deg/s) | 0.005 | 0.003471 | 0.00351 | pass | pass |
| fine_hold_img_smc | power_mean (W) | 6 | 5.065 | 5.065 | pass | pass |
| fine_hold_rw_rcs | ape_los_p9973 (deg) | 0.01 | 0.005195 | 0.005192 | pass | pass |
| fine_hold_rw_rcs | ake_los_p9973 (deg) | 0.005 | 0.002493 | 0.002495 | pass | pass |
| fine_hold_rw_rcs | rate_stability_p9973 (deg/s) | 0.005 | 0.003643 | 0.003695 | pass | pass |
| fine_hold_rw_rcs | power_mean (W) | 6 | 5.037 | 5.037 | pass | pass |
| fine_hold_vscmg | ape_los_p9973 (deg) | 0.01 | 0.006315 | 0.006353 | pass | pass |
| fine_hold_vscmg | ake_los_p9973 (deg) | 0.005 | 0.002503 | 0.002504 | pass | pass |
| fine_hold_vscmg | rate_stability_p9973 (deg/s) | 0.005 | 0.004645 | 0.004696 | pass | pass |
| fine_hold_vscmg | power_mean (W) | 6 | 5.515 | 5.515 | pass | pass |
| leop_ais | detumble_time (min) | 284 | 38.16 | 39.32 | pass | pass |
| leop_ais | ape_los_last_orbit (deg) | 10 | 8.151 | 12.67 | pass | FAIL ⚠ REJECTED: differs by 35.7% (limit 5%) |
| leop_ais | ake_los_last_orbit (deg) | 5 | 0.8599 | 1.208 | pass | pass REJECTED: differs by 7.0% (limit 5%) |
| leop_ais | power_margin_last_orbit (W) | 0 | 5.443 | 5.605 | pass | pass |
| leop_img | detumble_time (min) | 284 | 49.79 | 50.24 | pass | pass |
| leop_img | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.04759 | 0.0477 | FAIL | FAIL |
| leop_img | power_margin_last_orbit (W) | 0 | -1.792 | -1.792 | FAIL | FAIL |
| mission_ais | detumble_time (min) | 284 | 38.16 | 39.32 | pass | pass |
| mission_ais | ape_los_last_orbit (deg) | 10 | 10.88 | 9.594 | FAIL | pass ⚠ REJECTED: differs by 11.9% (limit 5%) |
| mission_ais | ake_los_last_orbit (deg) | 5 | 0.902 | 1.03 | pass | pass |
| mission_ais | power_margin_last_orbit (W) | 0 | 4.879 | 5.273 | pass | pass REJECTED: differs by 7.5% (limit 5%) |
| mission_cmg | detumble_time (min) | 284 | 57.08 | 57.77 | pass | pass |
| mission_cmg | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004151 | 0.00416 | pass | pass |
| mission_fmr | detumble_time (min) | 284 | 61.38 | 61.14 | pass | pass |
| mission_fmr | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004807 | 0.004753 | pass | pass |
| mission_fmr_rcs | detumble_time (min) | 284 | 61.38 | 61.04 | pass | pass |
| mission_fmr_rcs | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004807 | 0.004787 | pass | pass |
| mission_img | detumble_time (min) | 284 | 49.79 | 50.24 | pass | pass |
| mission_img | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005374 | 0.005317 | pass | pass |
| mission_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| mission_rw_rcs | detumble_time (min) | 284 | 49.89 | 50.24 | pass | pass |
| mission_rw_rcs | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005321 | 0.005297 | pass | pass |
| mission_vscmg | detumble_time (min) | 284 | 57.11 | 57.73 | pass | pass |
| mission_vscmg | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.006763 | 0.006872 | pass | pass |
| nadir_hold_ais | ape_los_last_orbit (deg) | 10 | 10.8 | 9.932 | FAIL | pass ⚠ REJECTED: differs by 8.0% (limit 5%) |
| nadir_hold_ais | ake_los_last_orbit (deg) | 5 | 1.135 | 1.147 | pass | pass |
| nadir_hold_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| nadir_hold_ais | power_margin_last_orbit (W) | 0 | 5.089 | 5.215 | pass | pass |
| nadir_hold_ais_css | ape_los_last_orbit (deg) | 10 | 10.15 | 15.71 | FAIL | FAIL REJECTED: differs by 35.4% (limit 5%) |
| nadir_hold_ais_css | ake_los_last_orbit (deg) | 5 | 1.605 | 1.099 | pass | pass REJECTED: differs by 10.1% (limit 5%) |
| nadir_hold_ais_css | power_mean (W) | 2 | 1.231 | 1.231 | pass | pass |
| safe_mode_ais | ape_los_last_orbit (deg) | 10 | 13.87 | 13.46 | FAIL | FAIL |
| slew_cmg | settle_time_after_slew (s) | 20 | 5.3 | 5.3 | pass | pass |
| slew_cmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.003641 | 0.003635 | pass | pass |
| slew_fmr | settle_time_after_slew (s) | 20 | 3.9 | 10.1 | pass | pass REJECTED: differs by 31.0% (limit 5%) |
| slew_fmr | ape_los_on_target_p9973 (deg) | 0.01 | 0.006007 | 0.006104 | pass | pass |
| slew_fmr_rcs | settle_time_after_slew (s) | 20 | 3.9 | 10.1 | pass | pass REJECTED: differs by 31.0% (limit 5%) |
| slew_fmr_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006007 | 0.006082 | pass | pass |
| slew_img | settle_time_after_slew (s) | 20 | 8.8 | 8.8 | pass | pass |
| slew_img | ape_los_on_target_p9973 (deg) | 0.01 | 0.006367 | 0.006401 | pass | pass |
| slew_img_lqr | settle_time_after_slew (s) | 20 | 0 | 0 | pass | pass |
| slew_img_lqr | ape_los_on_target_p9973 (deg) | 0.01 | 0.004667 | 0.004664 | pass | pass |
| slew_img_smc | settle_time_after_slew (s) | 20 | 0.3 | 0.3 | pass | pass |
| slew_img_smc | ape_los_on_target_p9973 (deg) | 0.01 | 0.009969 | 0.009983 | pass | pass |
| slew_rw_rcs | settle_time_after_slew (s) | 20 | 8.8 | 8.8 | pass | pass |
| slew_rw_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006363 | 0.006404 | pass | pass |
| slew_vscmg | settle_time_after_slew (s) | 20 | 8.8 | 8.6 | pass | pass |
| slew_vscmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.007215 | 0.007277 | pass | pass |
| sun_acq_rotor_img | sun_acquisition_time (min) | 95 | 2.208 | 2.208 | pass | pass |
| sun_fine_img | sun_angle_p95 (deg) | 5 | 0.006019 | 0.006056 | pass | pass |
| sun_fine_img | power_margin_orbit (W) | 0 | -1.184 | -1.184 | FAIL | FAIL |
| sun_fine_img | power_mean (W) | 6 | 5.026 | 5.026 | pass | pass |
| sun_mtq_ais | sun_angle_last_orbit_p95 (deg) | 20 | 88.4 | 88.71 | FAIL | FAIL |
| sun_mtq_ais | power_margin_last_orbit (W) | 0 | 4.794 | 4.797 | pass | pass |
| sun_mtq_ais | power_mean (W) | 2 | 1.511 | 1.511 | pass | pass |
| sun_spin_ais | sun_spin_entry (min) | 95 | 70.52 | 98.17 | pass | FAIL ⚠ REJECTED: differs by 28.2% (limit 5%) |
| sun_spin_ais | sun_angle_last_orbit (deg) | 20 | 40.46 | 10.17 | FAIL | pass ⚠ REJECTED: differs by 74.9% (limit 5%) |
| sun_spin_ais | spin_rate_error_last_orbit (deg/s) | 0.5 | 0.8976 | 0.1019 | FAIL | pass ⚠ REJECTED: differs by 88.6% (limit 5%) |
| sun_spin_ais | sun_spin_share_last_orbit (%) | 90 | 19.41 | 69.66 | FAIL | FAIL REJECTED: differs by 55.8% (limit 5%) |
| sun_spin_ais | power_mean (W) | 2 | 1.932 | 1.835 | pass | pass |
| target_img | ape_los_p9973 (deg) | 0.01 | 0.0172 | 0.01724 | FAIL | FAIL |
| target_img | ake_los_p9973 (deg) | 0.005 | 0.01699 | 0.01702 | FAIL | FAIL |
| target_img | power_mean (W) | 6 | 5.065 | 5.064 | pass | pass |
| tipoff_ais_intermediate_02 | detumble_time (min) | 284 | 28.87 | 28.76 | pass | pass |
| tipoff_ais_intermediate_02 | ape_los_last_orbit (deg) | 10 | 11.48 | 8.425 | FAIL | pass ⚠ REJECTED: differs by 26.6% (limit 5%) |
| tipoff_ais_intermediate_02 | ake_los_last_orbit (deg) | 5 | 0.9774 | 1.079 | pass | pass |
| tipoff_ais_intermediate_02 | power_margin_last_orbit (W) | 0 | 5.398 | 4.941 | pass | pass REJECTED: differs by 8.5% (limit 5%) |
| tipoff_ais_intermediate_10 | detumble_time (min) | 284 | 71.39 | 57.52 | pass | pass |
| tipoff_ais_intermediate_10 | ape_los_last_orbit (deg) | 10 | 11.68 | 9.886 | FAIL | pass ⚠ REJECTED: differs by 15.4% (limit 5%) |
| tipoff_ais_intermediate_10 | ake_los_last_orbit (deg) | 5 | 0.9671 | 1.217 | pass | pass |
| tipoff_ais_intermediate_10 | power_margin_last_orbit (W) | 0 | 5.354 | 5.093 | pass | pass |
| tipoff_ais_intermediate_20 | detumble_time (min) | 284 | 78.24 | 78.01 | pass | pass |
| tipoff_ais_intermediate_20 | ape_los_last_orbit (deg) | 10 | 14.3 | 12.5 | FAIL | FAIL REJECTED: differs by 12.6% (limit 5%) |
| tipoff_ais_intermediate_20 | ake_los_last_orbit (deg) | 5 | 1.201 | 0.9416 | pass | pass REJECTED: differs by 5.2% (limit 5%) |
| tipoff_ais_intermediate_20 | power_margin_last_orbit (W) | 0 | 4.975 | 5.093 | pass | pass |
| tipoff_ais_intermediate_30 | detumble_time (min) | 284 | 90.06 | 88.56 | pass | pass |
| tipoff_ais_intermediate_30 | ape_los_last_orbit (deg) | 10 | 9.104 | 10.73 | pass | FAIL ⚠ REJECTED: differs by 15.1% (limit 5%) |
| tipoff_ais_intermediate_30 | ake_los_last_orbit (deg) | 5 | 1.087 | 0.9982 | pass | pass |
| tipoff_ais_intermediate_30 | power_margin_last_orbit (W) | 0 | 5.378 | 5.404 | pass | pass |
| tipoff_ais_major_02 | detumble_time (min) | 284 | 20.76 | 20.52 | pass | pass |
| tipoff_ais_major_02 | ape_los_last_orbit (deg) | 10 | 9.557 | 10.87 | pass | FAIL ⚠ REJECTED: differs by 12.1% (limit 5%) |
| tipoff_ais_major_02 | ake_los_last_orbit (deg) | 5 | 1.174 | 0.8885 | pass | pass REJECTED: differs by 5.7% (limit 5%) |
| tipoff_ais_major_02 | power_margin_last_orbit (W) | 0 | 4.934 | 4.896 | pass | pass |
| tipoff_ais_major_10 | detumble_time (min) | 284 | 80.06 | 62.44 | pass | pass REJECTED: differs by 6.2% (limit 5%) |
| tipoff_ais_major_10 | ape_los_last_orbit (deg) | 10 | 10.85 | 9.432 | FAIL | pass ⚠ REJECTED: differs by 13.1% (limit 5%) |
| tipoff_ais_major_10 | ake_los_last_orbit (deg) | 5 | 1.283 | 1.167 | pass | pass |
| tipoff_ais_major_10 | power_margin_last_orbit (W) | 0 | 5.071 | 5.139 | pass | pass |
| tipoff_ais_major_20 | detumble_time (min) | 284 | 72.57 | 69.19 | pass | pass |
| tipoff_ais_major_20 | ape_los_last_orbit (deg) | 10 | 10.1 | 10.71 | FAIL | FAIL REJECTED: differs by 5.7% (limit 5%) |
| tipoff_ais_major_20 | ake_los_last_orbit (deg) | 5 | 1.227 | 1.278 | pass | pass |
| tipoff_ais_major_20 | power_margin_last_orbit (W) | 0 | 5.079 | 5.081 | pass | pass |
| tipoff_ais_major_30 | detumble_time (min) | 284 | 96.19 | 95.29 | pass | pass |
| tipoff_ais_major_30 | ape_los_last_orbit (deg) | 10 | 10.62 | 10.53 | FAIL | FAIL |
| tipoff_ais_major_30 | ake_los_last_orbit (deg) | 5 | 1.266 | 1.011 | pass | pass REJECTED: differs by 5.1% (limit 5%) |
| tipoff_ais_major_30 | power_margin_last_orbit (W) | 0 | 5.097 | 5.442 | pass | pass REJECTED: differs by 6.3% (limit 5%) |
| tipoff_ais_minor_02 | detumble_time (min) | 284 | 2.523 | 2.49 | pass | pass |
| tipoff_ais_minor_02 | ape_los_last_orbit (deg) | 10 | 12.13 | 11.63 | FAIL | FAIL |
| tipoff_ais_minor_02 | ake_los_last_orbit (deg) | 5 | 0.854 | 0.8622 | pass | pass |
| tipoff_ais_minor_02 | power_margin_last_orbit (W) | 0 | 5.262 | 5.146 | pass | pass |
| tipoff_ais_minor_10 | detumble_time (min) | 284 | 9.39 | 9.357 | pass | pass |
| tipoff_ais_minor_10 | ape_los_last_orbit (deg) | 10 | 12.62 | 10.94 | FAIL | FAIL REJECTED: differs by 13.3% (limit 5%) |
| tipoff_ais_minor_10 | ake_los_last_orbit (deg) | 5 | 0.9279 | 0.8801 | pass | pass |
| tipoff_ais_minor_10 | power_margin_last_orbit (W) | 0 | 5.096 | 4.985 | pass | pass |
| tipoff_ais_minor_20 | detumble_time (min) | 284 | 8.107 | 8.223 | pass | pass |
| tipoff_ais_minor_20 | ape_los_last_orbit (deg) | 10 | 10.83 | 11.96 | FAIL | FAIL REJECTED: differs by 9.4% (limit 5%) |
| tipoff_ais_minor_20 | ake_los_last_orbit (deg) | 5 | 0.9189 | 0.8573 | pass | pass |
| tipoff_ais_minor_20 | power_margin_last_orbit (W) | 0 | 5.072 | 5.184 | pass | pass |
| tipoff_ais_minor_30 | detumble_time (min) | 284 | 22.71 | 18.96 | pass | pass |
| tipoff_ais_minor_30 | ape_los_last_orbit (deg) | 10 | 12.54 | 10.19 | FAIL | FAIL REJECTED: differs by 18.7% (limit 5%) |
| tipoff_ais_minor_30 | ake_los_last_orbit (deg) | 5 | 0.9297 | 1.012 | pass | pass |
| tipoff_ais_minor_30 | power_margin_last_orbit (W) | 0 | 5.083 | 5.402 | pass | pass REJECTED: differs by 5.9% (limit 5%) |
| tipoff_img_intermediate_02 | detumble_time (min) | 284 | 20.54 | 20.52 | pass | pass |
| tipoff_img_intermediate_02 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.00538 | 0.005307 | pass | pass |
| tipoff_img_intermediate_02 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_intermediate_10 | detumble_time (min) | 284 | 50.73 | 50.01 | pass | pass |
| tipoff_img_intermediate_10 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005376 | 0.005301 | pass | pass |
| tipoff_img_intermediate_10 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_intermediate_20 | detumble_time (min) | 284 | 71.88 | 72.71 | pass | pass |
| tipoff_img_intermediate_20 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005388 | 0.005321 | pass | pass |
| tipoff_img_intermediate_20 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_intermediate_30 | detumble_time (min) | 284 | 82.83 | 81.59 | pass | pass |
| tipoff_img_intermediate_30 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005378 | 0.005305 | pass | pass |
| tipoff_img_intermediate_30 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_major_02 | detumble_time (min) | 284 | 20.98 | 20.46 | pass | pass |
| tipoff_img_major_02 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005363 | 0.005313 | pass | pass |
| tipoff_img_major_02 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_major_10 | detumble_time (min) | 284 | 50.26 | 50.88 | pass | pass |
| tipoff_img_major_10 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005361 | 0.00531 | pass | pass |
| tipoff_img_major_10 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_major_20 | detumble_time (min) | 284 | 70.12 | 68.11 | pass | pass |
| tipoff_img_major_20 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005378 | 0.005314 | pass | pass |
| tipoff_img_major_20 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_major_30 | detumble_time (min) | 284 | 77.29 | 76.12 | pass | pass |
| tipoff_img_major_30 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005383 | 0.005336 | pass | pass |
| tipoff_img_major_30 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_minor_02 | detumble_time (min) | 284 | 9.292 | 8.725 | pass | pass |
| tipoff_img_minor_02 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005376 | 0.005318 | pass | pass |
| tipoff_img_minor_02 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_minor_10 | detumble_time (min) | 284 | 16.73 | 16.23 | pass | pass |
| tipoff_img_minor_10 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005384 | 0.005326 | pass | pass |
| tipoff_img_minor_10 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_minor_20 | detumble_time (min) | 284 | 21.04 | 20.49 | pass | pass |
| tipoff_img_minor_20 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005376 | 0.005319 | pass | pass |
| tipoff_img_minor_20 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| tipoff_img_minor_30 | detumble_time (min) | 284 | 29.32 | 29.32 | pass | pass |
| tipoff_img_minor_30 | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005376 | 0.005311 | pass | pass |
| tipoff_img_minor_30 | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
