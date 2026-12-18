# Design loop: ais_img_3u

Owner: Agastya. `tools/pipeline.py ais_img_3u` — sizing (Rust, adcs-design) -> SILS mode matrix (Rust engine, POP in the loop,
C flight software) -> assess -> converge, repeated until nothing is left to change; then select, dispatch, Monte Carlo and
soft OILS of the selected configuration. Flow: `docs/figures/flow_design_to_hils.svg`, method: `docs/DESIGN_LOOP.md`.

**Selected: `mtq_fmr_rcs` — Magnetorquers + fluid loop + N2O cold-gas RCS — closest (not feasible)**, converged after 11 iteration(s). Knowledge class: fine. Sensors: star_tracker, magnetometer, sun_sensors, gyro, gnss, earth_sensor.

Open requirement gaps of the selected family (what the case must relax, or the next design lever):

- detumble: power_peak (power)
- sun_referencing: power_mean (power)
- nadir_pointing: power_mean (power)
- budget: mass_kg 15.1 > 1.85
- budget: volume_L 1.39 > 1
- fault: rotor_fail: ape_los_p9973, ake_los_p9973
- fault: gyro_bias_step: ape_los_p9973, ake_los_p9973
- blocked by mass: redundancy (mtq_fmr_rcs): fault: rotor_fail: ape_los_p9973, ake_los_p9973 -> a spare fluid ring, skewed, that stands in for any one ring (mtq_fmr 14.5 -> 22.2 kg > 1.85 (req.mass); mtq_fmr_rcs 15.1 -> 22.8 kg > 1.85 (req.mass))

## Iterations

| iteration | knobs | options feasible | selected | changes | blocked |
|---:|---|---:|---|---|---|
| 1 | laws as written | 9/25 | mtq_fmr (closest (not feasible)) | nadir_pointing/fmr+mtq: fly every pointing algorithm<br>nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 0.1 -> 0.3 kg/W)<br>nadir_pointing/fmr+rcs: fly every pointing algorithm<br>nadir_pointing/mtq: fly every mtq_pointing algorithm<br>sun_acquisition/mtq: fly every sun_acquisition algorithm<br>sun_referencing/fmr+mtq: fly every pointing algorithm<br>sun_referencing/fmr+rcs: fly every pointing algorithm<br>sun_referencing/mtq: fly every mtq_pointing algorithm | 12 |
| 2 | pump lambda 0.3 kg/W | 9/25 | mtq_fmr_rcs (closest (not feasible)) | rate stability: gyro noise x1 -> x0.3 (fibre-optic class)<br>nadir_pointing/mtq: tune every mtq_pointing law's gains, min over the gains of the worst seed (Bruni & Celani 2017)<br>sun_acquisition/mtq: tune every sun_acquisition law's gains, min over the gains of the worst seed (Bruni & Celani 2017)<br>sun_referencing/fmr+mtq: fluid-loop flow sensor 2 -> 0.5 mm/s (1 sigma)<br>sun_referencing/mtq: tune every mtq_pointing law's gains, min over the gains of the worst seed (Bruni & Celani 2017) | 15 |
| 3 | pump lambda 0.3 kg/W, flow sensor 0.5 mm/s, gyro noise x0.3 | 8/25 | mtq_fmr (closest (not feasible)) | rate stability: gyro noise x0.3 -> x0.1 (fibre-optic class)<br>mtqp: authority x1 -> x1.5 (performance) | 16 |
| 4 | mtqp x1.5, pump lambda 0.3 kg/W, flow sensor 0.5 mm/s, gyro noise x0.1 | 2/25 | mtq_fmr (closest (not feasible)) | mtqp: authority back to x1 (no improvement)<br>nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 0.3 -> 0.9 kg/W) | 21 |
| 5 | mtqp x1, pump lambda 0.9 kg/W, flow sensor 0.5 mm/s, gyro noise x0.1 | 3/25 | mtq (closest (not feasible)) | nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 0.9 -> 2.7 kg/W) | 21 |
| 6 | mtqp x1, pump lambda 2.7 kg/W, flow sensor 0.5 mm/s, gyro noise x0.1 | 3/25 | mtq (closest (not feasible)) | nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 2.7 -> 3 kg/W) | 21 |
| 7 | mtqp x1, pump lambda 3 kg/W, flow sensor 0.5 mm/s, gyro noise x0.1 | 3/25 | mtq (closest (not feasible)) | mass (mtq): gyro noise x0.1 -> x0.3 (a lighter gyro) | 25 |
| 8 | mtqp x1, pump lambda 3 kg/W, flow sensor 0.5 mm/s, gyro noise x0.3 | 9/25 | mtq_fmr (closest (not feasible)) | rate stability: gyro noise x0.3 -> x0.1 (fibre-optic class)<br>nadir_pointing/fmr+rcs: fluid-loop flow sensor 0.5 -> 0.125 mm/s (1 sigma)<br>mass lever gyro_grade undone: it broke sun_acquisition/mtq | 14 |
| 9 | mtqp x1, pump lambda 3 kg/W, flow sensor 0.125 mm/s, gyro noise x0.1 | 3/25 | mtq_fmr (closest (not feasible)) | mass (mtq): one star-tracker head instead of two | 23 |
| 10 | mtqp x1, pump lambda 3 kg/W, 1 ST head, flow sensor 0.125 mm/s, gyro noise x0.1 | 7/25 | mtq_fmr (closest (not feasible)) | nadir_pointing/fmr+mtq: fluid-loop flow sensor 0.125 -> 0.05 mm/s (1 sigma)<br>mass lever st_heads undone: it broke sun_acquisition/mtq, requirement violation 4.38e+03 -> 6.59e+03 | 15 |
| 11 | mtqp x1, pump lambda 3 kg/W, flow sensor 0.05 mm/s, gyro noise x0.1 | 3/25 | mtq_fmr (closest (not feasible)) | — | 22 |

Why the loop stopped (nothing left that a knob can change):

- detumble/rcs: power fails at the sized authority (rcs); the part's standby power is the floor
- mass (mtq): no lever left (detumble: power_peak (power) sun_referencing: sun_ape_p9973 (performance) nadir_pointing: ape_los_p9973 (performance), rate_stability_p9973 (performance), power_mean (power) budget: mass_kg 2.17 > 1.85)
- mtqp: more authority did not reduce the performance violation (1.98e+03 -> 4.63e+03); kept at x1
- nadir_pointing/cmg+mtq: power fails at the sized authority (cmg); the part's standby power is the floor
- nadir_pointing/cmg+rcs: power fails at the sized authority (cmg); the part's standby power is the floor
- nadir_pointing/fmr+mtq: power fails with the pump at lambda 3 kg/W (bound)
- nadir_pointing/fmr+rcs: power is the thrusters' valve power (RCS dumping), not the pump
- nadir_pointing/mtq: performance and power both fail — no authority change helps
- nadir_pointing/rw+mtq: power fails at the sized authority (rw); the part's standby power is the floor
- nadir_pointing/rw+rcs: power fails at the sized authority (rw); the part's standby power is the floor
- nadir_pointing/vscmg+mtq: power fails at the sized authority (vscmg); the part's standby power is the floor
- nadir_pointing/vscmg+rcs: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_acquisition/cmg: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_acquisition/vscmg: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_referencing/cmg+mtq: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_referencing/cmg+rcs: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_referencing/fmr+mtq: power fails with the pump at lambda 3 kg/W (bound)
- sun_referencing/fmr+rcs: power is the thrusters' valve power (RCS dumping), not the pump
- sun_referencing/rw+mtq: power fails at the sized authority (rw); the part's standby power is the floor
- sun_referencing/rw+rcs: power fails at the sized authority (rw); the part's standby power is the floor
- sun_referencing/vscmg+mtq: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_referencing/vscmg+rcs: power fails at the sized authority (vscmg); the part's standby power is the floor

## Every configuration compared (last iteration)

Selection rule (node `select`, docs/NODES.md): least mass_kg, then power_W, then volume_L, then simplicity among feasible solution families; a single fault the family does not survive is a gap (select.fault_policy gap). The benchmarks are ranked by the same rule; best benchmark: **`mtq_rw`** (closest (not feasible)).

| family | role | rank | feasible | mass [kg] | power [W] | volume [L] | momentum actuator | gaps |
|---|---|---:|---|---:|---:|---:|---|---|
| mtq | solution | — | no | 2.167 | 6.78 | 0.019 | coils only | detumble: power_peak (power); sun_referencing: sun_ape_p9973 (performance); nadir_pointing: ape_los_p9973 (performance), rate_stability_p9973 (performance), power_mean (power); budget: mass_kg 2.17 > 1.85; fault: st_head_fail: ake_los_p9973; fault: gyro_bias_step: ake_los_p9973 |
| mtq_fmr | solution | — | no | 14.489 | 8.15 | 0.547 | fluid loop (3 rings) | detumble: power_peak (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 14.5 > 1.85; fault: rotor_fail: ape_los_p9973, ake_los_p9973; fault: gyro_bias_step: ape_los_p9973, ake_los_p9973 |
| mtq_fmr_rcs | solution | — | no | 15.117 | 8.20 | 1.394 | fluid loop (3 rings) | detumble: power_peak (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 15.1 > 1.85; budget: volume_L 1.39 > 1; fault: rotor_fail: ape_los_p9973, ake_los_p9973; fault: gyro_bias_step: ape_los_p9973, ake_los_p9973; blocked by mass: redundancy (mtq_fmr_rcs): fault: rotor_fail: ape_los_p9973, ake_los_p9973 -> a spare fluid ring, skewed, that stands in for any one ring (mtq_fmr 14.5 -> 22.2 kg > 1.85 (req.mass); mtq_fmr_rcs 15.1 -> 22.8 kg > 1.85 (req.mass)) |
| mtq_rw | benchmark | — | no | 2.617 | 7.11 | 0.244 | CAT-ROCKET-LAB-RW-0-01 x3 | detumble: power_peak (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 2.62 > 1.85 |
| mtq_rw_rcs | benchmark | — | no | 3.244 | 7.16 | 1.091 | CAT-ROCKET-LAB-RW-0-01 x3 | detumble: power_peak (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 3.24 > 1.85; budget: volume_L 1.09 > 1 |
| mtq_cmg | benchmark | — | no | 3.667 | 10.78 | 0.819 | CAT-TENSOR-TECH-ADCS400 x4 | detumble: power_peak (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 3.67 > 1.85 |
| mtq_vscmg | benchmark | — | no | 3.667 | 10.78 | 0.819 | CAT-TENSOR-TECH-ADCS400-VSCMG x4 | detumble: power_peak (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 3.67 > 1.85 |
| mtq_cmg_rcs | benchmark | — | no | 4.294 | 10.83 | 1.666 | CAT-TENSOR-TECH-ADCS400 x4 | detumble: power_peak (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 4.29 > 1.85; budget: volume_L 1.67 > 1 |
| mtq_vscmg_rcs | benchmark | — | no | 4.294 | 10.83 | 1.666 | CAT-TENSOR-TECH-ADCS400-VSCMG x4 | detumble: power_peak (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 4.29 > 1.85; budget: volume_L 1.67 > 1 |

## Selected methods (mtq_fmr_rcs)

| mode | option | feasible | objective | algorithms | failing |
|---|---|---|---:|---|---|
| detumble | rcs | no | 1.092 detumble_time | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2, thrusters=rcs_pwm | power_peak |
| sun_acquisition | fmr | yes | 2.275 sun_acquisition_time | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2 | — |
| sun_referencing | fmr+rcs | no | 0.006081 sun_ape_p9973 | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2, thrusters=rcs_pwm | power_mean |
| nadir_pointing | fmr+mtq | no | 0.003851 ape_los_p9973 | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2 | power_mean |

## Every solution family flown as the mission (node `family_missions`)

Detumble -> Sun acquisition -> nadir with each family's best methods from the loop, C flight software (C = Rust bit for bit), and the Monte Carlo pass rate of each requirement metric.

| family | selected | feasible | mass [kg] | methods | detumble_time | ape_los_p9973 | ake_los_p9973 | power_mean | C = Rust | MC pass rates |
|---|---|---|---:|---|---:|---:|---:|---:|---|---|
| mtq | no | no | 2.167 | detumble=mtq, sun_acquisition=mtq, sun_referencing=mtq, nadir_pointing=mtq | 56.32 ✓ | 24.36 ✗ | 0.006136 ✗ | 5.551 ✓ | True | detumble_time 100 %; ape_los_p9973 0 %; ake_los_p9973 67 %; power_mean 100 % |
| mtq_fmr | no | no | 14.489 | detumble=mtq, sun_acquisition=fmr, sun_referencing=fmr+mtq, nadir_pointing=fmr+mtq | 56.33 ✓ | 24.4 ✗ | 0.05426 ✗ | 5.282 ✓ | True | detumble_time 100 %; ape_los_p9973 67 %; ake_los_p9973 67 %; power_mean 100 % |
| mtq_fmr_rcs | yes | no | 15.117 | detumble=rcs, sun_acquisition=fmr, sun_referencing=fmr+rcs, nadir_pointing=fmr+mtq | 2.042 ✓ | 0.003863 ✓ | 0.001458 ✓ | 5.047 ✓ | True | detumble_time 100 %; ape_los_p9973 100 %; ake_los_p9973 100 %; power_mean 100 % |

## Coils only: every law of the literature, each at its best gains (nodes `matrix` + `tune`)

Each law's result is its worst seed at the gains that make that worst seed best (Bruni & Celani's min-max); the laws are listed by mode, best first. Sources: docs/MTQ_LITERATURE.md.

| mode | law | paper | best gains | feasible | objective (worst seed) | failing |
|---|---|---|---|---|---:|---|
| sun_acquisition | sunspin_damped | P11 -> P5, R_z floor | spin_rate_dps 4, ss_gain 0.3 | yes | 94.17 sun_acquisition_time | — |
| sun_acquisition | sunspin_l1l2 | P11 UPMSat-2 -> P5 He et al. 2023 | spin_rate_dps 2, ss_gain 3 | no | 84.52 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sunspin_l1l2_e2 | P11 -> P5, eclipse E2 | spin_rate_dps 4, ss_gain 1 | no | 100.9 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sun_boresight_celani2026 | P8 Celani 2026 | nominal | no | 103.4 sun_acquisition_time | sun_angle_p95, sun_acquisition_time |
| sun_acquisition | sunspin_deruiter2011 | P11 -> P2 de Ruiter 2011 | spin_rate_dps 4, ss_gain 0.3 | no | 109.4 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_referencing | mtq_celani2026 | P8 Celani 2026 | mtq_gain_p 4, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 19.81 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_tango2013 | P3 TANGO 2013 (flown) | mtq_gain_p 0.25, mtq_gain_d 4, handover_out_dps 0.25 | no | 55.13 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_celani2015 | P4 Celani 2015 | mtq_gain_p 0.25, mtq_gain_d 4, handover_out_dps 0.25 | no | 67.95 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_avanzini2021 | P16 Avanzini et al. 2021 | mtq_gain_p 0.25, mtq_gain_d 4, handover_out_dps 0.25 | no | 67.95 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_lovera2004 | P1 Lovera & Astolfi 2004 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 136.4 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_rate_damp | baseline rate damping | nominal | no | 154.9 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_smc | baseline SMC | nominal | no | 170.7 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_lqr | baseline LQR | nominal | no | 176.8 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_pd | baseline PD | nominal | no | 178.6 sun_ape_p9973 | sun_ape_p9973 |
| nadir_pointing | mtq_celani2026 | P8 Celani 2026 | mtq_gain_p 1, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 43.52 ape_los_p9973 | ape_los_p9973, rate_stability_p9973, power_mean |
| nadir_pointing | mtq_celani2015 | P4 Celani 2015 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 45.98 ape_los_p9973 | ape_los_p9973, rate_stability_p9973, power_mean |
| nadir_pointing | mtq_lovera2004 | P1 Lovera & Astolfi 2004 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | no | 71.78 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973, power_mean |
| nadir_pointing | mtq_tango2013 | P3 TANGO 2013 (flown) | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.5 | no | 99.44 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973, power_mean |
| nadir_pointing | mtq_rate_damp | baseline rate damping | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | no | 109.9 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973, power_mean |
| nadir_pointing | mtq_avanzini2021 | P16 Avanzini et al. 2021 | mtq_gain_p 4, mtq_gain_d 1, handover_out_dps 0.25 | no | 139 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973, power_mean |
| nadir_pointing | mtq_pd | baseline PD | nominal | no | 142.6 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973, power_mean |
| nadir_pointing | mtq_lqr | baseline LQR | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | no | 169.2 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973, power_mean |
| nadir_pointing | mtq_smc | baseline SMC | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | no | 173.8 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973, power_mean |

## Coils-only nadir loop certificate (node `certify`, Floquet multipliers, Celani 2026's method)

The loop linearised about nadir with the gyroscopic and gravity-gradient terms, the coil duty and the field along one orbit; all |mu| < 1 certifies the periodic loop (a boresight law keeps one multiplier at 1 by design).

| law | gains | max abs(mu) | certified |
|---|---|---:|---|
| mtq_pd | nominal | 4.9033 | no |
| mtq_rate_damp | nominal | 1.9820 | no |
| mtq_lovera2004 | nominal | 4.8218 | no |
| mtq_celani2015 | nominal | 2.4125 | no |
| mtq_avanzini2021 | nominal | 7.0389 | no |
| mtq_celani2026 (dispatched) | {'mtq_gain_p': 1.0, 'mtq_gain_d': 0.25} | 4.1581 | no |
| mtq_tango2013 | nominal | 7.1476 | no |

## Mode matrix (last iteration, best algorithm per option)

| mode | option | algorithm | feasible | objective | failing (cause) |
|---|---|---|---|---:|---|
| detumble | mtq | default | no | 55.36 | power_peak (power) |
| detumble | rcs | default | no | 1.092 | power_peak (power) |
| nadir_pointing | cmg+mtq | default | no | 0.001286 | power_mean (power) |
| nadir_pointing | cmg+rcs | default | no | 0.001299 | power_mean (power) |
| nadir_pointing | fmr+mtq | pid@bw2.5 | no | 0.003851 | power_mean (power) |
| nadir_pointing | fmr+rcs | pid@bw2.5 | no | 0.0039 | power_mean (power) |
| nadir_pointing | mtq | mtq_celani2026@mtq_gain_p=1,mtq_gain_d=0.25,handover_out_dps=0.25 | no | 43.52 | ape_los_p9973 (performance), rate_stability_p9973 (performance), power_mean (power) |
| nadir_pointing | rw+mtq | default | no | 0.003883 | power_mean (power) |
| nadir_pointing | rw+rcs | default | no | 0.003866 | power_mean (power) |
| nadir_pointing | vscmg+mtq | default | no | 0.001724 | power_mean (power) |
| nadir_pointing | vscmg+rcs | default | no | 0.00172 | power_mean (power) |
| sun_acquisition | cmg | default | no | 2.275 | power_mean (power) |
| sun_acquisition | fmr | default | yes | 2.275 | — |
| sun_acquisition | mtq | sunspin_damped@spin_rate_dps=4,ss_gain=0.3 | yes | 94.17 | — |
| sun_acquisition | rw | default | yes | 2.258 | — |
| sun_acquisition | vscmg | default | no | 2.375 | power_mean (power) |
| sun_referencing | cmg+mtq | default | no | 0.00478 | power_mean (power) |
| sun_referencing | cmg+rcs | default | no | 0.004777 | power_mean (power) |
| sun_referencing | fmr+mtq | pid@bw4 | no | 0.006122 | power_mean (power) |
| sun_referencing | fmr+rcs | pid@bw4 | no | 0.006081 | power_mean (power) |
| sun_referencing | mtq | mtq_celani2026@mtq_gain_p=4,mtq_gain_d=0.25,handover_out_dps=0.25 | no | 19.81 | sun_ape_p9973 (performance) |
| sun_referencing | rw+mtq | default | no | 0.006979 | power_mean (power) |
| sun_referencing | rw+rcs | default | no | 0.007005 | power_mean (power) |
| sun_referencing | vscmg+mtq | default | no | 0.005348 | power_mean (power) |
| sun_referencing | vscmg+rcs | default | no | 0.005343 | power_mean (power) |

## Monte Carlo of the dispatched mission (12 runs; dispersions: inertia, residual_dipole, ltan_h, alt_km, cm_offset, solar_flux, kp, accommodation, reflectivity, arg_lat_deg, inertia_products, epoch_days)

| metric | req | mean ± std | [min, max] | pass rate |
|---|---:|---|---|---:|
| detumble_time (min) | 284 | 1.619 ± 0.511 | [0.975, 2.142] | 100 % |
| ape_los_p9973 (deg) | 0.01 | 0.003625 ± 0.000215 | [0.003273, 0.003998] | 100 % |
| ake_los_p9973 (deg) | 0.005 | 0.001498 ± 0.000484 | [0.0009761, 0.002689] | 100 % |
| power_mean (W) | 6 | 5.197 ± 0.159 | [5.024, 5.453] | 100 % |
| power_peak (W) | — | 8.458 ± 0.288 | [8.036, 8.914] | — |
| propellant (g) | — | 0.1187 ± 0.0466 | [0.06693, 0.2013] | — |

## SILS and soft OILS of the dispatched mission

The same scenario, product and blob: in-process C (SILS) and the flight software as Cortex-M4F firmware in QEMU,
C and Rust builds, with exact per-step instruction counts and the command latency applied (docs/SOFT_OILS.md).

| metric | req | SILS | soft OILS (C on M4F) | soft OILS (Rust on M4F) |
|---|---:|---:|---:|---:|
| detumble_time | 284 | 2.042 ✓ | 1.125 ✓ | 1.158 ✓ |
| ape_los_p9973 | 0.01 | 0.003863 ✓ | 0.004471 ✓ | 0.004757 ✓ |
| ake_los_p9973 | 0.005 | 0.001458 ✓ | 0.001547 ✓ | 0.001594 ✓ |
| power_mean | 6 | 5.047 ✓ | 5.08 ✓ | 5.053 ✓ |
| power_peak | — | 8.084  | 8.139  | 8.15  |
| propellant | — | 0.08031  | 0.08757  | 0.09178  |

| OBC build | instructions/step mean / max | exec max [ms] | latency mean / max [ms] | CPU load max | overruns |
|---|---:|---:|---:|---:|---:|
| C (arm-none-eabi-gcc -O2) | 5.331e+05 / 1.915e+06 | 14.252 | 5.266 / 15.551 | 14.3 % | 0 |
| Rust (thumbv7em-none-eabihf) | 7.368e+05 / 2.695e+06 | 20.051 | 6.781 / 21.350 | 20.1 % | 0 |

Dispatch: `dist/dispatch/ais_img_3u/mtq_fmr_rcs/converged` (blob, sized products, BUILD.md). C = Rust flight software bitwise on the engine: True.

