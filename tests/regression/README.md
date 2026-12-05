# The regression copy

`design.tndb` is the design the repository builds and tests against (`docs/PLAN_2_0.md` S4,
`docs/OPERATING_2_0.md` W15). The repository holds no design data of its own: every file the code still
reads that is design is generated from this copy by `python3 tools/from_design.py`, and
`python3 tools/from_design.py --check` fails when one is not what the design gives.

**Which design it is.** Today's design (`tools/design_build.py`) built from the conversion of 1.0.0
(`tools/convert_2_0.py`, S3): every group's baseline release 0.1, converted and not yet signed by a person.
From S10 it is replaced by a copy of the current released design, taken when an application release is
prepared (W15): a new application must give that design's answers unchanged.

**How it was made** (6 Oct 2026, from the 1.0.0 sources now in `archive/design-1.0/`; made again 7 Oct 2026 with the
developer's revision S7.1b, `design/revisions_2_0.toml`, which the conversion applies on top; again on 7 Oct 2026
for the toolbox it names, `trinetra-toolbox/2`, S7.2; and again on 7 Oct 2026 with the revisions S7.2b, published data
read into env's nodes by `tools/readers.py`, and S7.3, env's methods for time, frames and the field, transcribed under
`design/revisions/S7.3/`, for the toolbox `trinetra-toolbox/3`; and again on 7 Oct 2026 with S7.3b-S7.3e, the
atmosphere, DE440, gravity and tides and relativity, their data read by `tools/readers.py` and their methods under
`design/revisions/S7.3b/` to `S7.3e/`: 9.6 MB, of which JB2008's SET indices are 2.5 MB; and again on 8 Oct 2026 with
S7.4, env's environment and disturbance torques and six values dyn states, and S7.5, dyn's plant, their methods under
`design/revisions/S7.4/` and `S7.5/`; and again on 8 Oct 2026 with S7.6, env's orbit (the fast orbit's forces and start, the
precision orbit's spacecraft force models, force set and sum), and S7.7, act's actuators and eight values act states, their
methods under `design/revisions/S7.6/` and `S7.7/`, for the toolbox `trinetra-toolbox/4` (erf); and again on 8 Oct 2026
with S7.8, sens's simple sensors, the sky they see and the rotors' telemetry and six values gdn states, and S7.9, the star
tracker's unit, its onboard table and its attitude, their methods under `design/revisions/S7.8/` and `S7.9/`; and again on 8
Oct 2026 with S7.10, the star tracker's image chain, its methods under `design/revisions/S7.10/`, for the toolbox
`trinetra-toolbox/5` (buffers whose length is the caller's); and again on 8 Oct 2026 with S7.11, the truth plant, the
case's orbit and epoch, the plant's start and the devices' descriptors, and seven values env states, and S7.12, the device
emulators' scaling, their methods under `design/revisions/S7.11/` and `S7.12/`; since S7.11 the engine's inputs include
`data/stated.json`, every stated value of the design, which the engine reads by node; and again on 8 Oct 2026 with S7.13,
the flight software's parameters, 77 of the 147 fsw_param_* methods under `design/revisions/S7.13/` and the rest stated,
with the tuning a law takes and the run's defaults when a scenario states none, so `data/stated.json` holds lists too,
`adcs-stated/2`; and again on 8 Oct 2026 with S7.14 and S7.14b, the power system, the rotors' jitter and the pointing
budget's terms (design, pnt) and the metrics (four new nodes of kpi), methods under `design/revisions/S7.14/` and
`S7.14b/`; and again on 8 Oct 2026 with S7.15, the sizing (design, act), the catalogue's derive rule and the design
loop's rules (four new nodes), methods under `design/revisions/S7.15/`; and again on 9 Oct 2026 with S7.15b, the Floquet
certificate (a new node of ctl), its method under `design/revisions/S7.15b/`, for the toolbox `trinetra-toolbox/6` (eig);
and again on 9 Oct 2026 with S7.19, the wiring: every method's inputs to the nodes that supply them, each method's function
and output where its module has several, and the inputs that are a run's, `[[revision.wire]]`, which adds input rows and
their ports and changes no method, table or value; and again on 6 Nov 2026 with S11.2, the twenty decision records of
`design/decisions/` (the 15 decision stubs of `docs/DESIGN_DECISIONS.md` and five owner questions of the inventory) as nodes of
kind decision, each in the group that owns it and unsigned, which hold text and no value, so `data/stated.json` is
unchanged; and again on 6 Nov 2026 with S11.4b, the onboard clock (a new method of fsw, its blob field stated) and S11.5, the
gyro chain of the flight software (the quiet-gyro count and the detumble exit's rate source of fsw_modes, the estimator's behaviour
with a quiet gyro in fsw_estimation, the rate damping of an invalid attitude in fsw_steplaws, their pseudocode under
`design/revisions/S11.4b/` and `S11.5/`, the stale-tick limit fsw_param_gyro_stale_ticks stated); and again on 6 Nov 2026 with
S11.6, the fine-pointing and magnetic gains on the angle (the factor 2 of the quaternion's vector part in fswrw.pc and fswmtq.pc,
the sliding modes' one slope, the analysis row gc_0, gc_1 stated as flown), the estimator's start (fsw_estimation: the tracker's
plausibility, TRIAD's refusal and covariance; fsw_param_st_norm_tol and fsw_param_triad_sin_min stated) and the rotor allocation's
limits (fsw_steplaws), their pseudocode under `design/revisions/S11.6/`: a method a node already
has is replaced by the revision's, and the flight algorithms' vectors are written again (`tools/pcode.py gen`) and then
carried into the node's cases by a second conversion; and again on 12 Nov 2026 with S12.1, sixteen new decision records and two amended (the 24 owner decisions of `docs/S12_INVENTORY.md` section 5, unsigned), text only; and again on 12 Nov 2026 with S12.2, published data read into env's nodes by `tools/readers.py` from files committed in the repository (IGRF-14, the IERS finals2000A and Leap_Second.dat snapshot with its stated expiries, CelesTrak's SW-All from 2020), nothing yet reading them; and again on 12 Nov 2026 with S12.4a, the leap-second table's validity end and a status past it in env_time_scales (P9), and again on 12 Nov 2026 with S12.4b, the Earth frame build of the truth orbit as the stated env_earth_frame_build (P2), and again on 12 Nov 2026 with S12.4c, the epoch spans of the design's data as the stated env_epoch_span (truth) and env_flight_epoch_span (flight) (E14), and again on 13 Nov 2026 with S12.5a, the onboard Earth frame (IAU 2006 precession with the IAU 2000B nutation, UT1 and the pole as three flight parameters set by telecommand) and the truth GNSS fix on the truth's frame (T5/E3), and again on 13 Nov 2026 with S12.5b, the aberration of starlight, truth tracker and onboard (E2), and again on 13 Nov 2026 with S12.6a, IGRF-14 as the one table (the engine's truth field, both flight softwares and the twin take env_igrf14_coefficients; the dipole's constants are read from it at a stated epoch; IGRF-13 retired; DR-env-001), and again on 13 Nov 2026 with S12.6b, the dipole's relations scaled by IGRF's reference radius a = 6371.2 km (E10), and again on 14 Nov 2026 with S12.7a, the truth field interpolated linearly between the environment's refreshes (E8), and again on 14 Nov 2026 with S12.7b, the truth field's error (a truth-only node, env_field_error: the ring current's Dst-scaled uniform field and the crust's random Gauss coefficients, drawn from the run's seed; DR-env-005; E5), and again on 14 Nov 2026 with S12.8, EGM2008 to degree and order 20 as a data node (env_egm2008_20x20, read by `tools/readers.py gfc` from the ICGEM file's truncation; the precision orbit's default field and the SILS force set's degree; DR-env-006; T4, P7), and again on 15 Nov 2026 with S12.9a, the loop's density takes its space-weather indices from a stated source (env_sw_source: the manual values, the default; the dated CelesTrak SW-All table; JB2008's SET indices; env_space_weather's dated rule and its refusals by name; DR-env-004; P1, P3, T6/E9), S12.9b, one activity table for the density bundle and the sizing survey (env_activity_table: values from the developer's memory of ECSS-E-ST-10-04C, unchecked; DR-env-003; P6) and S12.9c, DR-env-006's text and the zonal node's question corrected, and again on 29 Nov 2026 with S12.10a, the attitude torques' albedo and infrared on Knocke, Ries and Tapley (1988)'s zonal model over rings of the visible Earth with Knocke's constants (env_erp_torque_source; DR-env-010; E13) and the loop's shadow on POP's fine Earth, oblate with a 12 km atmosphere (E11), and again on 30 Nov 2026 with S12.10b, the LTAN read as mean solar time (env_ltan_convention) and the start's mean elements converted to the osculating state (DR-env-009; E12, P12), and again on 30 Nov 2026 with S12.10c, the orbit's drag on the torques' facets with the case's Cd (DR-env-007; P10) and a thermospheric wind of stated magnitudes by latitude and Kp, truth only, with its scale (env_wind_model, env_wind_scale_default; DR-env-008; E15), and again on 1 Dec 2026 with S12.15, 18 environment scenarios (beta extremes, seasons and activity levels per case, `design/revisions/S12.15/`) for the scenario `environment` block (DR-vv-005, DR-env-004; ENV-beta, ENV-storm, ENV-season), and again on 1 Dec 2026 with S12.14, DR-vv-004's text (the reference ledger's form, V1, and the physics relations' sourced, unused and owed marks, PV), text only, and again on 1 Dec 2026 with S12.14b, the JB2008 semiannual term's day of the year taken from the calendar date of the modified Julian date (env_jb2008; tmoutd had handed invjday a Julian date; the developer's, unsigned), and again on 4 Dec 2026 with S12.19, the requirement lines the user stated in session (`design/revisions/S12.19/`: both cases sized, the stated lines' proposal rows removed; stated by the user, the developer's proposed values adopted, unsigned), and again on 5 Dec 2026 with S13.2, the statistics core (`design/revisions/S13.2/`: the ECSS relative, mean and drift errors over sliding windows, the statistic's sense, no ADCS power over no sample, the default reading of a requirement by its kind and DR-kpi-002 as a decision node; the developer's, unsigned), and again on 4 Dec 2026 with S13.5, the estimator's two gates (`design/revisions/S13.5/`: the vector gate's 2 degrees of freedom, fsw_param_mekf_gate 13.8155, and the star tracker's gate, the new fsw_param_mekf_gate_st 16.27 with the restart after 30 refusals; DR-nav-002 carried as a node of kind decision; the developer's, unsigned), merged with S13.2 on 5 Dec 2026 (the conversion applies both), and again on 5 Dec 2026 with S13.7, the margins of each mode's closed loop (`design/revisions/S13.7/`: the new method node ctl_margin_loops, module margins; DR-ctl-002 carried as a node of kind decision; the developer's, unsigned), and again on 5 Dec 2026 with S13.11, orbit exchange (`design/revisions_2_0.toml`, text only: DR-env-012, the OEM export with the frame written as ICRF, and DR-vv-010, the validation readers in Python, carried as nodes of kind decision; the developer's, unsigned), and again on 5 Dec 2026 with S13.4, the campaigns' seeds and the detumble campaign's flight time (`design/revisions/S13.4/`: no two campaigns share a seed, mc_detumble_ais flies the scenario's 17,220 s; DR-vv-008, dispersion pedigree, carried as a node of kind decision; the developer's, unsigned), and again on 5 Dec 2026 with S13.9, sensitivity and the worst-case search (`design/revisions/S13.9/`: the new method node vv_sensitivity_search, module sensitivity, Morris's effects, the Sobol indices, the screen and the search's comparisons; the sample sizes as five stated parameters of vv; the edge campaigns flying every dispersion of their Monte Carlo, a search seed of their own and the searched corner of each judged requirement; DR-vv-006 carried as a node of kind decision; the developer's, unsigned): 13.8 MB):

    python3 tools/convert_2_0.py --out DRIVE
    python3 tools/design_build.py DRIVE --out tests/regression/design.tndb

The two commands give the same bytes every time. A design change before the ownership stage is a revision in
`design/revisions_2_0.toml` (the developer's, unsigned, with its reason), and this copy is made again with them.

**What it proves.** `results/PARITY_2_0.md`: the engine reading this design alone gives 1.0.0's inputs,
parameter blobs, runs, campaigns and evaluation.

Never edit it by hand. Change the design, release it, and take a new copy.
