# Credibility of the models (S13.13, T3/A13)

Owner: Agastya. `python3 tools/credibility.py`. Each model the simulator flies, on the five factors of NASA-STD-7009B, each a level from 0 to 4 read from the repository's evidence only (the files below); the overall level is the minimum factor. The levels are the design's (vv_credibility, module credibility); the reading of the standard's scale and which evidence belongs to which model (tools/credibility.py MODELS) are the developer's, unsigned (DR-vv-007, proposed). No validation level above 1 without an independent referent: the twin is the same author's. A comparison that fails its bound lifts nothing. A level the evidence cannot show is refused by name, never guessed.

| model | verification | validation | pedigree | uncertainty | robustness | overall | limited by |
|---|---:|---:|---:|---:|---:|---:|---|
| orbit_propagator | 2 | 2 | 1 | 3 | 2 | **1** | pedigree |
| frames_time | 3 | 2 | 1 | 3 | 2 | **1** | pedigree |
| atmosphere_drag | 1 | 1 | 1 | 3 | 2 | **1** | verification, validation, pedigree |
| sun_moon_srp | 2 | 1 | 1 | 3 | 2 | **1** | validation, pedigree |
| magnetic_field | 3 | 1 | 1 | 3 | 0 | **0** | robustness |
| attitude_dynamics | 3 | 2 | 1 | 3 | 2 | **1** | pedigree |
| magnetorquers | 3 | 2 | 1 | 3 | 2 | **1** | pedigree |
| reaction_wheels | 3 | 2 | 1 | 3 | 0 | **0** | robustness |
| momentum_thrusters | 1 | 1 | 1 | 3 | 0 | **0** | robustness |
| sensors | 1 | 1 | 1 | 3 | 0 | **0** | robustness |
| estimator | 3 | 1 | 1 | 2 | 0 | **0** | robustness |
| control_guidance | 2 | 1 | 1 | 2 | 0 | **0** | robustness |

## The scale (the developer's reading, unsigned)

| factor | 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| verification | no checked outside reference and no second implementation | only the twin agrees (the same author's second implementation) | at least one outside-reference row checked (docs/references.toml) | every outside-reference row checked and the twin agrees | numerical error bounded for the use (never read: no evidence of the kind) |
| validation | nothing agrees | only the twin agrees: no independent referent (agreement with oneself is no validation) | an independent referent agrees within its bound (results/referents.json) | measured data of the real system agree (VAL 1, VAL 2) | the real system in its operating environment (never read) |
| pedigree | no input known | an input unsourced, unconfirmed, synthetic or unsigned | every input traceable to a source | inputs agree with measured data (never read) | (never read) |
| uncertainty | no uncertainty characterised | only a referent measured the model's error | an input dispersed, or a quantified term of the pointing budget | an input dispersed in Monte Carlo campaigns whose claimed percentiles settled (S13.10) | numerical and model-form uncertainty propagated together (never read) |
| robustness | no sensitivity known | an input only named as the driver of a failing run (S13.10) | Morris screening ranks an input (S13.9) | Morris ranks it and the Sobol indices were flown | (never read) |

## Refused

None: every level was read from the evidence.

## The evidence, model by model

### orbit_propagator: Orbit propagator

POP: the EGM2008 20x20 field and the orbit integrators. Overall **1**, limited by pedigree.

- **verification 2**: docs/references.toml egm2008: checked (engine/crates/adcs-pop/tests/egm2008.rs, tests/test_egm2008.py, tests/data/egm2008_reference_make.py); docs/references.toml integrators: checked (engine/crates/adcs-pop/tests/integ.rs); docs/references.toml orbit_propagation: owed; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 2**: results/referents.json TS12-OREKIT (Orekit): EGM2008 20x20 at 9 points; Schwarzschild at 3 states: pass (orekit forces: EGM2008 20x20 1.369e-15, Schwarzschild 1.367e-16 (relative, worst)); results/referents.json TS12-OREKIT, VAL 3 (Orekit): 7-day orbit, the 20x20 field alone, hourly states: pass (orekit 7-day orbit (169 states to 604800 s): worst radial 0.0019 m, along-track 0.6200 m, cross-track 0.0003 m, 3-D 0.6200 m); results/referents.json blocked VAL 1 (precise orbits of GRACE-FO and Swarm (ITSG kinematic orbits)): the hosts (ITSG, ESA, GFZ ISDC) are off the registries; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: data egm2008: Pavlis, Holmes, Kenyon and Factor (2012), The development and evaluation of the Earth Gravitational Model 2008 (EGM2008), J. Geophys. Res. 117, B04406, doi:10.1 (docs/references.toml, checked); case ais_3u orbit.ecc = 0.0: UNCONFIRMED; case ais_img_3u orbit.ecc = 0.0: UNCONFIRMED; case values with a stated source: ais_3u orbit.alt, ais_img_3u orbit.alt, ais_3u orbit.inc, ais_img_3u orbit.inc, ais_3u orbit.ltan, ais_img_3u orbit.ltan; dispersions with no stated source in the campaigns (S13.4, DR-vv-008): alt_km, arg_lat_deg, ltan_h; DR-env-006 (Gravity field in the precise orbit): proposed, unsigned; DR-env-009 (What LTAN means, and the mean-element start): proposed, unsigned; DR-env-011 (RK78 nodes in the loop): proposed, unsigned
- **uncertainty 3**: dispersed in the Monte Carlo campaigns: alt_km, arg_lat_deg, ltan_h (mc_agile_rw_rcs, mc_detumble_ais, mc_fine_img, mc_nadir_ais, mc_slew_cmg, mc_slew_img); results/stat_regression.json: 8 of 8 claimed percentiles of those campaigns settle inside their bootstrap interval; a referent measured the model's error (results/referents.json)
- **robustness 2**: results/sensitivity.json edge_fine_img: Morris ranks arg_lat_deg, ltan_h, alt_km of arg_lat_deg, ltan_h, alt_km; Sobol owed, not flown; results/sensitivity.json edge_nadir_ais: Morris ranks arg_lat_deg, ltan_h, alt_km of arg_lat_deg, ltan_h, alt_km; Sobol owed, not flown; results/attribution.json: drivers of failing runs: alt_km, arg_lat_deg, ltan_h

### frames_time: Frames and time

time scales, GCRF to ITRF (IAU 2006/2000A), the EOP and their tidal terms. Overall **1**, limited by pedigree.

- **verification 3**: docs/references.toml time_frames: checked (engine/crates/adcs-pop/tests/published.rs); docs/references.toml env_frames_flown: checked (tests/test_earth_frame_oracle.py, tests/test_onboard_frame_oracle.py, tests/test_env_referents.py); docs/references.toml env_earth_frames: checked (tests/test_env_referents.py); docs/references.toml env_eop: checked (tests/test_earth_frame_oracle.py, tests/test_eop_snapshot.py); docs/references.toml env_tidal_eop: checked (engine/crates/adcs-pop/tests/orekit_reference.rs, tests/data/orekit_reference_make.py); docs/references.toml env_time_scales: checked (tests/test_env_referents.py, engine/crates/adcs-pop/tests/published.rs); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 2**: results/referents.json TS12-OREKIT (Orekit): GCRF to ITRF, IERS 2010, 18 epochs of 2025 (with and without the tidal EOP): pass (orekit frame worst over 18 epochs: simple 0.4792 mas, tidal 0.4720 mas; EOP: UT1-UTC 3.21e-5 s, pole 0.0803 mas, dX/dY 0.0058 mas); results/referents.json blocked VAL 5 (frame reduction) (Vallado's chapter 3 worked example): the book is not reachable; the frames are held to ERFA and now Orekit; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: data env_eop: IERS finals2000A.all as shipped in astropy-iers-data (the design's table, tests/test_eop_snapshot.py), read in the oracle by its fixed columns by a reader that  (docs/references.toml, checked); case values with a stated source: ais_3u mission.epoch, ais_img_3u mission.epoch; dispersions with no stated source in the campaigns (S13.4, DR-vv-008): epoch_days; DR-env-002 (Earth frame, EOP and leap-second snapshot, and the data-validity guard): proposed, unsigned
- **uncertainty 3**: dispersed in the Monte Carlo campaigns: epoch_days (mc_agile_rw_rcs, mc_detumble_ais, mc_fine_img, mc_nadir_ais, mc_slew_cmg, mc_slew_img); results/stat_regression.json: 8 of 8 claimed percentiles of those campaigns settle inside their bootstrap interval; a referent measured the model's error (results/referents.json)
- **robustness 2**: results/sensitivity.json edge_fine_img: Morris ranks epoch_days of epoch_days; Sobol owed, not flown; results/sensitivity.json edge_nadir_ais: Morris ranks epoch_days of epoch_days; Sobol owed, not flown; results/attribution.json: drivers of failing runs: epoch_days

### atmosphere_drag: Atmosphere and drag

DTM2020 and JB2008 densities, the space weather, the gas-surface drag. Overall **1**, limited by verification, validation, pedigree.

- **verification 1**: docs/references.toml atmosphere: owed; docs/references.toml env_static_density: owed (tests/test_density_bundle.py); docs/references.toml env_dtm2020: owed (engine/crates/adcs-pop/tests/atmos_drag.rs); docs/references.toml env_jb2008: owed (tests/test_env_referents.py); docs/references.toml env_space_weather: owed (tests/test_sw_all.py, tests/test_kp2ap.py); docs/references.toml env_drag: owed; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 1**: results/referents.json TS12-OREKIT (Orekit): cannonball drag on Orekit's density at 3 states: fails the bound (expected failure, a finding) (orekit drag: cannonball on a shared density 2.078e-8 relative (worst); the engine's |omega| is 2.276e-7 of itself from Orekit's); lifts no level; results/referents.json blocked VAL 2 (TU Delft accelerometer densities): thermosphere.tudelft.nl is off the registries; results/referents.json blocked VAL 6 (DTM2020) (DTM2020's Fortran test outputs): the distribution site is off the registries (docs/references.toml env_dtm2020); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: data env_space_weather: its ledger row is owed (docs/references.toml); case ais_3u surface.afr = 0.034: UNCONFIRMED; case ais_img_3u surface.afr = 0.034: UNCONFIRMED; case ais_3u surface.cpa = 0.02: UNCONFIRMED; case ais_img_3u surface.cpa = 0.02: UNCONFIRMED; case ais_3u surface.cd = 2.2: UNCONFIRMED; case ais_img_3u surface.cd = 2.2: UNCONFIRMED; dispersions with no stated source in the campaigns (S13.4, DR-vv-008): solar_flux, kp, accommodation; DR-env-003 (One stated solar and geomagnetic activity table): proposed, unsigned; DR-env-004 (Space-weather indices in the loop, and the F10.7 lag on the dated path): proposed, unsigned; DR-env-007 (Orbit drag shape): proposed, unsigned; DR-env-008 (Thermospheric wind in the truth): proposed, unsigned
- **uncertainty 3**: dispersed in the Monte Carlo campaigns: accommodation, kp, solar_flux (mc_detumble_ais, mc_fine_img, mc_nadir_ais); results/stat_regression.json: 5 of 5 claimed percentiles of those campaigns settle inside their bootstrap interval; a referent measured the model's error (results/referents.json)
- **robustness 2**: results/sensitivity.json edge_fine_img: Morris ranks solar_flux, accommodation of solar_flux, accommodation; Sobol owed, not flown; results/sensitivity.json edge_nadir_ais: Morris ranks solar_flux, kp, accommodation of solar_flux, kp, accommodation; Sobol owed, not flown

### sun_moon_srp: Sun, Moon, SRP and shadow

DE440 and the fast Sun and Moon, the third body, SRP, albedo and IR, the eclipse. Overall **1**, limited by validation, pedigree.

- **verification 2**: docs/references.toml env_sun_moon_fast: checked (tests/test_env_referents.py); docs/references.toml env_sun_onboard: checked (tests/test_env_referents.py); docs/references.toml env_de440: checked (engine/crates/adcs-pop/tests/de440_reference.rs, tests/data/de440_reference_make.py); docs/references.toml env_srp: owed; docs/references.toml env_albedo_ir: owed; docs/references.toml env_eclipse: owed; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 1**: results/referents.json blocked TS12-OREKIT (third body, SRP, solid tides) (Orekit with the Sun and Moon): Orekit reads JPL ephemerides only in its binary DE form (lnxp/unxp); no registry ships one and gitlab.orekit.org (orekit-data) is not reachable; the repository's DE440 (de440s.bsp, an SPK kernel) offered under its own name and as unxp2000.440 is refused: 'no JPL ephemerides binary files found' (the fixture's X lines); results/referents.json blocked VAL 6 (DE440 to Horizons) (JPL Horizons / NAIF): ssd.jpl.nasa.gov and naif.jpl.nasa.gov are off the registries; DE440 is held to jplephem on the same kernel (env_de440); no independent referent compares this model; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: data env_de440: jplephem 2.24 (PyPI, MIT, Brandon Rhodes), an independent reader and Chebyshev evaluator of JPL SPK files, on the kernel the repository ships (matlab_sils/pop/0 (docs/references.toml, checked); case ais_3u surface.asun = 0.034: UNCONFIRMED; case ais_img_3u surface.asun = 0.034: UNCONFIRMED; case ais_3u surface.cps = 0.02: UNCONFIRMED; case ais_img_3u surface.cps = 0.02: UNCONFIRMED; case ais_3u surface.refl = 0.6: UNCONFIRMED; case ais_img_3u surface.refl = 0.6: UNCONFIRMED; dispersions with no stated source in the campaigns (S13.4, DR-vv-008): reflectivity; DR-env-010 (Albedo and Earth IR for the torques): proposed, unsigned
- **uncertainty 3**: dispersed in the Monte Carlo campaigns: reflectivity (mc_fine_img, mc_nadir_ais); results/stat_regression.json: 5 of 5 claimed percentiles of those campaigns settle inside their bootstrap interval
- **robustness 2**: results/sensitivity.json edge_fine_img: Morris ranks reflectivity of reflectivity; Sobol owed, not flown; results/sensitivity.json edge_nadir_ais: Morris ranks reflectivity of reflectivity; Sobol owed, not flown

### magnetic_field: Magnetic field

IGRF-14, the truth to degree 13 and the onboard to degree 10; the field error. Overall **0**, limited by robustness.

- **verification 3**: docs/references.toml igrf14: checked (engine/crates/adcs-sim-core/tests/igrf14_reference.rs, fsw-rs/tests/igrf.rs, fsw/tests/test_igrf.c, matlab_sils/tests/run_all_tests.m, tests/test_igrf14_flown.py, tests/test_igrf14.py); docs/references.toml env_dipole: checked (tests/test_dipole_radius.py); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 1**: results/referents.json blocked TS12-BSK (SPICE, the WMM field) (Basilisk's SPICE kernels and downloaded fields): fetched through pooch from GitHub, not reachable; the four scenarios use none of them; no independent referent compares this model; Basilisk's B-dot scenario compares the field in a centred dipole only (results/referents.json, within 1 nT), not the flown IGRF-14; it is counted for the coils' loop, not for this model; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: data igrf14: ppigrf 2.1.0 and pyIGRF14 1.0.4 (PyPI, MIT; two independent implementations of IGRF-14: ppigrf reads IGRF14.shc with its own Legendre recursion and its own WGS- (docs/references.toml, checked); DR-env-001 (Field model: IGRF-14 for the engine, both flight softwares and the twin): proposed, unsigned; DR-env-005 (Field error in the truth): proposed, unsigned
- **uncertainty 3**: matlab_sils/data/stated.json: env_field_error_on = 1, env_field_crustal_rms = 30: drawn from the seed of every run, so in every Monte Carlo campaign; results/stat_regression.json: 8 of 8 claimed percentiles of those campaigns settle inside their bootstrap interval
- **robustness 0**: no sensitivity study or attribution names an input of the model

### attitude_dynamics: Attitude dynamics

the rigid body with rotors and its integration, the gravity-gradient torque. Overall **1**, limited by pedigree.

- **verification 3**: docs/references.toml plant: checked (engine/crates/adcs-sim-core/tests/core.rs); docs/references.toml gravity_gradient: checked (engine/crates/adcs-sim-core/tests/core.rs); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 2**: results/referents.json TS12-BSK (Basilisk): torque-free asymmetric body, 1,200 s: pass (basilisk torque_free: 121 rows to 1200 s; attitude worst 2.415e-6 deg, rate worst 8.748e-10 deg/s); results/referents.json TS12-BSK (Basilisk): gravity-gradient libration on a 550 km circle, two orbits: pass (basilisk gg_libration: 192 rows to 11460 s; attitude worst 1.252e-2 deg, rate worst 1.887e-5 deg/s); results/referents.json blocked TS12-42 (NASA 42): GitHub only (github.com/nasa/42 answers 403 through the proxy); on no package registry; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: case ais_3u mass.m = 4.0: UNCONFIRMED; case ais_img_3u mass.m = 4.0: UNCONFIRMED; case ais_3u mass.imax = 0.042: UNCONFIRMED; case ais_img_3u mass.imax = 0.042: UNCONFIRMED; case ais_3u mass.iint = 0.042: UNCONFIRMED; case ais_img_3u mass.iint = 0.042: UNCONFIRMED; case ais_3u mass.imin = 0.0067: UNCONFIRMED; case ais_img_3u mass.imin = 0.0067: UNCONFIRMED; case values with a stated source: ais_3u mission.w0, ais_img_3u mission.w0; dispersions with no stated source in the campaigns (S13.4, DR-vv-008): inertia, inertia_products, cm_offset, mass, initial_error_deg, initial_rate_deg_s; DR-vv-002 (How to disperse the inertia): proposed, unsigned
- **uncertainty 3**: dispersed in the Monte Carlo campaigns: cm_offset, inertia, inertia_products, initial_error_deg, initial_rate_deg_s, mass (mc_agile_rw_rcs, mc_detumble_ais, mc_fine_img, mc_nadir_ais, mc_slew_cmg, mc_slew_img); results/stat_regression.json: 8 of 8 claimed percentiles of those campaigns settle inside their bootstrap interval; a referent measured the model's error (results/referents.json)
- **robustness 2**: results/sensitivity.json edge_fine_img: Morris ranks inertia, cm_offset, initial_error_deg, inertia_products of inertia, cm_offset, initial_error_deg, inertia_products; Sobol owed, not flown; results/sensitivity.json edge_nadir_ais: Morris ranks inertia, cm_offset, initial_error_deg, inertia_products of inertia, cm_offset, initial_error_deg, inertia_products; Sobol owed, not flown; results/attribution.json: drivers of failing runs: cm_offset, inertia, inertia_products, initial_error_deg

### magnetorquers: Magnetorquers and B-dot

the coils' torque m x B and the B-dot detumble. Overall **1**, limited by pedigree.

- **verification 3**: docs/references.toml bdot_gain: checked (engine/crates/adcs-sim/tests/published.rs); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 2**: results/referents.json TS12-BSK (Basilisk): B-dot detumble in IGRF-14's centred dipole, 6,000 s: pass (basilisk bdot_dipole: 200 rows to 5970 s; attitude worst 2.010e-2 deg, rate worst 4.847e-4 deg/s, field difference worst [nT] 1.034e-7); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: case ais_3u magnetic.dres = 0.01: UNCONFIRMED; case ais_img_3u magnetic.dres = 0.01: UNCONFIRMED; dispersions with no stated source in the campaigns (S13.4, DR-vv-008): residual_dipole; part SYN-CT-1 (coil_tile): status synthetic, source synthetic_test_parts; dispersions with no source: axis_misalignment_rad, dipole_scale
- **uncertainty 3**: dispersed in the Monte Carlo campaigns: residual_dipole (mc_agile_rw_rcs, mc_detumble_ais, mc_fine_img, mc_nadir_ais, mc_slew_cmg, mc_slew_img); part SYN-CT-1 drawn in every run of mc_agile_rw_rcs, mc_detumble_ais, mc_fine_img, mc_nadir_ais, mc_slew_cmg, mc_slew_img: axis_misalignment_rad, dipole_scale; results/stat_regression.json: 8 of 8 claimed percentiles of those campaigns settle inside their bootstrap interval; a referent measured the model's error (results/referents.json)
- **robustness 2**: results/sensitivity.json edge_fine_img: Morris ranks residual_dipole of residual_dipole; Sobol owed, not flown; results/sensitivity.json edge_nadir_ais: Morris ranks residual_dipole of residual_dipole; Sobol owed, not flown; results/attribution.json: drivers of failing runs: residual_dipole

### reaction_wheels: Reaction wheels

the wheels' torque, friction and momentum, their jitter. Overall **0**, limited by robustness.

- **verification 3**: docs/references.toml plant: checked (engine/crates/adcs-sim-core/tests/core.rs); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 2**: results/referents.json TS12-BSK (Basilisk): three-wheel PD hold from 20 deg, 300 s: pass (basilisk wheel_pd: 61 rows to 300 s; attitude worst 3.689e-3 deg, rate worst 5.023e-4 deg/s, wheel speed worst [rad/s] 8.870e-3); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: part SYN-RW-10 (reaction_wheel): status synthetic, source synthetic_test_parts; dispersions with no source: axis_misalignment_rad, friction_scale, torque_scale; DR-act-001 (Momentum envelope, saturation margin, dump strategy and interval): proposed, unsigned
- **uncertainty 3**: part SYN-RW-10 drawn in every run of mc_agile_rw_rcs, mc_fine_img, mc_slew_img: axis_misalignment_rad, friction_scale, torque_scale; results/stat_regression.json: 5 of 5 claimed percentiles of those campaigns settle inside their bootstrap interval; results/pointing_budget.json: gp_4 quantified in 5 of 7 scenarios; a referent measured the model's error (results/referents.json)
- **robustness 0**: no sensitivity study or attribution names an input of the model (its inputs are the parts' errors, not the campaigns' dispersions)

### momentum_thrusters: CMG, VSCMG, fluid ring, thrusters

the other momentum devices and the cold-gas thrusters. Overall **0**, limited by robustness.

- **verification 1**: docs/references.toml: no row names this model; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 1**: results/referents.json blocked TS12-42 (NASA 42): GitHub only (github.com/nasa/42 answers 403 through the proxy); on no package registry; no independent referent compares this model; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: part SYN-MFP-1 (magneto_fluidic_panel): status synthetic, source synthetic_test_parts; dispersions with no source: axis_misalignment_rad, dipole_scale, flow_sensor_noise_m_s, friction_scale, pump_efficiency; part TRN-CMG-1 (cmg): status synthetic, source sils_trade_study; dispersions with no source: axis_misalignment_rad, torque_scale; part TRN-RCS-3U (rcs): status synthetic, source sils_trade_study; dispersions with no source: axis_misalignment_rad, isp_s, thrust_scale; part TRN-VSCMG-1 (vscmg): status synthetic, source sils_trade_study; dispersions with no source: axis_misalignment_rad, friction_scale, torque_scale; DR-act-002 (CMG bearing friction and spin-down after a rotor failure): proposed, unsigned; DR-risk-001 (N2O pressure vessel factors; galinstan limits; material compatibility): proposed, unsigned
- **uncertainty 3**: part TRN-CMG-1 drawn in every run of mc_slew_cmg: axis_misalignment_rad, torque_scale; part TRN-RCS-3U drawn in every run of mc_agile_rw_rcs: axis_misalignment_rad, isp_s, thrust_scale; results/stat_regression.json: 2 of 2 claimed percentiles of those campaigns settle inside their bootstrap interval; results/pointing_budget.json: gp_4 quantified in 5 of 7 scenarios
- **robustness 0**: no sensitivity study or attribution names an input of the model (its inputs are the parts' errors, not the campaigns' dispersions)

### sensors: Sensors

gyro, magnetometer, Sun sensors, star tracker, Earth sensor, GNSS. Overall **0**, limited by robustness.

- **verification 1**: docs/references.toml: no row names this model; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 1**: no independent referent compares this model; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: part SYN-GYRO-1 (gyro): status synthetic, source synthetic_test_parts; dispersions with no source: axis_misalignment_rad, bias_rad_s, scale_factor; part SYN-MAG-1 (magnetometer): status synthetic, source synthetic_test_parts; dispersions with no source: axis_misalignment_rad, bias_T, scale_factor; part SYN-ST-1 (star_tracker): status synthetic, source synthetic_test_parts; dispersions with no source: axis_misalignment_rad, bias_rad; part SYN-SUN-1 (sun_sensor): status synthetic, source synthetic_test_parts; dispersions with no source: axis_misalignment_rad, bias_rad; part TRN-CSS-1 (coarse_sun_sensor): status synthetic, source sils_trade_study; dispersions with no source: axis_misalignment_rad, scale; part TRN-GPS-1 (gnss): status synthetic, source tri_netra_standard_code; part TRN-GYRO-P1 (gyro): status synthetic, source sils_trade_study; dispersions with no source: axis_misalignment_rad, bias_rad_s, scale_factor; DR-sens-001 (Star-tracker heads, placement and keep-out): proposed, unsigned
- **uncertainty 3**: part SYN-GYRO-1 drawn in every run of mc_detumble_ais, mc_nadir_ais: axis_misalignment_rad, bias_rad_s, scale_factor; part SYN-MAG-1 drawn in every run of mc_agile_rw_rcs, mc_detumble_ais, mc_fine_img, mc_nadir_ais, mc_slew_cmg, mc_slew_img: axis_misalignment_rad, bias_T, scale_factor; part SYN-ST-1 drawn in every run of mc_agile_rw_rcs, mc_fine_img, mc_slew_cmg, mc_slew_img: axis_misalignment_rad, bias_rad; part SYN-SUN-1 drawn in every run of mc_agile_rw_rcs, mc_detumble_ais, mc_fine_img, mc_nadir_ais, mc_slew_cmg, mc_slew_img: axis_misalignment_rad, bias_rad; part TRN-GYRO-P1 drawn in every run of mc_agile_rw_rcs, mc_fine_img, mc_slew_cmg, mc_slew_img: axis_misalignment_rad, bias_rad_s, scale_factor; results/stat_regression.json: 8 of 8 claimed percentiles of those campaigns settle inside their bootstrap interval; results/pointing_budget.json: gp_0 quantified in 7 of 7 scenarios
- **robustness 0**: no sensitivity study or attribution names an input of the model (its inputs are the parts' errors, not the campaigns' dispersions)

### estimator: Estimator

QUEST, TRIAD and the multiplicative EKF with its gates. Overall **0**, limited by robustness.

- **verification 3**: docs/references.toml quest: checked (fsw-rs/tests/est.rs); docs/references.toml triad: checked (fsw-rs/tests/est.rs, fsw-rs/tests/fsw.rs); docs/references.toml mekf: checked (fsw-rs/tests/est.rs); results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 1**: no independent referent compares this model; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: DR-nav-001 (Aberration of starlight, onboard): proposed, unsigned; DR-nav-002 (The estimator's two gates): proposed, unsigned
- **uncertainty 2**: results/pointing_budget.json: gp_0 quantified in 7 of 7 scenarios
- **robustness 0**: no sensitivity study or attribution names an input of the model

### control_guidance: Control and guidance

the guidance frames, the pointing laws (PID, LQR, sliding mode) and the magnetic pointing laws. Overall **0**, limited by robustness.

- **verification 2**: docs/references.toml guidance: checked (fsw-rs/tests/ctl.rs); docs/references.toml lqr: checked (engine/crates/adcs-sim/tests/published.rs); docs/references.toml magnetorquer_laws: owed; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **validation 1**: no independent referent compares this model; results/engine_parity.json: the engine's verdict agrees with the twin's on 169 of 171 judged metrics (the same author's second implementation)
- **pedigree 1**: DR-ctl-001 (Gain design method with margins; integer-tick rate groups): proposed, unsigned; DR-gdn-001 (Nadir definition and yaw steering): proposed, unsigned
- **uncertainty 2**: results/pointing_budget.json: gp_1 quantified in 7 of 7 scenarios
- **robustness 0**: no sensitivity study or attribution names an input of the model

## Evidence files

- `docs/references.toml`
- `results/referents.json`
- `results/engine_parity.json`
- `matlab_sils/data/campaigns`
- `matlab_sils/data/scenarios`
- `matlab_sils/data/products`
- `matlab_sils/data/parts`
- `matlab_sils/cases`
- `design/decisions`
- `results/pointing_budget.json`
- `results/stat_regression.json`
- `results/sensitivity.json`
- `results/attribution.json`
- `matlab_sils/data/stated.json`

Copyright (c) 2026 Agastya. All rights reserved.
