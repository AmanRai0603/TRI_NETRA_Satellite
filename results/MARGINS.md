# Margins of each mode's closed loop (S13.7, T1, DR-ctl-002)

Written by `tools/margins.py`; the relations are the design's (ctl_margin_loops). Each row is one axis of the linearised loop
L(s) = (kp + ki/s + kd s/(tf s + 1)) e^(-s Td) / (J s^n) (n = 2 an attitude loop, n = 1 the detumble's rate loop); Td is one
sample and the hold's half sample; tf the rate filter's lag. Margins are reported, never judged or tuned: the repository
states no limit for any of them. The developer's, unsigned. A '-' is no such margin (no phase crossover, or none to report).

| scenario | mode (law) | axis | J kg m2 | wc rad/s | PM deg | delay margin s (samples) | GM up dB | GM down dB | modulus margin | status |
|---|---|---|---|---|---|---|---|---|---|---|
| agile_slew_cmg | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_cmg | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_cmg | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_fmr_rcs | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_fmr_rcs | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_fmr_rcs | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_img | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_img | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_img | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_rw_rcs | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_rw_rcs | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_rw_rcs | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_vscmg | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_vscmg | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| agile_slew_vscmg | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| detumble_ais | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| detumble_ais | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| detumble_ais | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| detumble_ais_mag | detumble (bdot_mag) | x | 0.0067 | 0.00698 | 89.2 | 223 (223) | 41 | - | 0.987 | margins |
| detumble_ais_mag | detumble (bdot_mag) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 57 | - | 0.998 | margins |
| detumble_ais_mag | detumble (bdot_mag) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 57 | - | 0.998 | margins |
| detumble_img | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| detumble_img | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| detumble_img | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| env_activity_high_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_activity_high_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_activity_high_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_activity_low_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_activity_low_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_activity_low_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_activity_moderate_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_activity_moderate_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_activity_moderate_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_beta_max_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_beta_max_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_beta_max_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_beta_min_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_beta_min_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_beta_min_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_dec | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_dec | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_dec | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_jun | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_jun | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_jun | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_mar | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_mar | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_mar | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_sep | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_sep | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| env_season_img_sep | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_brownout | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_brownout | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_brownout | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_nack | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_nack | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_nack | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_stuck | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_stuck | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_coils_stuck | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_brownout | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_brownout | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_brownout | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_crc | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_crc | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_crc | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_nack | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_nack | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_nack | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_stuck | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_stuck | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gnss_stuck | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_brownout | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_brownout | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_brownout | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_delay | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_delay | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_delay | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_nack | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_nack | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_nack | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_stuck | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_stuck | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_gyro_stuck | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_brownout | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_brownout | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_brownout | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_nack | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_nack | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_nack | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_stuck | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_stuck | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mag_stuck | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_brownout | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_brownout | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_brownout | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_can_error | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_can_error | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_can_error | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_nack | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_nack | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_nack | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_stuck | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_stuck | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_mex_stuck | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_brownout | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_brownout | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_brownout | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_crc | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_crc | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_crc | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_nack | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_nack | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_nack | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_stuck | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_stuck | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_st_stuck | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_brownout | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_brownout | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_brownout | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_nack | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_nack | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_nack | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_stuck | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_stuck | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_bus_sun_stuck | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_clock_jitter_1us | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_clock_jitter_1us | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_clock_jitter_1us | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_clock_jitter_5ms | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_clock_jitter_5ms | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_clock_jitter_5ms | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_coil_ais | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| fault_coil_ais | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| fault_coil_ais | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| fault_gimbal_cmg | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_gimbal_cmg | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_gimbal_cmg | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_gps_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_gps_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_gps_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_gyro_silent | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_gyro_silent | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_gyro_silent | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_st_blind | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_st_blind | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_st_blind | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_st_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_st_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_st_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_valve_rcs | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_valve_rcs | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_valve_rcs | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_wheel_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_wheel_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fault_wheel_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_cmg | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_cmg | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_cmg | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_fmr | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_fmr | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_fmr | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_fmr_rcs | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_fmr_rcs | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_fmr_rcs | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_img_lqr | nadir_fine (lqr) | x | 0.0067 | 2.67 | 7.3 | 0.0477 (0.477) | 2.67 | 12.9 | 0.117 | margins |
| fine_hold_img_lqr | nadir_fine (lqr) | y | 0.042 | 2.67 | 7.3 | 0.0477 (0.477) | 2.67 | 12.9 | 0.117 | margins |
| fine_hold_img_lqr | nadir_fine (lqr) | z | 0.042 | 2.67 | 7.3 | 0.0477 (0.477) | 2.67 | 12.9 | 0.117 | margins |
| fine_hold_img_smc | nadir_fine (smc) | x | 0.0067 | 3.02 | 18.1 | 0.104 (1.04) | 4.31 | - | 0.248 | margins |
| fine_hold_img_smc | nadir_fine (smc) | y | 0.042 | 3.02 | 18.1 | 0.104 (1.04) | 4.31 | - | 0.248 | margins |
| fine_hold_img_smc | nadir_fine (smc) | z | 0.042 | 3.02 | 18.1 | 0.104 (1.04) | 4.31 | - | 0.248 | margins |
| fine_hold_rw_rcs | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_rw_rcs | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_rw_rcs | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_vscmg | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_vscmg | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| fine_hold_vscmg | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_ais | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| mission_ais | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_ais | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_cmg | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| mission_cmg | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_cmg | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_cmg | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_cmg | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_cmg | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_fmr | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| mission_fmr | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_fmr | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_fmr | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_fmr | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_fmr | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_fmr_rcs | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| mission_fmr_rcs | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_fmr_rcs | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_fmr_rcs | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_fmr_rcs | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_fmr_rcs | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_img | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| mission_img | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_img | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_img | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_img | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_img | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_rw_rcs | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| mission_rw_rcs | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_rw_rcs | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_rw_rcs | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_rw_rcs | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_rw_rcs | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_vscmg | detumble (bdot_gyro) | x | 0.0067 | 0.00698 | 89.4 | 224 (224) | 43.5 | - | 0.99 | margins |
| mission_vscmg | detumble (bdot_gyro) | y | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_vscmg | detumble (bdot_gyro) | z | 0.042 | 0.00111 | 89.9 | 1.41e+03 (1.41e+03) | 59.5 | - | 0.998 | margins |
| mission_vscmg | nadir_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_vscmg | nadir_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| mission_vscmg | nadir_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| slew_cmg | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_cmg | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_cmg | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_fmr | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_fmr | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_fmr | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_fmr_rcs | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_fmr_rcs | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_fmr_rcs | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_img | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_img | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_img | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_img_lqr | slew_fine (lqr) | x | 0.0067 | 2.67 | 7.3 | 0.0477 (0.477) | 2.67 | 12.9 | 0.117 | margins |
| slew_img_lqr | slew_fine (lqr) | y | 0.042 | 2.67 | 7.3 | 0.0477 (0.477) | 2.67 | 12.9 | 0.117 | margins |
| slew_img_lqr | slew_fine (lqr) | z | 0.042 | 2.67 | 7.3 | 0.0477 (0.477) | 2.67 | 12.9 | 0.117 | margins |
| slew_img_smc | slew_fine (smc) | x | 0.0067 | 2.04 | 31.4 | 0.268 (2.68) | 8.54 | - | 0.429 | margins |
| slew_img_smc | slew_fine (smc) | y | 0.042 | 2.04 | 31.4 | 0.268 (2.68) | 8.54 | - | 0.429 | margins |
| slew_img_smc | slew_fine (smc) | z | 0.042 | 2.04 | 31.4 | 0.268 (2.68) | 8.54 | - | 0.429 | margins |
| slew_rw_rcs | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_rw_rcs | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_rw_rcs | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_vscmg | slew_fine (pid) | x | 0.0067 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_vscmg | slew_fine (pid) | y | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| slew_vscmg | slew_fine (pid) | z | 0.042 | 1.69 | 33.3 | 0.345 (3.45) | 10.2 | 21.2 | 0.475 | margins |
| sun_fine_img | sun_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| sun_fine_img | sun_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| sun_fine_img | sun_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| target_img | target_fine (pid) | x | 0.0067 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| target_img | target_fine (pid) | y | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |
| target_img | target_fine (pid) | z | 0.042 | 2.9 | 19.7 | 0.119 (1.19) | 4.75 | 28.5 | 0.27 | margins |

## Modes with no margin row

- detumble_ais_bangbang, detumble: no linear loop: bdot_bangbang is not a linear law (a relay, or a gain in other units)
- detumble_rcs, detumble_rcs: outside DR-ctl-002's four modes (detumble, nadir hold, fine hold, slew): no attitude loop closed on a margin here
- env_activity_high_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- env_activity_low_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- env_activity_moderate_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- env_beta_max_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- env_beta_min_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- env_season_ais_dec, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- env_season_ais_jun, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- env_season_ais_mar, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- env_season_ais_sep, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- fault_clock_step_back, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- fault_clock_step_back, sun_mtq: outside DR-ctl-002's four modes (detumble, nadir hold, fine hold, slew): no attitude loop closed on a margin here
- fault_clock_step_fwd, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- fault_clock_step_fwd, sun_mtq: outside DR-ctl-002's four modes (detumble, nadir hold, fine hold, slew): no attitude loop closed on a margin here
- fault_fsw_reset_day30, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- fault_fsw_reset_day30, sun_mtq: outside DR-ctl-002's four modes (detumble, nadir hold, fine hold, slew): no attitude loop closed on a margin here
- fault_gyro_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- mission_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- nadir_hold_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- nadir_hold_ais_css, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- safe_mode_ais, nadir_mtq (mtq_pd): Floquet, max |mu| 0.5435, certified (the stored certificate)
- sun_acq_rotor_img, sun_acq_rotor: outside DR-ctl-002's four modes (detumble, nadir hold, fine hold, slew): no attitude loop closed on a margin here
- sun_mtq_ais, sun_mtq: outside DR-ctl-002's four modes (detumble, nadir hold, fine hold, slew): no attitude loop closed on a margin here
- sun_spin_ais, detumble: no linear loop: genbdot_l1 is not a linear law (a relay, or a gain in other units)
- sun_spin_ais, spinup: outside DR-ctl-002's four modes (detumble, nadir hold, fine hold, slew): no attitude loop closed on a margin here
