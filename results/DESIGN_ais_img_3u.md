# Design loop: ais_img_3u

Owner: Agastya. `tools/pipeline.py ais_img_3u` — sizing (Rust, adcs-design) -> SILS mode matrix (Rust engine, POP in the loop,
C flight software) -> assess -> converge, repeated until nothing is left to change; then select, dispatch, Monte Carlo and
soft OILS of the selected configuration. Flow: `docs/figures/flow_design_to_hils.svg`, method: `docs/DESIGN_LOOP.md`.

**Selected: `mtq_fmr` — Magnetorquers + fluid momentum loop — closest (not feasible)**, NOT converged after 8 iteration(s). Knowledge class: fine. Sensors: star_tracker, magnetometer, sun_sensors, gyro, gnss, earth_sensor.

Open requirement gaps of the selected family (what the case must relax, or the next design lever):

- nadir_pointing: ape_los_p9973 (performance), rate_stability_p9973 (performance)
- budget: mass_kg 12.1 > 1.85
- budget: mass_kg not closed: electronics, harness and brackets not stated

## Iterations

| iteration | knobs | options feasible | selected | changes | blocked |
|---:|---|---:|---|---|---|
| 1 | laws as written | 9/25 | mtq (closest (not feasible)) | nadir_pointing/fmr+mtq: fly every pointing algorithm<br>nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 0.1 -> 0.3 kg/W)<br>nadir_pointing/fmr+rcs: fly every pointing algorithm<br>nadir_pointing/mtq: fly every mtq_pointing algorithm<br>sun_acquisition/mtq: fly every sun_acquisition algorithm<br>sun_referencing/fmr+mtq: fly every pointing algorithm<br>sun_referencing/fmr+rcs: fly every pointing algorithm<br>sun_referencing/mtq: fly every mtq_pointing algorithm | 12 |
| 2 | pump lambda 0.3 kg/W | 9/25 | mtq_fmr_rcs (closest (not feasible)) | rate stability: gyro noise x1 -> x0.3 (fibre-optic class)<br>nadir_pointing/mtq: tune every mtq_pointing law's gains, min over the gains of the worst seed (Bruni & Celani 2017)<br>sun_acquisition/mtq: tune every sun_acquisition law's gains, min over the gains of the worst seed (Bruni & Celani 2017)<br>sun_referencing/fmr+mtq: fluid-loop flow sensor 2 -> 0.5 mm/s (1 sigma)<br>sun_referencing/mtq: tune every mtq_pointing law's gains, min over the gains of the worst seed (Bruni & Celani 2017) | 13 |
| 3 | pump lambda 0.3 kg/W, flow sensor 0.5 mm/s, gyro noise x0.3 | 8/25 | mtq_fmr (closest (not feasible)) | rate stability: gyro noise x0.3 -> x0.1 (fibre-optic class)<br>mtqp: authority x1 -> x1.5 (performance) | 16 |
| 4 | mtqp x1.5, pump lambda 0.3 kg/W, flow sensor 0.5 mm/s, gyro noise x0.1 | 2/25 | mtq_fmr (closest (not feasible)) | nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 0.3 -> 0.9 kg/W) | 21 |
| 5 | mtqp x1.5, pump lambda 0.9 kg/W, flow sensor 0.5 mm/s, gyro noise x0.1 | 2/25 | mtq_fmr (closest (not feasible)) | nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 0.9 -> 2.7 kg/W) | 21 |
| 6 | mtqp x1.5, pump lambda 2.7 kg/W, flow sensor 0.5 mm/s, gyro noise x0.1 | 2/25 | mtq_fmr (closest (not feasible)) | nadir_pointing/fmr+mtq: power -> electromagnetic pump with more copper (lambda 2.7 -> 3 kg/W) | 21 |
| 7 | mtqp x1.5, pump lambda 3 kg/W, flow sensor 0.5 mm/s, gyro noise x0.1 | 2/25 | mtq_fmr (closest (not feasible)) | mass (mtq_fmr): gyro noise x0.1 -> x0.3 (a lighter gyro) | 25 |
| 8 | mtqp x1.5, pump lambda 3 kg/W, flow sensor 0.5 mm/s, gyro noise x0.3 | 9/25 | mtq_fmr (closest (not feasible)) | rate stability: gyro noise x0.3 -> x0.1 (fibre-optic class)<br>nadir_pointing/fmr+rcs: fluid-loop flow sensor 0.5 -> 0.125 mm/s (1 sigma)<br>mtqp: authority x1.5 -> x2.25 (performance) | 13 |

Why the loop stopped (nothing left that a knob can change):

- detumble/rcs: power fails at the sized authority (rcs); the part's standby power is the floor
- nadir_pointing/cmg+mtq: power fails at the sized authority (cmg); the part's standby power is the floor
- nadir_pointing/cmg+rcs: power fails at the sized authority (cmg); the part's standby power is the floor
- nadir_pointing/fmr+mtq: knowledge fails with the star tracker fitted
- nadir_pointing/fmr+rcs: knowledge fails with the star tracker fitted
- nadir_pointing/vscmg+mtq: power fails at the sized authority (vscmg); the part's standby power is the floor
- nadir_pointing/vscmg+rcs: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_acquisition/cmg: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_acquisition/vscmg: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_referencing/cmg+mtq: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_referencing/cmg+rcs: power fails at the sized authority (cmg); the part's standby power is the floor
- sun_referencing/vscmg+mtq: power fails at the sized authority (vscmg); the part's standby power is the floor
- sun_referencing/vscmg+rcs: power fails at the sized authority (vscmg); the part's standby power is the floor

## Every configuration compared (last iteration)

Selection rule (node `select`, docs/NODES.md): least mass_kg, then power_W, then volume_L, then simplicity among feasible solution families; a single fault the family does not survive is a gap (select.fault_policy gap). The benchmarks are ranked by the same rule; best benchmark: **`mtq_rw`** (closest (not feasible)).

| family | role | rank | feasible | mass [kg] | power [W] | volume [L] | momentum actuator | gaps |
|---|---|---:|---|---:|---:|---:|---|---|
| mtq | solution | — | no | 1.624 | 5.02 | 0.029 | coils only | sun_acquisition: sun_acquisition_time (performance), sun_angle_p95 (performance); sun_referencing: sun_ape_p9973 (performance); nadir_pointing: ape_los_p9973 (performance), rate_stability_p9973 (performance); budget: mass_kg not closed: electronics, harness and brackets not stated; fault: st_head_fail: ake_los_p9973 |
| mtq_fmr | solution | — | no | 12.094 | 6.15 | 0.547 | fluid loop (3 rings) | nadir_pointing: ape_los_p9973 (performance), rate_stability_p9973 (performance); budget: mass_kg 12.1 > 1.85; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_fmr_rcs | solution | — | no | 12.628 | 6.20 | 1.394 | fluid loop (3 rings) | nadir_pointing: ape_los_p9973 (performance), rate_stability_p9973 (performance); budget: mass_kg 12.6 > 1.85; budget: volume_L 1.39 > 1; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_rw | benchmark | — | no | 1.792 | 5.11 | 0.244 | CAT-ROCKET-LAB-RW-0-01 x3 | budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_rw_rcs | benchmark | — | no | 2.326 | 5.16 | 1.091 | CAT-ROCKET-LAB-RW-0-01 x3 | budget: mass_kg 2.33 > 1.85; budget: volume_L 1.09 > 1; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_cmg | benchmark | — | no | 2.674 | 8.78 | 0.819 | CAT-TENSOR-TECH-ADCS400 x4 | sun_acquisition: power_mean (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 2.67 > 1.85; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_vscmg | benchmark | — | no | 2.674 | 8.78 | 0.819 | CAT-TENSOR-TECH-ADCS400-VSCMG x4 | sun_acquisition: power_mean (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 2.67 > 1.85; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_cmg_rcs | benchmark | — | no | 3.208 | 8.83 | 1.666 | CAT-TENSOR-TECH-ADCS400 x4 | sun_acquisition: power_mean (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 3.21 > 1.85; budget: volume_L 1.67 > 1; budget: mass_kg not closed: electronics, harness and brackets not stated |
| mtq_vscmg_rcs | benchmark | — | no | 3.208 | 8.83 | 1.666 | CAT-TENSOR-TECH-ADCS400-VSCMG x4 | sun_acquisition: power_mean (power); sun_referencing: power_mean (power); nadir_pointing: power_mean (power); budget: mass_kg 3.21 > 1.85; budget: volume_L 1.67 > 1; budget: mass_kg not closed: electronics, harness and brackets not stated |

## Selected methods (mtq_fmr)

| mode | option | feasible | objective | algorithms | failing |
|---|---|---|---:|---|---|
| detumble | mtq | yes | 54.34 detumble_time | attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, sun_acquisition=sunspin_l1l2 | — |
| sun_acquisition | fmr | yes | 2.275 sun_acquisition_time | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2 | — |
| sun_referencing | fmr+mtq | yes | 0.02222 sun_ape_p9973 | allocation=idmas_split, attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_pd, pointing=pid, sun_acquisition=sunspin_l1l2 | — |
| nadir_pointing | mtq | no | 19.49 ape_los_p9973 | attitude=mekf, detumble=bdot_gyro, mtq_pointing=mtq_celani2026, sun_acquisition=sunspin_l1l2 | ape_los_p9973, rate_stability_p9973 |

## Every solution family flown as the mission (node `family_missions`)

Detumble -> Sun acquisition -> nadir with each family's best methods from the loop, C flight software (C = Rust bit for bit), and the Monte Carlo pass rate of each requirement metric.

| family | selected | feasible | mass [kg] | methods | detumble_time | ape_los_p9973 | ake_los_p9973 | power_mean | C = Rust | MC pass rates |
|---|---|---|---:|---|---:|---:|---:|---:|---|---|
| mtq | no | no | 1.624 | detumble=mtq, sun_acquisition=mtq, sun_referencing=mtq, nadir_pointing=mtq | 55.36 ✓ | 27.74 ✗ | 0.003439 ✓ | 3.608 ✓ | True | detumble_time 100 %; ape_los_p9973 0 %; ake_los_p9973 67 %; power_mean 100 % |
| mtq_fmr | yes | no | 12.094 | detumble=mtq, sun_acquisition=fmr, sun_referencing=fmr+mtq, nadir_pointing=mtq | 57.44 ✓ | 26.09 ✗ | 0.01816 ✗ | 3.547 ✓ | True | detumble_time 100 %; ape_los_p9973 0 %; ake_los_p9973 0 %; power_mean 100 % |
| mtq_fmr_rcs | no | no | 12.628 | detumble=mtq, sun_acquisition=fmr, sun_referencing=fmr+rcs, nadir_pointing=mtq | 57.44 ✓ | 26.09 ✗ | 0.01816 ✗ | 3.547 ✓ | True | detumble_time 100 %; ape_los_p9973 0 %; ake_los_p9973 0 %; power_mean 100 % |

## Coils only: every law of the literature, each at its best gains (nodes `matrix` + `tune`)

Each law's result is its worst seed at the gains that make that worst seed best (Bruni & Celani's min-max); the laws are listed by mode, best first. Sources: docs/MTQ_LITERATURE.md.

| mode | law | paper | best gains | feasible | objective (worst seed) | failing |
|---|---|---|---|---|---:|---|
| sun_acquisition | sunspin_l1l2 | P11 UPMSat-2 -> P5 He et al. 2023 | nominal | no | 71.22 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sunspin_damped | P11 -> P5, R_z floor | spin_rate_dps 2, ss_gain 3 | no | 72.06 sun_acquisition_time | sun_angle_p95, sun_acquisition_time |
| sun_acquisition | sunspin_deruiter2011 | P11 -> P2 de Ruiter 2011 | spin_rate_dps 6, ss_gain 0.3 | no | 75.64 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sunspin_l1l2_e2 | P11 -> P5, eclipse E2 | spin_rate_dps 2, ss_gain 3 | no | 90.91 sun_acquisition_time | sun_acquisition_time, sun_angle_p95 |
| sun_acquisition | sun_boresight_celani2026 | P8 Celani 2026 | nominal | no | 103.5 sun_acquisition_time | sun_angle_p95, sun_acquisition_time |
| sun_referencing | mtq_celani2026 | P8 Celani 2026 | mtq_gain_p 4, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 19.64 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_tango2013 | P3 TANGO 2013 (flown) | mtq_gain_p 0.25, mtq_gain_d 4, handover_out_dps 0.25 | no | 54.8 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_celani2015 | P4 Celani 2015 | mtq_gain_p 0.25, mtq_gain_d 4, handover_out_dps 0.25 | no | 68.41 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_avanzini2021 | P16 Avanzini et al. 2021 | mtq_gain_p 0.25, mtq_gain_d 4, handover_out_dps 0.25 | no | 68.41 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_lovera2004 | P1 Lovera & Astolfi 2004 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 136.6 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_rate_damp | baseline rate damping | nominal | no | 154.9 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_smc | baseline SMC | nominal | no | 172.4 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_lqr | baseline LQR | nominal | no | 176.8 sun_ape_p9973 | sun_ape_p9973 |
| sun_referencing | mtq_pd | baseline PD | nominal | no | 178.6 sun_ape_p9973 | sun_ape_p9973 |
| nadir_pointing | mtq_celani2026 | P8 Celani 2026 | mtq_gain_p 4, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 19.49 ape_los_p9973 | ape_los_p9973, rate_stability_p9973 |
| nadir_pointing | mtq_celani2015 | P4 Celani 2015 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | no | 55.67 ape_los_p9973 | ape_los_p9973, rate_stability_p9973 |
| nadir_pointing | mtq_lovera2004 | P1 Lovera & Astolfi 2004 | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.5 | no | 61.05 ape_los_p9973 | ape_los_p9973, rate_stability_p9973 |
| nadir_pointing | mtq_tango2013 | P3 TANGO 2013 (flown) | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | no | 105.8 ape_los_p9973 | ape_los_p9973, rate_stability_p9973 |
| nadir_pointing | mtq_rate_damp | baseline rate damping | nominal | no | 113.1 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973 |
| nadir_pointing | mtq_avanzini2021 | P16 Avanzini et al. 2021 | mtq_gain_p 0.25, mtq_gain_d 4, handover_out_dps 0.5 | no | 151.8 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973 |
| nadir_pointing | mtq_pd | baseline PD | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 1 | no | 158.1 ape_los_p9973 | ape_los_p9973, rate_stability_p9973, ake_los_p9973 |
| nadir_pointing | mtq_lqr | baseline LQR | nominal | no | 169.7 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973 |
| nadir_pointing | mtq_smc | baseline SMC | mtq_gain_p 0.25, mtq_gain_d 0.25, handover_out_dps 0.25 | no | 174.7 ape_los_p9973 | ape_los_p9973, ake_los_p9973, rate_stability_p9973 |

## Coils-only nadir loop certificate (node `certify`, Floquet multipliers, Celani 2026's method)

The loop linearised about nadir with the gyroscopic and gravity-gradient terms, the coil duty and the field along one orbit; all |mu| < 1 certifies the periodic loop (a boresight law keeps one multiplier at 1 by design).

| law | gains | max abs(mu) | certified |
|---|---|---:|---|
| mtq_pd | nominal | 4.9033 | no |
| mtq_rate_damp | nominal | 1.9820 | no |
| mtq_lovera2004 | nominal | 4.8218 | no |
| mtq_celani2015 | nominal | 2.4125 | no |
| mtq_avanzini2021 | nominal | 7.0389 | no |
| mtq_celani2026 (dispatched) | {'mtq_gain_p': 4.0, 'mtq_gain_d': 0.25} | 2.7519 | no |
| mtq_tango2013 | nominal | 7.1476 | no |

## Mode matrix (last iteration, best algorithm per option)

| mode | option | algorithm | feasible | objective | failing (cause) |
|---|---|---|---|---:|---|
| detumble | mtq | default | yes | 54.34 | — |
| detumble | rcs | default | no | 7.025 | power_peak (power) |
| nadir_pointing | cmg+mtq | default | no | 0.001925 | power_mean (power) |
| nadir_pointing | cmg+rcs | default | no | 0.001929 | power_mean (power) |
| nadir_pointing | fmr+mtq | pid@bw4 | no | 0.02101 | ape_los_p9973 (performance), ake_los_p9973 (knowledge), rate_stability_p9973 (performance) |
| nadir_pointing | fmr+rcs | pid@bw4 | no | 0.0211 | ape_los_p9973 (performance), ake_los_p9973 (knowledge), rate_stability_p9973 (performance) |
| nadir_pointing | mtq | mtq_celani2026@mtq_gain_p=4,mtq_gain_d=0.25,handover_out_dps=0.25 | no | 19.49 | ape_los_p9973 (performance), rate_stability_p9973 (performance) |
| nadir_pointing | rw+mtq | default | yes | 0.003919 | — |
| nadir_pointing | rw+rcs | default | yes | 0.003975 | — |
| nadir_pointing | vscmg+mtq | default | no | 0.002134 | power_mean (power) |
| nadir_pointing | vscmg+rcs | default | no | 0.002144 | power_mean (power) |
| sun_acquisition | cmg | default | no | 2.275 | power_mean (power) |
| sun_acquisition | fmr | default | yes | 2.275 | — |
| sun_acquisition | mtq | sunspin_l1l2 | no | 71.22 | sun_acquisition_time (performance), sun_angle_p95 (performance) |
| sun_acquisition | rw | default | yes | 2.258 | — |
| sun_acquisition | vscmg | default | no | 2.375 | power_mean (power) |
| sun_referencing | cmg+mtq | default | no | 0.005496 | power_mean (power) |
| sun_referencing | cmg+rcs | default | no | 0.005488 | power_mean (power) |
| sun_referencing | fmr+mtq | pid@bw4 | yes | 0.02222 | — |
| sun_referencing | fmr+rcs | pid@bw4 | yes | 0.02216 | — |
| sun_referencing | mtq | mtq_celani2026@mtq_gain_p=4,mtq_gain_d=0.25,handover_out_dps=0.25 | no | 19.64 | sun_ape_p9973 (performance) |
| sun_referencing | rw+mtq | default | yes | 0.007305 | — |
| sun_referencing | rw+rcs | default | yes | 0.007285 | — |
| sun_referencing | vscmg+mtq | default | no | 0.005707 | power_mean (power) |
| sun_referencing | vscmg+rcs | default | no | 0.005707 | power_mean (power) |

## Monte Carlo of the dispatched mission (12 runs; dispersions: inertia, residual_dipole, ltan_h, alt_km, cm_offset, solar_flux, kp, accommodation, reflectivity, arg_lat_deg, inertia_products, epoch_days)

| metric | req | mean ± std | [min, max] | pass rate |
|---|---:|---|---|---:|
| detumble_time (min) | 284 | 57.28 ± 12.6 | [21.24, 68.66] | 100 % |
| ape_los_p9973 (deg) | 0.01 | 28.94 ± 15 | [6.768, 57.59] | 0 % |
| ake_los_p9973 (deg) | 0.005 | 0.01332 ± 0.00659 | [0.009948, 0.03396] | 0 % |
| power_mean (W) | 6 | 3.541 ± 0.0143 | [3.525, 3.576] | 100 % |
| power_peak (W) | — | 4.358 ± 0.0108 | [4.34, 4.381] | — |
| propellant (g) | — | 0 ± 0 | [0, 0] | — |

## SILS and soft OILS of the dispatched mission

The same scenario, product and blob: in-process C (SILS) and the flight software as Cortex-M4F firmware in QEMU,
C and Rust builds, with exact per-step instruction counts and the command latency applied (docs/SOFT_OILS.md).

| metric | req | SILS | soft OILS (C on M4F) | soft OILS (Rust on M4F) |
|---|---:|---:|---:|---:|
| detumble_time | 284 | 57.44 ✓ | 61.46 ✓ | 66.72 ✓ |
| ape_los_p9973 | 0.01 | 26.09 ✗ | 18.25 ✗ | 27.02 ✗ |
| ake_los_p9973 | 0.005 | 0.01816 ✗ | 0.01277 ✗ | 0.01264 ✗ |
| power_mean | 6 | 3.547 ✓ | 3.54 ✓ | 3.554 ✓ |
| power_peak | — | 4.365  | 4.357  | 4.398  |
| propellant | — | 0  | 0  | 0  |

| OBC build | instructions/step mean / max | exec max [ms] | latency mean / max [ms] | CPU load max | overruns |
|---|---:|---:|---:|---:|---:|
| C (arm-none-eabi-gcc -O2) | 4.413e+05 / 1.881e+06 | 13.993 | 4.453 / 15.162 | 14.0 % | 0 |
| Rust (thumbv7em-none-eabihf) | 6.271e+05 / 2.665e+06 | 19.832 | 5.835 / 21.001 | 19.8 % | 0 |

Dispatch: `dist/dispatch/ais_img_3u/mtq_fmr/converged` (blob, sized products, BUILD.md). C = Rust flight software bitwise on the engine: True.

