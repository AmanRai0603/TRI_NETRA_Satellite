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

**Verdict agreement SILS vs soft OILS: 243 of 252 judged metrics** over 98 scenarios.
**Accepted at the TEST_BENCH_PLAN section 5 tolerance** (difference <= 5%; a flipped verdict only within 5% of the requirement): 232 of 252.

## OBC timing budget

| scenario | period [ms] | instructions mean / max | exec max [ms] | latency mean / max [ms] | CPU load mean / max | overruns | deadline margin min [ms] |
|---|---:|---:|---:|---:|---:|---:|---:|
| agile_slew_cmg | 100 | 5.676e+05 / 1.865e+06 | 13.88 | 5.817 / 15.47 | 4.2 % / 13.9 % | 0 | 84.53 |
| agile_slew_fmr_rcs | 100 | 6.112e+05 / 1.909e+06 | 14.21 | 5.622 / 15.28 | 4.5 % / 14.2 % | 0 | 84.72 |
| agile_slew_img | 100 | 6.027e+05 / 1.904e+06 | 14.16 | 5.428 / 15.11 | 4.5 % / 14.2 % | 0 | 84.89 |
| agile_slew_rw_rcs | 100 | 6.151e+05 / 1.913e+06 | 14.24 | 5.651 / 15.31 | 4.6 % / 14.2 % | 0 | 84.69 |
| agile_slew_vscmg | 100 | 5.807e+05 / 1.882e+06 | 14 | 5.914 / 15.6 | 4.3 % / 14.0 % | 0 | 84.4 |
| detumble_ais | 200 | 3.245e+05 / 1.277e+06 | 9.501 | 2.968 / 10.06 | 1.2 % / 4.8 % | 0 | 189.9 |
| detumble_ais_bangbang | 200 | 3.228e+05 / 1.278e+06 | 9.505 | 2.956 / 10.06 | 1.2 % / 4.8 % | 0 | 189.9 |
| detumble_ais_mag | 200 | 3.24e+05 / 1.277e+06 | 9.502 | 2.965 / 10.06 | 1.2 % / 4.8 % | 0 | 189.9 |
| detumble_img | 100 | 2.205e+05 / 1.308e+06 | 9.73 | 2.585 / 10.67 | 1.6 % / 9.7 % | 0 | 89.33 |
| detumble_rcs | 100 | 2.204e+05 / 1.32e+06 | 9.822 | 2.714 / 10.9 | 1.6 % / 9.8 % | 0 | 89.1 |
| env_activity_high_ais | 200 | 4.31e+05 / 1.466e+06 | 10.9 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_activity_high_img | 100 | 6.001e+05 / 1.912e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| env_activity_low_ais | 200 | 4.31e+05 / 1.465e+06 | 10.9 | 3.761 / 11.45 | 1.6 % / 5.4 % | 0 | 188.5 |
| env_activity_low_img | 100 | 6.001e+05 / 1.911e+06 | 14.22 | 5.409 / 15.16 | 4.5 % / 14.2 % | 0 | 84.84 |
| env_activity_moderate_ais | 200 | 4.309e+05 / 1.466e+06 | 10.9 | 3.76 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_activity_moderate_img | 100 | 6.001e+05 / 1.912e+06 | 14.23 | 5.409 / 15.17 | 4.5 % / 14.2 % | 0 | 84.83 |
| env_beta_max_ais | 200 | 4.375e+05 / 1.464e+06 | 10.89 | 3.809 / 11.45 | 1.6 % / 5.4 % | 0 | 188.6 |
| env_beta_max_img | 100 | 5.988e+05 / 1.909e+06 | 14.2 | 5.399 / 15.15 | 4.5 % / 14.2 % | 0 | 84.85 |
| env_beta_min_ais | 200 | 4.277e+05 / 1.45e+06 | 10.79 | 3.736 / 11.34 | 1.6 % / 5.4 % | 0 | 188.7 |
| env_beta_min_img | 100 | 5.992e+05 / 1.895e+06 | 14.1 | 5.402 / 15.05 | 4.5 % / 14.1 % | 0 | 84.95 |
| env_season_ais_dec | 200 | 4.281e+05 / 1.45e+06 | 10.79 | 3.739 / 11.35 | 1.6 % / 5.4 % | 0 | 188.7 |
| env_season_ais_jun | 200 | 4.365e+05 / 1.467e+06 | 10.91 | 3.801 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| env_season_ais_mar | 200 | 4.314e+05 / 1.439e+06 | 10.71 | 3.764 / 11.26 | 1.6 % / 5.4 % | 0 | 188.7 |
| env_season_ais_sep | 200 | 4.372e+05 / 1.462e+06 | 10.87 | 3.807 / 11.43 | 1.6 % / 5.4 % | 0 | 188.6 |
| env_season_img_dec | 100 | 5.985e+05 / 1.897e+06 | 14.12 | 5.397 / 15.06 | 4.5 % / 14.1 % | 0 | 84.94 |
| env_season_img_jun | 100 | 5.983e+05 / 1.909e+06 | 14.2 | 5.395 / 15.14 | 4.5 % / 14.2 % | 0 | 84.86 |
| env_season_img_mar | 100 | 5.925e+05 / 1.883e+06 | 14.01 | 5.353 / 14.95 | 4.4 % / 14.0 % | 0 | 85.05 |
| env_season_img_sep | 100 | 6.002e+05 / 1.908e+06 | 14.2 | 5.41 / 15.14 | 4.5 % / 14.2 % | 0 | 84.86 |
| fault_bus_coils_brownout | 100 | 5.808e+05 / 1.896e+06 | 14.1 | 5.266 / 15.05 | 4.3 % / 14.1 % | 0 | 84.95 |
| fault_bus_coils_nack | 100 | 5.808e+05 / 1.898e+06 | 14.13 | 5.266 / 15.07 | 4.3 % / 14.1 % | 0 | 84.93 |
| fault_bus_coils_stuck | 100 | 5.808e+05 / 1.898e+06 | 14.12 | 5.265 / 15.06 | 4.3 % / 14.1 % | 0 | 84.94 |
| fault_bus_gnss_brownout | 100 | 5.601e+05 / 1.896e+06 | 14.11 | 5.111 / 15.05 | 4.2 % / 14.1 % | 0 | 84.95 |
| fault_bus_gnss_crc | 100 | 5.445e+05 / 1.685e+06 | 12.54 | 4.996 / 13.48 | 4.1 % / 12.5 % | 0 | 86.52 |
| fault_bus_gnss_nack | 100 | 5.442e+05 / 1.685e+06 | 12.54 | 4.993 / 13.48 | 4.0 % / 12.5 % | 0 | 86.52 |
| fault_bus_gnss_stuck | 100 | 5.175e+05 / 1.686e+06 | 12.54 | 4.794 / 13.49 | 3.9 % / 12.5 % | 0 | 86.51 |
| fault_bus_gyro_brownout | 100 | 3.757e+05 / 1.897e+06 | 14.12 | 3.684 / 14.96 | 2.8 % / 14.1 % | 0 | 85.04 |
| fault_bus_gyro_delay | 100 | 5.808e+05 / 1.895e+06 | 14.1 | 61.27 / 75.05 | 4.3 % / 14.1 % | 0 | 24.95 |
| fault_bus_gyro_nack | 100 | 3.753e+05 / 1.897e+06 | 14.12 | 3.639 / 14.96 | 2.8 % / 14.1 % | 0 | 85.04 |
| fault_bus_gyro_stuck | 100 | 3.766e+05 / 1.901e+06 | 14.14 | 3.746 / 15.09 | 2.8 % / 14.1 % | 0 | 84.91 |
| fault_bus_mag_brownout | 100 | 3.651e+05 / 1.89e+06 | 14.06 | 3.54 / 14.78 | 2.7 % / 14.1 % | 0 | 85.22 |
| fault_bus_mag_nack | 100 | 3.62e+05 / 1.89e+06 | 14.06 | 3.428 / 14.78 | 2.7 % / 14.1 % | 0 | 85.22 |
| fault_bus_mag_stuck | 100 | 5.808e+05 / 1.9e+06 | 14.14 | 5.265 / 15.08 | 4.3 % / 14.1 % | 0 | 84.92 |
| fault_bus_mex_brownout | 100 | 5.425e+05 / 1.884e+06 | 14.02 | 4.981 / 14.97 | 4.0 % / 14.0 % | 0 | 85.03 |
| fault_bus_mex_can_error | 100 | 5.7e+05 / 1.867e+06 | 13.89 | 4.821 / 14.45 | 4.2 % / 13.9 % | 0 | 85.55 |
| fault_bus_mex_nack | 100 | 5.7e+05 / 1.867e+06 | 13.89 | 4.821 / 14.45 | 4.2 % / 13.9 % | 0 | 85.55 |
| fault_bus_mex_stuck | 100 | 5.707e+05 / 1.868e+06 | 13.9 | 5.19 / 14.84 | 4.2 % / 13.9 % | 0 | 85.16 |
| fault_bus_st_brownout | 100 | 4.984e+05 / 1.901e+06 | 14.14 | 4.652 / 15.09 | 3.7 % / 14.1 % | 0 | 84.91 |
| fault_bus_st_crc | 100 | 4.147e+05 / 1.685e+06 | 12.54 | 4.03 / 13.48 | 3.1 % / 12.5 % | 0 | 86.52 |
| fault_bus_st_nack | 100 | 4.124e+05 / 1.685e+06 | 12.54 | 4.012 / 13.48 | 3.1 % / 12.5 % | 0 | 86.52 |
| fault_bus_st_stuck | 100 | 5.171e+05 / 1.687e+06 | 12.55 | 4.792 / 13.49 | 3.8 % / 12.6 % | 0 | 86.51 |
| fault_bus_sun_brownout | 100 | 5.797e+05 / 1.896e+06 | 14.1 | 5.137 / 15.05 | 4.3 % / 14.1 % | 0 | 84.95 |
| fault_bus_sun_nack | 100 | 5.789e+05 / 1.894e+06 | 14.09 | 5.041 / 14.81 | 4.3 % / 14.1 % | 0 | 85.19 |
| fault_bus_sun_stuck | 100 | 5.808e+05 / 1.898e+06 | 14.12 | 5.266 / 15.07 | 4.3 % / 14.1 % | 0 | 84.93 |
| fault_clock_jitter_1us | 100 | 6.159e+05 / 1.903e+06 | 14.16 | 5.526 / 15.1 | 4.6 % / 14.2 % | 0 | 84.9 |
| fault_clock_jitter_5ms | 100 | 6.159e+05 / 1.905e+06 | 14.18 | 5.526 / 15.12 | 4.6 % / 14.2 % | 0 | 84.88 |
| fault_clock_step_back | 200 | 4.317e+05 / 1.465e+06 | 10.9 | 3.766 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_clock_step_fwd | 200 | 4.317e+05 / 1.466e+06 | 10.91 | 3.766 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_coil_ais | 200 | 3.245e+05 / 1.277e+06 | 9.5 | 2.968 / 10.05 | 1.2 % / 4.7 % | 0 | 189.9 |
| fault_fsw_reset_day30 | 200 | 4.309e+05 / 1.467e+06 | 10.91 | 3.76 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_gimbal_cmg | 100 | 5.609e+05 / 1.873e+06 | 13.94 | 5.767 / 15.53 | 4.2 % / 13.9 % | 0 | 84.47 |
| fault_gps_img | 100 | 5.878e+05 / 1.912e+06 | 14.23 | 5.318 / 15.17 | 4.4 % / 14.2 % | 0 | 84.83 |
| fault_gyro_ais | 200 | 4.309e+05 / 1.467e+06 | 10.91 | 3.76 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| fault_gyro_silent | 100 | 3.076e+05 / 1.904e+06 | 14.17 | 3.233 / 15.11 | 2.3 % / 14.2 % | 0 | 84.89 |
| fault_st_blind | 100 | 4.37e+05 / 1.904e+06 | 14.17 | 4.196 / 15.11 | 3.3 % / 14.2 % | 0 | 84.89 |
| fault_st_img | 100 | 5.367e+05 / 1.904e+06 | 14.17 | 4.937 / 15.11 | 4.0 % / 14.2 % | 0 | 84.89 |
| fault_valve_rcs | 100 | 6.098e+05 / 1.923e+06 | 14.31 | 5.611 / 15.38 | 4.5 % / 14.3 % | 0 | 84.62 |
| fault_wheel_img | 100 | 5.836e+05 / 1.904e+06 | 14.17 | 5.286 / 15.11 | 4.3 % / 14.2 % | 0 | 84.89 |
| fine_hold_cmg | 100 | 5.609e+05 / 1.871e+06 | 13.92 | 5.768 / 15.52 | 4.2 % / 13.9 % | 0 | 84.48 |
| fine_hold_fmr | 100 | 6.002e+05 / 1.911e+06 | 14.22 | 5.41 / 15.16 | 4.5 % / 14.2 % | 0 | 84.84 |
| fine_hold_fmr_rcs | 100 | 6.046e+05 / 1.916e+06 | 14.26 | 5.573 / 15.33 | 4.5 % / 14.3 % | 0 | 84.67 |
| fine_hold_img | 100 | 6.002e+05 / 1.913e+06 | 14.24 | 5.409 / 15.18 | 4.5 % / 14.2 % | 0 | 84.82 |
| fine_hold_img_lqr | 100 | 6.002e+05 / 1.916e+06 | 14.25 | 5.41 / 15.2 | 4.5 % / 14.3 % | 0 | 84.8 |
| fine_hold_img_smc | 100 | 6.031e+05 / 1.915e+06 | 14.25 | 5.431 / 15.19 | 4.5 % / 14.2 % | 0 | 84.81 |
| fine_hold_rw_rcs | 100 | 6.09e+05 / 1.922e+06 | 14.3 | 5.605 / 15.38 | 4.5 % / 14.3 % | 0 | 84.62 |
| fine_hold_vscmg | 100 | 5.822e+05 / 1.894e+06 | 14.09 | 5.926 / 15.69 | 4.3 % / 14.1 % | 0 | 84.31 |
| mission_ais | 200 | 4.201e+05 / 1.469e+06 | 10.93 | 3.68 / 11.48 | 1.6 % / 5.5 % | 0 | 188.5 |
| mission_cmg | 100 | 4.909e+05 / 1.875e+06 | 13.95 | 5.246 / 15.55 | 3.7 % / 14.0 % | 0 | 84.45 |
| mission_fmr | 100 | 5.214e+05 / 1.913e+06 | 14.23 | 4.823 / 15.18 | 3.9 % / 14.2 % | 0 | 84.82 |
| mission_fmr_rcs | 100 | 5.255e+05 / 1.916e+06 | 14.26 | 4.984 / 15.33 | 3.9 % / 14.3 % | 0 | 84.67 |
| mission_img | 100 | 5.322e+05 / 1.912e+06 | 14.23 | 4.904 / 15.17 | 4.0 % / 14.2 % | 0 | 84.83 |
| mission_rw_rcs | 100 | 5.397e+05 / 1.923e+06 | 14.31 | 5.09 / 15.38 | 4.0 % / 14.3 % | 0 | 84.62 |
| mission_vscmg | 100 | 5.085e+05 / 1.895e+06 | 14.1 | 5.377 / 15.69 | 3.8 % / 14.1 % | 0 | 84.31 |
| nadir_hold_ais | 200 | 4.309e+05 / 1.467e+06 | 10.91 | 3.76 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| nadir_hold_ais_css | 200 | 4.308e+05 / 1.466e+06 | 10.91 | 3.759 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| safe_mode_ais | 200 | 4.21e+05 / 1.467e+06 | 10.91 | 3.687 / 11.47 | 1.6 % / 5.5 % | 0 | 188.5 |
| slew_cmg | 100 | 5.684e+05 / 1.865e+06 | 13.88 | 5.823 / 15.47 | 4.2 % / 13.9 % | 0 | 84.53 |
| slew_fmr | 100 | 6.078e+05 / 1.904e+06 | 14.16 | 5.466 / 15.11 | 4.5 % / 14.2 % | 0 | 84.89 |
| slew_fmr_rcs | 100 | 6.122e+05 / 1.905e+06 | 14.18 | 5.629 / 15.25 | 4.6 % / 14.2 % | 0 | 84.75 |
| slew_img | 100 | 6.081e+05 / 1.903e+06 | 14.16 | 5.468 / 15.1 | 4.5 % / 14.2 % | 0 | 84.9 |
| slew_img_lqr | 100 | 6.082e+05 / 1.904e+06 | 14.16 | 5.469 / 15.11 | 4.5 % / 14.2 % | 0 | 84.89 |
| slew_img_smc | 100 | 6.11e+05 / 1.907e+06 | 14.19 | 5.49 / 15.13 | 4.5 % / 14.2 % | 0 | 84.87 |
| slew_rw_rcs | 100 | 6.144e+05 / 1.912e+06 | 14.23 | 5.645 / 15.3 | 4.6 % / 14.2 % | 0 | 84.7 |
| slew_vscmg | 100 | 5.894e+05 / 1.885e+06 | 14.02 | 5.98 / 15.62 | 4.4 % / 14.0 % | 0 | 84.38 |
| sun_acq_rotor_img | 100 | 5.032e+05 / 1.877e+06 | 13.97 | 4.688 / 14.91 | 3.7 % / 14.0 % | 0 | 85.09 |
| sun_fine_img | 100 | 5.828e+05 / 1.927e+06 | 14.34 | 5.28 / 15.28 | 4.3 % / 14.3 % | 0 | 84.72 |
| sun_mtq_ais | 200 | 4.352e+05 / 1.465e+06 | 10.9 | 3.792 / 11.46 | 1.6 % / 5.5 % | 0 | 188.5 |
| sun_spin_ais | 200 | 3.262e+05 / 1.286e+06 | 9.566 | 2.981 / 10.12 | 1.2 % / 4.8 % | 0 | 189.9 |
| target_img | 100 | 6.073e+05 / 1.919e+06 | 14.28 | 5.462 / 15.22 | 4.5 % / 14.3 % | 0 | 84.78 |

## The deadline, judged on the worst case

Each step's worst case: execution at CPI 2.0 (not 1.25), plus 50 us of interrupts that may
preempt it, plus the bus time; the command must land within 50 % of the control period. Both are
judged metrics of every soft-OILS run (`oils_overruns`, `oils_worst_case_margin`). The instruction count includes the HAL's
copies inside the step (on a real OBC those are the bus transfers, timed separately: counted twice, so conservative);
the adcs-link framing outside the step is the simulation's, not the OBC's, and is not counted.

| scenario | deadline [ms] | worst-case margin [ms] | verdict |
|---|---:|---:|---|
| agile_slew_cmg | 50 | 26.15 | pass |
| agile_slew_fmr_rcs | 50 | 26.15 | pass |
| agile_slew_img | 50 | 26.34 | pass |
| agile_slew_rw_rcs | 50 | 26.1 | pass |
| agile_slew_vscmg | 50 | 25.95 | pass |
| detumble_ais | 100 | 84.19 | pass |
| detumble_ais_bangbang | 100 | 84.19 | pass |
| detumble_ais_mag | 100 | 84.19 | pass |
| detumble_img | 50 | 33.44 | pass |
| detumble_rcs | 50 | 33.16 | pass |
| env_activity_high_ais | 100 | 81.95 | pass |
| env_activity_high_img | 50 | 26.24 | pass |
| env_activity_low_ais | 100 | 81.96 | pass |
| env_activity_low_img | 50 | 26.26 | pass |
| env_activity_moderate_ais | 100 | 81.95 | pass |
| env_activity_moderate_img | 50 | 26.24 | pass |
| env_beta_max_ais | 100 | 81.97 | pass |
| env_beta_max_img | 50 | 26.28 | pass |
| env_beta_min_ais | 100 | 82.13 | pass |
| env_beta_min_img | 50 | 26.44 | pass |
| env_season_ais_dec | 100 | 82.13 | pass |
| env_season_ais_jun | 100 | 81.94 | pass |
| env_season_ais_mar | 100 | 82.26 | pass |
| env_season_ais_sep | 100 | 82 | pass |
| env_season_img_dec | 50 | 26.42 | pass |
| env_season_img_jun | 50 | 26.29 | pass |
| env_season_img_mar | 50 | 26.59 | pass |
| env_season_img_sep | 50 | 26.29 | pass |
| fault_bus_coils_brownout | 50 | 26.44 | pass |
| fault_bus_coils_nack | 50 | 26.41 | pass |
| fault_bus_coils_stuck | 50 | 26.41 | pass |
| fault_bus_gnss_brownout | 50 | 26.43 | pass |
| fault_bus_gnss_crc | 50 | 28.94 | pass |
| fault_bus_gnss_nack | 50 | 28.94 | pass |
| fault_bus_gnss_stuck | 50 | 28.94 | pass |
| fault_bus_gyro_brownout | 50 | 26.52 | pass |
| fault_bus_gyro_delay | 50 | -33.56 | FAIL |
| fault_bus_gyro_nack | 50 | 26.52 | pass |
| fault_bus_gyro_stuck | 50 | 26.38 | pass |
| fault_bus_mag_brownout | 50 | 26.73 | pass |
| fault_bus_mag_nack | 50 | 26.73 | pass |
| fault_bus_mag_stuck | 50 | 26.38 | pass |
| fault_bus_mex_brownout | 50 | 26.57 | pass |
| fault_bus_mex_can_error | 50 | 27.17 | pass |
| fault_bus_mex_nack | 50 | 27.17 | pass |
| fault_bus_mex_stuck | 50 | 26.76 | pass |
| fault_bus_st_brownout | 50 | 26.38 | pass |
| fault_bus_st_crc | 50 | 28.94 | pass |
| fault_bus_st_nack | 50 | 28.94 | pass |
| fault_bus_st_stuck | 50 | 28.93 | pass |
| fault_bus_sun_brownout | 50 | 26.44 | pass |
| fault_bus_sun_nack | 50 | 26.68 | pass |
| fault_bus_sun_stuck | 50 | 26.41 | pass |
| fault_clock_jitter_1us | 50 | 26.35 | pass |
| fault_clock_jitter_5ms | 50 | 26.33 | pass |
| fault_clock_step_back | 100 | 81.95 | pass |
| fault_clock_step_fwd | 100 | 81.95 | pass |
| fault_coil_ais | 100 | 84.2 | pass |
| fault_fsw_reset_day30 | 100 | 81.94 | pass |
| fault_gimbal_cmg | 50 | 26.06 | pass |
| fault_gps_img | 50 | 26.24 | pass |
| fault_gyro_ais | 100 | 81.94 | pass |
| fault_gyro_silent | 50 | 26.33 | pass |
| fault_st_blind | 50 | 26.33 | pass |
| fault_st_img | 50 | 26.33 | pass |
| fault_valve_rcs | 50 | 25.98 | pass |
| fault_wheel_img | 50 | 26.33 | pass |
| fine_hold_cmg | 50 | 26.08 | pass |
| fine_hold_fmr | 50 | 26.26 | pass |
| fine_hold_fmr_rcs | 50 | 26.06 | pass |
| fine_hold_img | 50 | 26.23 | pass |
| fine_hold_img_lqr | 50 | 26.2 | pass |
| fine_hold_img_smc | 50 | 26.21 | pass |
| fine_hold_rw_rcs | 50 | 25.99 | pass |
| fine_hold_vscmg | 50 | 25.8 | pass |
| mission_ais | 100 | 81.91 | pass |
| mission_cmg | 50 | 26.03 | pass |
| mission_fmr | 50 | 26.23 | pass |
| mission_fmr_rcs | 50 | 26.06 | pass |
| mission_img | 50 | 26.24 | pass |
| mission_rw_rcs | 50 | 25.98 | pass |
| mission_vscmg | 50 | 25.8 | pass |
| nadir_hold_ais | 100 | 81.94 | pass |
| nadir_hold_ais_css | 100 | 81.95 | pass |
| safe_mode_ais | 100 | 81.94 | pass |
| slew_cmg | 50 | 26.16 | pass |
| slew_fmr | 50 | 26.34 | pass |
| slew_fmr_rcs | 50 | 26.19 | pass |
| slew_img | 50 | 26.35 | pass |
| slew_img_lqr | 50 | 26.34 | pass |
| slew_img_smc | 50 | 26.3 | pass |
| slew_rw_rcs | 50 | 26.11 | pass |
| slew_vscmg | 50 | 25.92 | pass |
| sun_acq_rotor_img | 50 | 26.66 | pass |
| sun_fine_img | 50 | 26.06 | pass |
| sun_mtq_ais | 100 | 81.95 | pass |
| sun_spin_ais | 100 | 84.09 | pass |
| target_img | 50 | 26.16 | pass |

## Metrics: SILS vs soft OILS

| scenario | metric | req | SILS | soft OILS | SILS | soft OILS |
|---|---|---:|---:|---:|---|---|
| agile_slew_cmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.004441 | 0.004448 | pass | pass |
| agile_slew_fmr_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006555 | 0.006619 | pass | pass |
| agile_slew_img | ape_los_on_target_p9973 (deg) | 0.01 | 0.006626 | 0.006602 | pass | pass |
| agile_slew_rw_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006452 | 0.006603 | pass | pass |
| agile_slew_vscmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.009719 | 0.01395 | pass | FAIL ⚠ REJECTED: differs by 30.3% (limit 5%) |
| detumble_ais | detumble_time (min) | 284 | 38.16 | 39.32 | pass | pass |
| detumble_ais | power_mean (W) | 0.5 | 1.522 | 1.522 | FAIL | FAIL |
| detumble_ais | power_peak (W) | 1.5 | 2.054 | 2.054 | FAIL | FAIL |
| detumble_ais_bangbang | detumble_time (min) | 284 | 36.92 | 49.59 | pass | pass |
| detumble_ais_bangbang | power_mean (W) | 0.5 | 1.962 | 1.969 | FAIL | FAIL |
| detumble_ais_bangbang | power_peak (W) | 1.5 | 2.217 | 2.217 | FAIL | FAIL |
| detumble_ais_mag | detumble_time (min) | 284 | 41.84 | 36.79 | pass | pass |
| detumble_ais_mag | power_mean (W) | 0.5 | 1.575 | 1.574 | FAIL | FAIL |
| detumble_ais_mag | power_peak (W) | 1.5 | 2.123 | 2.21 | FAIL | FAIL |
| detumble_img | detumble_time (min) | 284 | 47.51 | 47.38 | pass | pass |
| detumble_rcs | detumble_time (min) | 284 | — | — | FAIL | FAIL |
| env_activity_high_ais | ape_los_last_orbit (deg) | 10 | 12.51 | 12.9 | FAIL | FAIL |
| env_activity_high_ais | ake_los_last_orbit (deg) | 5 | 0.9637 | 0.9828 | pass | pass |
| env_activity_high_ais | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| env_activity_high_ais | power_margin_last_orbit (W) | 0 | 5.418 | 5.473 | pass | pass |
| env_activity_high_img | ape_los_p9973 (deg) | 0.01 | 0.005188 | 0.005185 | pass | pass |
| env_activity_high_img | ake_los_p9973 (deg) | 0.005 | 0.002473 | 0.002471 | pass | pass |
| env_activity_high_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003662 | 0.003708 | pass | pass |
| env_activity_high_img | power_mean (W) | 2 | 5.065 | 5.065 | FAIL | FAIL |
| env_activity_high_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_activity_low_ais | ape_los_last_orbit (deg) | 10 | 4.756 | 4.549 | pass | pass |
| env_activity_low_ais | ake_los_last_orbit (deg) | 5 | 1.821 | 1.837 | pass | pass |
| env_activity_low_ais | power_mean (W) | 0.5 | 1.51 | 1.51 | FAIL | FAIL |
| env_activity_low_ais | power_margin_last_orbit (W) | 0 | 4.672 | 4.69 | pass | pass |
| env_activity_low_img | ape_los_p9973 (deg) | 0.01 | 0.005185 | 0.005181 | pass | pass |
| env_activity_low_img | ake_los_p9973 (deg) | 0.005 | 0.002473 | 0.002467 | pass | pass |
| env_activity_low_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003661 | 0.003707 | pass | pass |
| env_activity_low_img | power_mean (W) | 2 | 5.065 | 5.065 | FAIL | FAIL |
| env_activity_low_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_activity_moderate_ais | ape_los_last_orbit (deg) | 10 | 9.977 | 14.68 | pass | FAIL ⚠ REJECTED: differs by 32.1% (limit 5%) |
| env_activity_moderate_ais | ake_los_last_orbit (deg) | 5 | 1.528 | 1.536 | pass | pass |
| env_activity_moderate_ais | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| env_activity_moderate_ais | power_margin_last_orbit (W) | 0 | 5.558 | 5.632 | pass | pass |
| env_activity_moderate_img | ape_los_p9973 (deg) | 0.01 | 0.005172 | 0.005183 | pass | pass |
| env_activity_moderate_img | ake_los_p9973 (deg) | 0.005 | 0.00247 | 0.002471 | pass | pass |
| env_activity_moderate_img | rate_stability_p9973 (deg/s) | 0.005 | 0.00366 | 0.003707 | pass | pass |
| env_activity_moderate_img | power_mean (W) | 2 | 5.065 | 5.065 | FAIL | FAIL |
| env_activity_moderate_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| env_beta_max_ais | ape_los_last_orbit (deg) | 10 | 10.08 | 9.866 | FAIL | pass ⚠ |
| env_beta_max_ais | ake_los_last_orbit (deg) | 5 | 0.8262 | 0.8241 | pass | pass |
| env_beta_max_ais | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| env_beta_max_ais | power_margin_last_orbit (W) | 0 | 8.599 | 8.641 | pass | pass |
| env_beta_max_img | ape_los_p9973 (deg) | 0.01 | 0.00526 | 0.005278 | pass | pass |
| env_beta_max_img | ake_los_p9973 (deg) | 0.005 | 0.002503 | 0.002501 | pass | pass |
| env_beta_max_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003659 | 0.003689 | pass | pass |
| env_beta_max_img | power_mean (W) | 2 | 5.064 | 5.063 | FAIL | FAIL |
| env_beta_max_img | power_margin_last_orbit (W) | 0 | -1.166 | -1.166 | FAIL | FAIL |
| env_beta_min_ais | ape_los_last_orbit (deg) | 10 | 15.24 | 12.01 | FAIL | FAIL REJECTED: differs by 21.2% (limit 5%) |
| env_beta_min_ais | ake_los_last_orbit (deg) | 5 | 1.024 | 1.149 | pass | pass |
| env_beta_min_ais | power_mean (W) | 0.5 | 1.511 | 1.51 | FAIL | FAIL |
| env_beta_min_ais | power_margin_last_orbit (W) | 0 | 5.343 | 5.172 | pass | pass |
| env_beta_min_img | ape_los_p9973 (deg) | 0.01 | 0.005152 | 0.005142 | pass | pass |
| env_beta_min_img | ake_los_p9973 (deg) | 0.005 | 0.002436 | 0.002436 | pass | pass |
| env_beta_min_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003655 | 0.003685 | pass | pass |
| env_beta_min_img | power_mean (W) | 2 | 5.068 | 5.068 | FAIL | FAIL |
| env_beta_min_img | power_margin_last_orbit (W) | 0 | -2.059 | -2.059 | FAIL | FAIL |
| env_season_ais_dec | ape_los_last_orbit (deg) | 10 | 8.834 | 9.001 | pass | pass |
| env_season_ais_dec | ake_los_last_orbit (deg) | 5 | 0.964 | 0.8788 | pass | pass |
| env_season_ais_dec | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| env_season_ais_dec | power_margin_last_orbit (W) | 0 | 5.55 | 4.23 | pass | pass REJECTED: differs by 23.8% (limit 5%) |
| env_season_ais_jun | ape_los_last_orbit (deg) | 10 | 10.23 | 11.11 | FAIL | FAIL REJECTED: differs by 7.9% (limit 5%) |
| env_season_ais_jun | ake_los_last_orbit (deg) | 5 | 0.9293 | 0.8522 | pass | pass |
| env_season_ais_jun | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| env_season_ais_jun | power_margin_last_orbit (W) | 0 | 8.538 | 7.847 | pass | pass REJECTED: differs by 8.1% (limit 5%) |
| env_season_ais_mar | ape_los_last_orbit (deg) | 10 | 13.03 | 14.08 | FAIL | FAIL REJECTED: differs by 7.4% (limit 5%) |
| env_season_ais_mar | ake_los_last_orbit (deg) | 5 | 0.6857 | 0.7297 | pass | pass |
| env_season_ais_mar | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| env_season_ais_mar | power_margin_last_orbit (W) | 0 | 8.251 | 8.625 | pass | pass |
| env_season_ais_sep | ape_los_last_orbit (deg) | 10 | 12.98 | 11.61 | FAIL | FAIL REJECTED: differs by 10.6% (limit 5%) |
| env_season_ais_sep | ake_los_last_orbit (deg) | 5 | 1.352 | 0.7671 | pass | pass REJECTED: differs by 11.7% (limit 5%) |
| env_season_ais_sep | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| env_season_ais_sep | power_margin_last_orbit (W) | 0 | 7.989 | 8.761 | pass | pass REJECTED: differs by 8.8% (limit 5%) |
| env_season_img_dec | ape_los_p9973 (deg) | 0.01 | 0.005181 | 0.00518 | pass | pass |
| env_season_img_dec | ake_los_p9973 (deg) | 0.005 | 0.002437 | 0.002437 | pass | pass |
| env_season_img_dec | rate_stability_p9973 (deg/s) | 0.005 | 0.003658 | 0.003703 | pass | pass |
| env_season_img_dec | power_mean (W) | 2 | 5.062 | 5.062 | FAIL | FAIL |
| env_season_img_dec | power_margin_last_orbit (W) | 0 | -1.912 | -1.912 | FAIL | FAIL |
| env_season_img_jun | ape_los_p9973 (deg) | 0.01 | 0.005285 | 0.005304 | pass | pass |
| env_season_img_jun | ake_los_p9973 (deg) | 0.005 | 0.002586 | 0.002586 | pass | pass |
| env_season_img_jun | rate_stability_p9973 (deg/s) | 0.005 | 0.003652 | 0.003681 | pass | pass |
| env_season_img_jun | power_mean (W) | 2 | 5.072 | 5.072 | FAIL | FAIL |
| env_season_img_jun | power_margin_last_orbit (W) | 0 | -1.291 | -1.291 | FAIL | FAIL |
| env_season_img_mar | ape_los_p9973 (deg) | 0.01 | 0.005287 | 0.005312 | pass | pass |
| env_season_img_mar | ake_los_p9973 (deg) | 0.005 | 0.002627 | 0.00263 | pass | pass |
| env_season_img_mar | rate_stability_p9973 (deg/s) | 0.005 | 0.00367 | 0.003687 | pass | pass |
| env_season_img_mar | power_mean (W) | 2 | 5.062 | 5.062 | FAIL | FAIL |
| env_season_img_mar | power_margin_last_orbit (W) | 0 | -1.226 | -1.226 | FAIL | FAIL |
| env_season_img_sep | ape_los_p9973 (deg) | 0.01 | 0.005227 | 0.005231 | pass | pass |
| env_season_img_sep | ake_los_p9973 (deg) | 0.005 | 0.002613 | 0.002614 | pass | pass |
| env_season_img_sep | rate_stability_p9973 (deg/s) | 0.005 | 0.003669 | 0.003704 | pass | pass |
| env_season_img_sep | power_mean (W) | 2 | 5.067 | 5.067 | FAIL | FAIL |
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
| fault_clock_jitter_1us | ape_los_p9973 (deg) | 0.01 | 0.004595 | 0.004577 | pass | pass |
| fault_clock_jitter_1us | ake_los_p9973 (deg) | 0.005 | 0.002222 | 0.002219 | pass | pass |
| fault_clock_jitter_5ms | fine_law_fraction (%) | 99.9 | 100 | 100 | pass | pass |
| fault_clock_jitter_5ms | ape_los_p9973 (deg) | 0.01 | 0.004591 | 0.004585 | pass | pass |
| fault_clock_jitter_5ms | ake_los_p9973 (deg) | 0.005 | 0.00222 | 0.002215 | pass | pass |
| fault_clock_step_back | ake_los_last_orbit (deg) | 5 | 1.246 | 1.302 | pass | pass |
| fault_clock_step_back | date_error_s (s) | 0.001 | 4.47e-06 | 4.47e-06 | pass | pass |
| fault_clock_step_back | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_clock_step_fwd | ake_los_last_orbit (deg) | 5 | 1.246 | 1.302 | pass | pass |
| fault_clock_step_fwd | date_error_s (s) | 0.001 | 1.819e-12 | 1.819e-12 | pass | pass |
| fault_clock_step_fwd | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_coil_ais | detumble_time (min) | 284 | 79.62 | 80.81 | pass | pass |
| fault_coil_ais | power_mean (W) | 0.5 | 1.519 | 1.518 | FAIL | FAIL |
| fault_coil_ais | power_peak (W) | 1.5 | 2.054 | 2.054 | FAIL | FAIL |
| fault_fsw_reset_day30 | ake_los_last_orbit (deg) | 5 | 1.188 | 1.145 | pass | pass |
| fault_fsw_reset_day30 | date_error_s (s) | 0.001 | 4.471e-06 | 4.471e-06 | pass | pass |
| fault_fsw_reset_day30 | schedule_replays (count) | 0 | 0 | 0 | pass | pass |
| fault_gimbal_cmg | ape_los_p9973 (deg) | 0.01 | 0.004814 | 0.004798 | pass | pass |
| fault_gimbal_cmg | ake_los_p9973 (deg) | 0.005 | 0.002766 | 0.002765 | pass | pass |
| fault_gimbal_cmg | rate_stability_p9973 (deg/s) | 0.005 | 0.003315 | 0.003356 | pass | pass |
| fault_gimbal_cmg | power_mean (W) | 2 | 5.11 | 5.11 | FAIL | FAIL |
| fault_gps_img | ape_los_p9973 (deg) | 0.01 | 0.009312 | 0.009348 | pass | pass |
| fault_gps_img | ake_los_p9973 (deg) | 0.005 | 0.00276 | 0.002753 | pass | pass |
| fault_gps_img | power_mean (W) | 2 | 5.059 | 5.059 | FAIL | FAIL |
| fault_gyro_ais | ape_los_last_orbit (deg) | 10 | 13 | 14.76 | FAIL | FAIL REJECTED: differs by 11.9% (limit 5%) |
| fault_gyro_ais | ake_los_last_orbit (deg) | 5 | 1.107 | 1.452 | pass | pass REJECTED: differs by 6.9% (limit 5%) |
| fault_gyro_ais | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| fault_gyro_silent | ake_3ax_max (deg) | 1 | 0.02622 | 0.0268 | pass | pass |
| fault_st_blind | rate_max_blind (deg/s) | 0.2 | 0.09565 | 0.09597 | pass | pass |
| fault_st_img | ape_los_p9973 (deg) | 0.01 | 0.00541 | 0.005427 | pass | pass |
| fault_st_img | ake_los_p9973 (deg) | 0.005 | 0.003023 | 0.003028 | pass | pass |
| fault_st_img | rate_stability_p9973 (deg/s) | 0.005 | 0.003555 | 0.003572 | pass | pass |
| fault_st_img | power_mean (W) | 2 | 5.059 | 5.059 | FAIL | FAIL |
| fault_valve_rcs | ape_los_p9973 (deg) | 0.01 | 1.221 | 1.221 | FAIL | FAIL |
| fault_valve_rcs | ake_los_p9973 (deg) | 0.005 | 0.002798 | 0.002798 | pass | pass |
| fault_valve_rcs | power_mean (W) | 2 | 5.013 | 5.013 | FAIL | FAIL |
| fault_wheel_img | ape_los_p9973 (deg) | 0.01 | 0.4766 | 0.4771 | FAIL | FAIL |
| fault_wheel_img | ake_los_p9973 (deg) | 0.005 | 0.002702 | 0.002846 | pass | pass |
| fault_wheel_img | rate_stability_p9973 (deg/s) | 0.005 | 0.04211 | 0.0419 | FAIL | FAIL |
| fault_wheel_img | power_mean (W) | 2 | 4.641 | 4.645 | FAIL | FAIL |
| fine_hold_cmg | ape_los_p9973 (deg) | 0.01 | 0.003971 | 0.003982 | pass | pass |
| fine_hold_cmg | ake_los_p9973 (deg) | 0.005 | 0.00245 | 0.002452 | pass | pass |
| fine_hold_cmg | rate_stability_p9973 (deg/s) | 0.005 | 0.002695 | 0.002716 | pass | pass |
| fine_hold_cmg | power_mean (W) | 2 | 5.11 | 5.11 | FAIL | FAIL |
| fine_hold_fmr | ape_los_p9973 (deg) | 0.01 | 0.004887 | 0.004899 | pass | pass |
| fine_hold_fmr | ake_los_p9973 (deg) | 0.005 | 0.002463 | 0.002462 | pass | pass |
| fine_hold_fmr | rate_stability_p9973 (deg/s) | 0.005 | 0.004955 | 0.005045 | pass | FAIL ⚠ |
| fine_hold_fmr | power_mean (W) | 2 | 3.609 | 3.618 | FAIL | FAIL |
| fine_hold_fmr_rcs | ape_los_p9973 (deg) | 0.01 | 0.004887 | 0.004899 | pass | pass |
| fine_hold_fmr_rcs | ake_los_p9973 (deg) | 0.005 | 0.002463 | 0.002467 | pass | pass |
| fine_hold_fmr_rcs | rate_stability_p9973 (deg/s) | 0.005 | 0.004955 | 0.005083 | pass | FAIL ⚠ |
| fine_hold_fmr_rcs | power_mean (W) | 2 | 3.609 | 3.618 | FAIL | FAIL |
| fine_hold_img | ape_los_p9973 (deg) | 0.01 | 0.005188 | 0.005189 | pass | pass |
| fine_hold_img | ake_los_p9973 (deg) | 0.005 | 0.002471 | 0.002465 | pass | pass |
| fine_hold_img | rate_stability_p9973 (deg/s) | 0.005 | 0.00366 | 0.003707 | pass | pass |
| fine_hold_img | power_mean (W) | 2 | 5.065 | 5.065 | FAIL | FAIL |
| fine_hold_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| fine_hold_img_lqr | ape_los_p9973 (deg) | 0.01 | 0.004072 | 0.004096 | pass | pass |
| fine_hold_img_lqr | ake_los_p9973 (deg) | 0.005 | 0.002475 | 0.002476 | pass | pass |
| fine_hold_img_lqr | rate_stability_p9973 (deg/s) | 0.005 | 0.006689 | 0.006792 | FAIL | FAIL |
| fine_hold_img_lqr | power_mean (W) | 2 | 5.066 | 5.065 | FAIL | FAIL |
| fine_hold_img_smc | ape_los_p9973 (deg) | 0.01 | 0.01084 | 0.0109 | FAIL | FAIL |
| fine_hold_img_smc | ake_los_p9973 (deg) | 0.005 | 0.002479 | 0.002479 | pass | pass |
| fine_hold_img_smc | rate_stability_p9973 (deg/s) | 0.005 | 0.003469 | 0.003515 | pass | pass |
| fine_hold_img_smc | power_mean (W) | 2 | 5.065 | 5.065 | FAIL | FAIL |
| fine_hold_rw_rcs | ape_los_p9973 (deg) | 0.01 | 0.005189 | 0.005205 | pass | pass |
| fine_hold_rw_rcs | ake_los_p9973 (deg) | 0.005 | 0.002471 | 0.002465 | pass | pass |
| fine_hold_rw_rcs | rate_stability_p9973 (deg/s) | 0.005 | 0.003644 | 0.003666 | pass | pass |
| fine_hold_rw_rcs | power_mean (W) | 2 | 5.037 | 5.037 | FAIL | FAIL |
| fine_hold_vscmg | ape_los_p9973 (deg) | 0.01 | 0.006326 | 0.006341 | pass | pass |
| fine_hold_vscmg | ake_los_p9973 (deg) | 0.005 | 0.002471 | 0.002469 | pass | pass |
| fine_hold_vscmg | rate_stability_p9973 (deg/s) | 0.005 | 0.004639 | 0.004686 | pass | pass |
| fine_hold_vscmg | power_mean (W) | 2 | 5.515 | 5.515 | FAIL | FAIL |
| mission_ais | detumble_time (min) | 284 | 38.16 | 39.34 | pass | pass |
| mission_ais | ape_los_last_orbit (deg) | 10 | 10.89 | 9.597 | FAIL | pass ⚠ REJECTED: differs by 11.8% (limit 5%) |
| mission_ais | ake_los_last_orbit (deg) | 5 | 0.9039 | 1.032 | pass | pass |
| mission_ais | power_margin_last_orbit (W) | 0 | 4.879 | 5.273 | pass | pass REJECTED: differs by 7.5% (limit 5%) |
| mission_cmg | detumble_time (min) | 284 | 57.04 | 57.73 | pass | pass |
| mission_cmg | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004123 | 0.004132 | pass | pass |
| mission_fmr | detumble_time (min) | 284 | 61.38 | 60.96 | pass | pass |
| mission_fmr | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004837 | 0.004764 | pass | pass |
| mission_fmr_rcs | detumble_time (min) | 284 | 61.38 | 60.96 | pass | pass |
| mission_fmr_rcs | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.004837 | 0.004807 | pass | pass |
| mission_img | detumble_time (min) | 284 | 49.69 | 50.21 | pass | pass |
| mission_img | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005384 | 0.005312 | pass | pass |
| mission_img | power_margin_last_orbit (W) | 0 | -1.811 | -1.811 | FAIL | FAIL |
| mission_rw_rcs | detumble_time (min) | 284 | 49.69 | 50.21 | pass | pass |
| mission_rw_rcs | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.005274 | 0.005275 | pass | pass |
| mission_vscmg | detumble_time (min) | 284 | 57.09 | 57.69 | pass | pass |
| mission_vscmg | ape_los_last_half_orbit_p9973 (deg) | 0.01 | 0.006804 | 0.006806 | pass | pass |
| nadir_hold_ais | ape_los_last_orbit (deg) | 10 | 10.78 | 9.947 | FAIL | pass ⚠ REJECTED: differs by 7.7% (limit 5%) |
| nadir_hold_ais | ake_los_last_orbit (deg) | 5 | 1.136 | 1.147 | pass | pass |
| nadir_hold_ais | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| nadir_hold_ais | power_margin_last_orbit (W) | 0 | 5.096 | 5.219 | pass | pass |
| nadir_hold_ais_css | ape_los_last_orbit (deg) | 10 | 10.15 | 15.71 | FAIL | FAIL REJECTED: differs by 35.4% (limit 5%) |
| nadir_hold_ais_css | ake_los_last_orbit (deg) | 5 | 1.605 | 1.099 | pass | pass REJECTED: differs by 10.1% (limit 5%) |
| nadir_hold_ais_css | power_mean (W) | 0.5 | 1.231 | 1.231 | FAIL | FAIL |
| safe_mode_ais | ape_los_last_orbit (deg) | 10 | 13.89 | 13.48 | FAIL | FAIL |
| slew_cmg | settle_time_after_slew (s) | 20 | 5.8 | 5.8 | pass | pass |
| slew_cmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.003726 | 0.003722 | pass | pass |
| slew_fmr | settle_time_after_slew (s) | 20 | 10.2 | 10.2 | pass | pass |
| slew_fmr | ape_los_on_target_p9973 (deg) | 0.01 | 0.005894 | 0.006015 | pass | pass |
| slew_fmr_rcs | settle_time_after_slew (s) | 20 | 10.2 | 10.2 | pass | pass |
| slew_fmr_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.005894 | 0.006076 | pass | pass |
| slew_img | settle_time_after_slew (s) | 20 | 8.9 | 8.9 | pass | pass |
| slew_img | ape_los_on_target_p9973 (deg) | 0.01 | 0.006151 | 0.006183 | pass | pass |
| slew_img_lqr | settle_time_after_slew (s) | 20 | 0 | 0 | pass | pass |
| slew_img_lqr | ape_los_on_target_p9973 (deg) | 0.01 | 0.004619 | 0.004646 | pass | pass |
| slew_img_smc | settle_time_after_slew (s) | 20 | 8.9 | 9 | pass | pass |
| slew_img_smc | ape_los_on_target_p9973 (deg) | 0.01 | 0.01105 | 0.01091 | FAIL | FAIL |
| slew_rw_rcs | settle_time_after_slew (s) | 20 | 8.9 | 8.9 | pass | pass |
| slew_rw_rcs | ape_los_on_target_p9973 (deg) | 0.01 | 0.006168 | 0.006189 | pass | pass |
| slew_vscmg | settle_time_after_slew (s) | 20 | 9 | 8.8 | pass | pass |
| slew_vscmg | ape_los_on_target_p9973 (deg) | 0.01 | 0.007204 | 0.007308 | pass | pass |
| sun_acq_rotor_img | sun_acquisition_time (min) | 95 | 2.208 | 2.208 | pass | pass |
| sun_fine_img | sun_angle_p95 (deg) | 5 | 0.006015 | 0.006045 | pass | pass |
| sun_fine_img | power_margin_orbit (W) | 0 | -1.187 | -1.187 | FAIL | FAIL |
| sun_fine_img | power_mean (W) | 2 | 5.026 | 5.026 | FAIL | FAIL |
| sun_mtq_ais | sun_angle_last_orbit_p95 (deg) | 20 | 88.38 | 88.7 | FAIL | FAIL |
| sun_mtq_ais | power_margin_last_orbit (W) | 0 | 4.794 | 4.797 | pass | pass |
| sun_mtq_ais | power_mean (W) | 0.5 | 1.511 | 1.511 | FAIL | FAIL |
| sun_spin_ais | sun_spin_entry (min) | 95 | 70.52 | 98.12 | pass | FAIL ⚠ REJECTED: differs by 28.1% (limit 5%) |
| sun_spin_ais | sun_angle_last_orbit (deg) | 20 | 40.46 | 42.24 | FAIL | FAIL |
| sun_spin_ais | spin_rate_error_last_orbit (deg/s) | 0.5 | 0.8976 | 0.2169 | FAIL | pass ⚠ REJECTED: differs by 75.8% (limit 5%) |
| sun_spin_ais | sun_spin_share_last_orbit (%) | 90 | 19.41 | 54.35 | FAIL | FAIL REJECTED: differs by 38.8% (limit 5%) |
| sun_spin_ais | power_mean (W) | 0.5 | 1.932 | 1.885 | FAIL | FAIL |
| target_img | ape_los_p9973 (deg) | 0.01 | 0.01721 | 0.01723 | FAIL | FAIL |
| target_img | ake_los_p9973 (deg) | 0.005 | 0.01701 | 0.01701 | FAIL | FAIL |
| target_img | power_mean (W) | 2 | 5.065 | 5.064 | FAIL | FAIL |
