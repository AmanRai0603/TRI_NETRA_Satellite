# Design loop: ais_3u

Owner: Agastya. `tools/pipeline.py ais_3u` — sizing (Rust, adcs-design) -> SILS mode matrix (Rust engine, POP in the loop,
C flight software) -> assess -> converge, repeated until nothing is left to change; then select, dispatch, Monte Carlo and
soft OILS of the selected configuration. Flow: `docs/figures/flow_design_to_hils.svg`, method: `docs/DESIGN_LOOP.md`.

**Selected: `mtq_fmr` — Magnetorquers + fluid momentum loop — closest (not feasible)**, converged after 5 iteration(s). Knowledge class: coarse. Sensors: magnetometer, sun_sensors, gyro, gnss, earth_sensor.

Open requirement gaps of the selected family (what the case must relax, or the next design lever):

- detumble: power_peak (power)
- budget: mass_kg 14.8 > 1.6
- budget: mass_kg not closed: electronics, harness and brackets not stated

## Iterations

| iteration | knobs | options feasible | selected | changes | blocked |
|---:|---|---:|---|---|---|
| 1 | laws as written | 5/25 | mtq (closest (not feasible)) | nadir_pointing/fmr+mtq: fly every pointing algorithm<br>nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 0.1 -> 0.3 kg/W)<br>nadir_pointing/fmr+rcs: fly every pointing algorithm<br>nadir_pointing/mtq: fly every mtq_pointing algorithm<br>sun_acquisition/mtq: fly every sun_acquisition algorithm<br>sun_referencing/fmr+mtq: fly every pointing algorithm<br>sun_referencing/fmr+rcs: fly every pointing algorithm<br>sun_referencing/mtq: fly every mtq_pointing algorithm<br>mtqp: authority x1 -> x0.75 (power) | 12 |
| 2 | mtqp x0.75, pump lambda 0.3 kg/W | 7/25 | mtq_fmr_rcs (closest (not feasible)) | nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 0.3 -> 0.9 kg/W)<br>nadir_pointing/mtq: thin margin (8.18 of 10): tune every mtq_pointing law's gains (Bruni & Celani 2017)<br>sun_acquisition/mtq: thin margin (91.4 of 95): tune every sun_acquisition law's gains (Bruni & Celani 2017)<br>sun_referencing/fmr+mtq: fluid-loop flow sensor 2 -> 0.5 mm/s (1 sigma)<br>sun_referencing/mtq: tune every mtq_pointing law's gains, min over the gains of the worst seed (Bruni & Celani 2017)<br>mtqp: authority x0.75 -> x0.5625 (power) | 13 |
| 3 | mtqp x0.562, pump lambda 0.9 kg/W, flow sensor 0.5 mm/s | 9/25 | mtq_fmr (closest (not feasible)) | mtqp: authority x0.5625 -> x0.5 (power) | 14 |
| 4 | mtqp x0.5, pump lambda 0.9 kg/W, flow sensor 0.5 mm/s | 9/25 | mtq_fmr (closest (not feasible)) | — | 15 |
| 5 | mtqp x0.5, pump lambda 0.9 kg/W, flow sensor 0.5 mm/s | 9/25 | mtq_fmr (closest (not feasible)) | — | 15 |

**Redundancy (node `faults`) after iteration 4:** `mtq_fmr` did not survive fault: rotor_fail: power_mean. redundancy (mtq_fmr): fault: rotor_fail: power_mean -> a spare fluid ring, skewed, that stands in for any one ring

Why the loop stopped (nothing left that a knob can change):

- detumble/rcs: power fails at the sized authority (rcs); the part's standby power is the floor
- mass (mtq_fmr): no lever left (detumble: power_peak (power) budget: mass_kg 14.8 > 1.6 budget: mass_kg not closed: electronics, harness and brackets not stated)
- mtqp: authority at its lower bound (x0.5)
- nadir_pointing/cmg+mtq: power fails at the sized authority (cmg); the part's standby power is the floor
- nadir_pointing/cmg+rcs: power fails at the sized authority (cmg); the part's standby power is the floor
- nadir_pointing/fmr+rcs: power is the thrusters' valve power (RCS dumping), not the pump
- nadir_pointing/vscmg+mtq: power fails at the sized authority (vscmg); the part's standby power is the floor
- nadir_pointing/vscmg+rcs: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_acquisition/cmg: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_acquisition/vscmg: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_referencing/cmg+mtq: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_referencing/cmg+rcs: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_referencing/fmr+rcs: power is the thrusters' valve power (RCS dumping), not the pump
- sun_referencing/vscmg+mtq: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_referencing/vscmg+rcs: power fails at the sized authority (vscmg); the part's standby power is the floor

## Every configuration compared (last iteration)

Selection rule (node `select`, docs/NODES.md): least mass_kg, then power_W, then volume_L, then simplicity among feasible solution families; a single fault the family does not survive is a gap (select.fault_policy gap). The benchmarks are ranked by the same rule; best benchmark: **`mtq_rw`** (closest (not feasible)).

| family | role | rank | feasible | mass [kg] | power [W] | volume [L] | momentum actuator | gaps |
|---|---|---:|---|---:|---:|---:|---|---|
| mtq | solution | — | no | 0.424 | 1.85 | 0.010 | coils only | detumble: power_peak (power); sun_acquisition: sun_acquisition_time (performance), sun_angle_p95 (performance); sun_referencing: sun_ape_p9973 (performance); budget: mass_kg not closed: electronics, harness and brackets not stated; fault: coil_fail: ape_los_p9973; fault: gyro_bias_step: ape_los_p9973 |
| mtq_fmr | solution | — | no | 14.765 | 6.54 | 0.672 | fluid loop (3 rings) | detumble: power_peak (power); budget: mass_kg 14.8 > 1.6; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_fmr_rcs | solution | — | no | 15.360 | 6.59 | 1.674 | fluid loop (3 rings) | detumble: power_peak (power); budget: mass_kg 15.4 > 1.6; budget: volume_L 1.67 > 1; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_rw | benchmark | — | no | 1.020 | 2.43 | 0.245 | CAT-ROCKET-LAB-RW-0-01 x3 | detumble: power_peak (power); budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_rw_rcs | benchmark | — | no | 1.614 | 2.48 | 1.247 | CAT-ROCKET-LAB-RW-0-01 x3 | detumble: power_peak (power); budget: mass_kg 1.61 > 1.6; budget: volume_L 1.25 > 1; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_cmg | benchmark | — | no | 1.902 | 6.10 | 0.820 | CAT-TENSOR-TECH-ADCS400 x4 | detumble: power_peak (power); sun_acquisition: power_mean (power); sun_referencing: power_mean (power); budget: mass_kg 1.9 > 1.6; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_vscmg | benchmark | — | no | 1.902 | 6.10 | 0.820 | CAT-TENSOR-TECH-ADCS400-VSCMG x4 | detumble: power_peak (power); sun_acquisition: power_mean (power); sun_referencing: power_mean (power); budget: mass_kg 1.9 > 1.6; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_cmg_rcs | benchmark | — | no | 2.496 | 6.15 | 1.822 | CAT-TENSOR-TECH-ADCS400 x4 | detumble: power_peak (power); sun_acquisition: power_mean (power); sun_referencing: power_mean (power); budget: mass_kg 2.5 > 1.6; budget: volume_L 1.82 > 1; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_vscmg_rcs | benchmark | — | no | 2.496 | 6.15 | 1.822 | CAT-TENSOR-TECH-ADCS400-VSCMG x4 | detumble: power_peak (power); sun_acquisition: power_mean (power); sun_referencing: power_mean (power); budget: mass_kg 2.5 > 1.6; budget: volume_L 1.82 > 1; budget: mass_kg not closed: electronics, harness and brackets not stated |

## Selected methods (mtq_fmr)

| mode | option | feasible | objective | algorithms | failing |
|---|---|---|---:|---|---|
| detumble | mtq | no | 50.67 detumble_time | attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, sun_acquisition=sunspin_l1l2 | power_peak |
| sun_acquisition | fmr | yes | 2.275 sun_acquisition_time | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2 | — |
| sun_referencing | fmr+mtq | yes | 0.4067 sun_ape_p9973 | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2 | — |
| nadir_pointing | fmr+mtq | yes | 0.1499 ape_los_p9973 | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2 | — |

## Every solution family flown as the mission (node `family_missions`)

Detumble -> Sun acquisition -> nadir with each family's best methods from the loop, C flight software (C = Rust bit for bit), and the Monte Carlo pass rate of each requirement metric.

| family | selected | feasible | mass [kg] | methods | detumble_time | ape_los_p9973 | ake_los_p9973 | power_mean | C = Rust | MC pass rates |
|---|---|---|---:|---|---:|---:|---:|---:|---|---|
| mtq | no | no | 0.424 | detumble=mtq, sun_acquisition=mtq, sun_referencing=mtq, nadir_pointing=mtq | 51.81 ✓ | 7.266 ✓ | 0.1746 ✓ | 1.648 ✓ | True | detumble_time 100 %; ape_los_p9973 33 %; ake_los_p9973 100 %; power_mean 100 % |
| mtq_fmr | yes | no | 14.765 | detumble=mtq, sun_acquisition=fmr, sun_referencing=fmr+mtq, nadir_pointing=fmr+mtq | 50.83 ✓ | 0.1657 ✓ | 0.1683 ✓ | 1.795 ✓ | True | detumble_time 100 %; ape_los_p9973 100 %; ake_los_p9973 100 %; power_mean 100 % |
| mtq_fmr_rcs | no | no | 15.360 | detumble=rcs, sun_acquisition=fmr, sun_referencing=fmr+mtq, nadir_pointing=fmr+mtq | 1.392 ✓ | 0.1453 ✓ | 0.1447 ✓ | 1.731 ✓ | True | detumble_time 100 %; ape_los_p9973 100 %; ake_los_p9973 100 %; power_mean 100 % |

## Coils only: every law of the literature, each at its best gains (nodes `matrix` + `tune`)

Each law's result is its worst seed at the gains that make that worst seed best (Bruni & Celani's min-max); the laws are listed by mode, best first. Sources: docs/MTQ_LITERATURE.md.

| mode | law | paper | best gains | feasible | objective (worst seed) | failing |
|---|---|---|---|---|---:|---|
| sun_acquisition | sunspin_l1l2 | P11 UPMSat-2 -> P5 He et al. 2023 | spin_rate_dps 2, ss_gain 0.3 | no | 53.26 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sunspin_l1l2_e2 | P11 -> P5, eclipse E2 | spin_rate_dps 2, ss_gain 0.3 | no | 53.26 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sunspin_damped | P11 -> P5, R_z floor | spin_rate_dps 4, ss_gain 1 | no | 63.36 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sunspin_deruiter2011 | P11 -> P2 de Ruiter 2011 | spin_rate_dps 2, ss_gain 0.3 | no | 75.39 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sun_boresight_celani2026 | P8 Celani 2026 | nominal | no | 81.19 sun_acquisition_time | sun_angle_p95, sun_acquisition_time |
| sun_referencing | mtq_celani2015 | P4 Celani 2015 | mtq_gain_p 0.25, mtq_gain_d 1, handover_out_dps 0.25 | no | 85.56 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_avanzini2021 | P16 Avanzini et al. 2021 | mtq_gain_p 0.25, mtq_gain_d 1, handover_out_dps 0.25 | no | 85.56 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_celani2026 | P8 Celani 2026 | mtq_gain_p 0.25, mtq_gain_d 1, handover_out_dps 0.25 | no | 86.21 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_tango2013 | P3 TANGO 2013 (flown) | mtq_gain_p 0.25, mtq_gain_d 1, handover_out_dps 0.25 | no | 133.4 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_lovera2004 | P1 Lovera & Astolfi 2004 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 140.4 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_pd | baseline PD | nominal | no | 161.4 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_rate_damp | baseline rate damping | nominal | no | 163.9 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_lqr | baseline LQR | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 173 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_smc | baseline SMC | nominal | no | 177.8 sun_ape_p9973 | sun_ape_p9973 |
| nadir_pointing | mtq_celani2026 | P8 Celani 2026 | mtq_gain_p 4, mtq_gain_d 0.25, handover_out_dps 0.25 | yes | 8.257 ape_los_p9973 | — |
| nadir_pointing | mtq_smc | baseline SMC | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | yes | 8.918 ape_los_p9973 | — |
| nadir_pointing | mtq_pd | baseline PD | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | yes | 9.788 ape_los_p9973 | — |
| nadir_pointing | mtq_tango2013 | P3 TANGO 2013 (flown) | mtq_gain_p 0.25, mtq_gain_d 1, handover_out_dps 0.25 | no | 20.91 ape_los_p9973 | ape_los_p9973 |
| nadir_pointing | mtq_lqr | baseline LQR | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 21.84 ape_los_p9973 | ape_los_p9973 |
| nadir_pointing | mtq_celani2015 | P4 Celani 2015 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.5 | no | 24.71 ape_los_p9973 | ape_los_p9973 |
| nadir_pointing | mtq_lovera2004 | P1 Lovera & Astolfi 2004 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.5 | no | 32.62 ape_los_p9973 | ape_los_p9973 |
| nadir_pointing | mtq_avanzini2021 | P16 Avanzini et al. 2021 | mtq_gain_p 4, mtq_gain_d 1, handover_out_dps 0.5 | no | 74.58 ape_los_p9973 | ape_los_p9973 |
| nadir_pointing | mtq_rate_damp | baseline rate damping | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | no | 178 ape_los_p9973 | ape_los_p9973 |

## Coils-only nadir loop certificate (node `certify`, Floquet multipliers, Celani 2026's method)

The loop linearised about nadir with the gyroscopic and gravity-gradient terms, the coil duty and the field along one orbit; all |mu| < 1 certifies the periodic loop (a boresight law keeps one multiplier at 1 by design).

| law | gains | max abs(mu) | certified |
|---|---|---:|---|
| mtq_pd | nominal | 0.5435 | yes |
| mtq_rate_damp | nominal | 1.0000 | yes |
| mtq_lovera2004 | nominal | 1.1470 | no |
| mtq_celani2015 | nominal | 0.7831 | yes |
| mtq_avanzini2021 | nominal | 2.5192 | no |
| mtq_celani2026 (dispatched) | {'mtq_gain_p': 4.0, 'mtq_gain_d': 0.25} | 0.9128 | yes |
| mtq_tango2013 | nominal | 0.0702 | yes |

## Mode matrix (last iteration, best algorithm per option)

| mode | option | algorithm | feasible | objective | failing (cause) |
|---|---|---|---|---:|---|
| detumble | mtq | default | no | 50.67 | power_peak (power) |
| detumble | rcs | default | no | 27.07 | power_peak (power) |
| nadir_pointing | cmg+mtq | default | no | 0.148 | power_mean (power) |
| nadir_pointing | cmg+rcs | default | no | 0.148 | power_mean (power) |
| nadir_pointing | fmr+mtq | pid | yes | 0.1499 | — |
| nadir_pointing | fmr+rcs | pid@bw4 | no | 0.1485 | power_mean (power) |
| nadir_pointing | mtq | mtq_celani2026@mtq_gain_p=4,mtq_gain_d=0.25,handover_out_dps=0.25 | yes | 8.257 | — |
| nadir_pointing | rw+mtq | default | yes | 0.1484 | — |
| nadir_pointing | rw+rcs | default | yes | 0.1485 | — |
| nadir_pointing | vscmg+mtq | default | no | 0.148 | power_mean (power) |
| nadir_pointing | vscmg+rcs | default | no | 0.148 | power_mean (power) |
| sun_acquisition | cmg | default | no | 2.275 | power_mean (power) |
| sun_acquisition | fmr | default | yes | 2.275 | — |
| sun_acquisition | mtq | sunspin_l1l2@spin_rate_dps=2,ss_gain=0.3 | no | 53.26 | sun_acquisition_time (performance), sun_angle_p95 (performance) |
| sun_acquisition | rw | default | yes | 2.275 | — |
| sun_acquisition | vscmg | default | no | 2.392 | power_mean (power) |
| sun_referencing | cmg+mtq | default | no | 0.3653 | power_mean (power) |
| sun_referencing | cmg+rcs | default | no | 0.3653 | power_mean (power) |
| sun_referencing | fmr+mtq | pid | yes | 0.4067 | — |
| sun_referencing | fmr+rcs | pid@bw4 | no | 0.3728 | power_mean (power) |
| sun_referencing | mtq | mtq_celani2015@mtq_gain_p=0.25,mtq_gain_d=1,handover_out_dps=0.25 | no | 85.56 | sun_ape_p9973 (performance) |
| sun_referencing | rw+mtq | default | yes | 0.3644 | — |
| sun_referencing | rw+rcs | default | yes | 0.3645 | — |
| sun_referencing | vscmg+mtq | default | no | 0.3653 | power_mean (power) |
| sun_referencing | vscmg+rcs | default | no | 0.3653 | power_mean (power) |

## Monte Carlo of the dispatched mission (12 runs; dispersions: inertia, residual_dipole, ltan_h, alt_km, cm_offset, solar_flux, kp, accommodation, reflectivity, arg_lat_deg, inertia_products, epoch_days)

| metric | req | mean ± std | [min, max] | pass rate |
|---|---:|---|---|---:|
| detumble_time (min) | 284 | 60.55 ± 13 | [31.71, 75.11] | 100 % |
| ape_los_p9973 (deg) | 10 | 0.3203 ± 0.117 | [0.1518, 0.5578] | 100 % |
| ake_los_p9973 (deg) | 5 | 0.3168 ± 0.117 | [0.1486, 0.5519] | 100 % |
| power_mean (W) | 2 | 1.768 ± 0.0644 | [1.724, 1.955] | 100 % |
| power_peak (W) | — | 4.968 ± 0.583 | [4.202, 5.962] | — |
| propellant (g) | — | 0 ± 0 | [0, 0] | — |

## SILS and soft OILS of the dispatched mission

The same scenario, product and blob: in-process C (SILS) and the flight software as Cortex-M4F firmware in QEMU,
C and Rust builds, with exact per-step instruction counts and the command latency applied (docs/SOFT_OILS.md).

| metric | req | SILS | soft OILS (C on M4F) | soft OILS (Rust on M4F) |
|---|---:|---:|---:|---:|
| detumble_time | 284 | 50.83 ✓ | 53.26 ✓ | 53.36 ✓ |
| ape_los_p9973 | 10 | 0.1657 ✓ | 0.1475 ✓ | 0.1535 ✓ |
| ake_los_p9973 | 5 | 0.1683 ✓ | 0.1457 ✓ | 0.1481 ✓ |
| power_mean | 2 | 1.795 ✓ | 1.746 ✓ | 1.84 ✓ |
| power_peak | — | 3.8  | 3.71  | 5.344  |
| propellant | — | 0  | 0  | 0  |

| OBC build | instructions/step mean / max | exec max [ms] | latency mean / max [ms] | CPU load max | overruns |
|---|---:|---:|---:|---:|---:|
| C (arm-none-eabi-gcc -O2) | 4.378e+05 / 1.822e+06 | 13.557 | 4.557 / 14.856 | 13.6 % | 0 |
| Rust (thumbv7em-none-eabihf) | 5.346e+05 / 2.444e+06 | 18.188 | 5.277 / 19.487 | 18.2 % | 0 |

Dispatch: `dist/dispatch/ais_3u/mtq_fmr/converged` (blob, sized products, BUILD.md). C = Rust flight software bitwise on the engine: True.

