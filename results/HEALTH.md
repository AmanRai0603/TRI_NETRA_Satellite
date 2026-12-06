# The health map

**In one line:** every node's health for each case, worst first, rolled up group by group to the ADCS; each closure's answer, its range verdict and tornado; and, for every closure that does not close, the nodes that cause it (`tools/health.py`, `docs/OPERATING_2_0.md` §6).

Health, worst first: **fails**, **refused**, **blocked**, **open**, **unproven**, **tight**, **closes**. A node shows the worst that applies and lists every one.

## Built-in: relations still in code

**0 built-in nodes**, relations still in compiled code (docs/PLAN_2_0.md S7 lowers this to zero): none.

Not counted: 5 nodes describe code by the boundary (docs/SYSTEM_MODEL.md §7): `l3_fsw_row_01` (runtime), `l3_fsw_row_02` (runtime), `l3_fsw_row_03` (runtime), `l3_fsw_row_04` (runtime), `l3_fsw_row_10` (test).

## ais_3u: the ADCS is **fails**

From `tests/regression/design.tndb`.

| Group | Health | Nodes by health |
|---|---|---|
| act | **open** | 51 open, 115 unproven |
| business | **open** | 32 open, 8 unproven |
| catalogue | **open** | 8 open, 95 unproven |
| ctl | **open** | 24 open, 19 unproven |
| design | **open** | 17 open, 45 unproven |
| dyn | **open** | 5 open, 36 unproven |
| env | **blocked** | 1 blocked, 9 open, 131 unproven |
| fdir | **open** | 5 open, 7 unproven |
| fsw | **blocked** | 6 blocked, 24 open, 176 unproven |
| gdn | **open** | 18 open, 22 unproven |
| hils | **open** | 47 open, 19 unproven |
| kpi | **fails** | 4 fails, 34 blocked, 40 open, 27 unproven |
| lab | **open** | 37 open, 6 unproven |
| nav | **open** | 22 open, 18 unproven |
| oils | **open** | 31 open, 12 unproven |
| pnt | **blocked** | 2 blocked, 18 open, 15 unproven |
| programme | **open** | 5 open, 16 unproven |
| risk | **blocked** | 3 blocked, 19 open, 4 unproven |
| sens | **open** | 15 open, 30 unproven |
| systems | **open** | 5 open, 36 unproven |
| vv | **open** | 20 open, 32 unproven |

| Closure | Answer | Range verdict | Tornado: widest bars (margin at low → at high) | Cause |
|---|---|---|---|---|
| `kpi_absolute_pointing_error_ape_verified` | not demonstrated | closes for part of it: 20 of 42 runs hold; it fails at edge_nadir_ais run 1, edge_nadir_ais run 3, edge_nadir_ais run 4, edge_nadir_ais run 6, edge_nadir_ais run 8, edge_nadir_ais run 10, … | residual_dipole (-0.66 → -1.07); solar_flux (0.0575 → -0.163); initial_error_deg (-0.0963 → 0.062) | residual_dipole in edge_nadir_ais: the widest bar: margin -0.6598 at its low end, -1.065 at its high end; residual_dipole (mu* 60.1 deg), epoch_days (mu* 48.1 deg), arg_lat_deg (mu* 37.8 deg) in edge_nadir_ais: its drivers, by Morris's mu* (ape_los_last_orbit; tools/sensitivity.py) |
| `kpi_absolute_pointing_error_ape_analysis` | blocked | gp_5 has no value (needs terms[1] from gp_0 (not computed), terms[2] from gp_1 (not computed), terms[3] from gp_2 (not computed), terms[4] from gp_3 (not computed), terms[5] from gp_4 (not computed)) | — | `gp_0` (pnt): computed during a run (generated into adcs-sim): its inputs ake are the run's state and the product it flies, not rows of the design; `gp_1` (pnt): computed during a run (generated into adcs-sim): its inputs ape, ake are the run's state and the product it flies, not rows of the design; `gp_2` (pnt): computed during a run (generated into adcs-sim): its inputs a are the run's state and the product it flies, not rows of the design |
| `kpi_absolute_knowledge_error_ake_verified` | not demonstrated | closes for the whole range: all 42 runs hold (least margin 0.02163) | ltan_h (0.067 → 0.043); solar_flux (0.0505 → 0.0731); epoch_days (0.0549 → 0.0378) | — |
| `kpi_absolute_knowledge_error_ake_analysis` | blocked | ge_5 has no value (no value, relation or pseudocode yet) | — | `ge_5` (nav): an open block: not decided yet |
| `kpi_relative_pointing_error_rpe_verified` | blocked | not stated: the requirement p1k_2 has no value (the case does not state req.rpe); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_2` (kpi): an open block: not decided yet |
| `kpi_relative_pointing_error_rpe_analysis` | blocked | not stated: the requirement p1k_2 has no value (the case does not state req.rpe); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_2` (kpi): an open block: not decided yet |
| `kpi_pointing_drift_error_pde_verified` | blocked | not stated: the requirement p1k_3 has no value (the case does not state req.pde); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_3` (kpi): an open block: not decided yet |
| `kpi_pointing_drift_error_pde_analysis` | blocked | not stated: the requirement p1k_3 has no value (the case does not state req.pde); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_3` (kpi): an open block: not decided yet |
| `kpi_rate_stability_verified` | blocked | not stated: the requirement p1k_4 has no value (the case does not state req.rks); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_4` (kpi): an open block: not decided yet |
| `kpi_relative_knowledge_error_rke_verified` | blocked | not stated: the requirement p1k_5 has no value (the case does not state req.rke); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_5` (kpi): an open block: not decided yet |
| `kpi_reference_slew_time_verified` | blocked | p2a_0 has no value (evidence: no engine campaign of this case judges a metric against req.slew) | — | `p2a_0` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.slew) |
| `kpi_reference_slew_time_analysis` | blocked | gc_5 has no value (no value, relation or pseudocode yet) | — | `gc_5` (ctl): an open block: not decided yet |
| `kpi_settling_time_after_a_slew_verified` | blocked | not stated: the requirement p2k_1 has no value (the case does not state req.settle); a person states it, the developer's proposal is not one (DR-design-004) | — | `p2k_1` (kpi): an open block: not decided yet |
| `kpi_settling_time_after_a_slew_analysis` | blocked | not stated: the requirement p2k_1 has no value (the case does not state req.settle); a person states it, the developer's proposal is not one (DR-design-004) | — | `p2k_1` (kpi): an open block: not decided yet |
| `kpi_slews_per_orbit_verified` | blocked | not stated: the requirement p2k_2 has no value (the case does not state req.spo); a person states it, the developer's proposal is not one (DR-design-004) | — | `p2k_2` (kpi): an open block: not decided yet |
| `kpi_target_tracking_rate_verified` | blocked | not stated: the requirement p2k_3 has no value (the case does not state req.track); a person states it, the developer's proposal is not one (DR-design-004) | — | `p2k_3` (kpi): an open block: not decided yet |
| `kpi_maximum_body_rate_verified` | blocked | p2a_4 has no value (evidence: no engine campaign of this case judges a metric against req.wmax) | — | `p2a_4` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.wmax) |
| `kpi_detumble_time_verified` | fail | closes for the whole range: all 12 runs hold (least margin 1.253e+04) | — | none ranked in results/sensitivity.json: no sensitivity study judges this requirement, so no driver is named (tools/sensitivity.py) |
| `kpi_detumble_time_analysis` | blocked | gq_0 has no value (no value, relation or pseudocode yet) | — | `gq_0` (gdn): an open block: not decided yet |
| `kpi_sun_acquisition_time_in_safe_mode_verified` | blocked | not stated: the requirement p3k_1 has no value (the case does not state req.sunacq); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_1` (kpi): an open block: not decided yet |
| `kpi_sun_acquisition_time_in_safe_mode_analysis` | blocked | not stated: the requirement p3k_1 has no value (the case does not state req.sunacq); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_1` (kpi): an open block: not decided yet |
| `kpi_faults_tolerated_verified` | blocked | not stated: the requirement p3k_2 has no value (the case does not state req.faults); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_2` (kpi): an open block: not decided yet |
| `kpi_faults_tolerated_analysis` | blocked | not stated: the requirement p3k_2 has no value (the case does not state req.faults); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_2` (kpi): an open block: not decided yet |
| `kpi_recovery_time_after_a_single_fault_verified` | blocked | not stated: the requirement p3k_3 has no value (the case does not state req.recover); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_3` (kpi): an open block: not decided yet |
| `kpi_recovery_time_after_a_single_fault_analysis` | blocked | not stated: the requirement p3k_3 has no value (the case does not state req.recover); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_3` (kpi): an open block: not decided yet |
| `kpi_momentum_saturation_margin_verified` | blocked | not stated: the requirement p3k_4 has no value (the case does not state req.hsat); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_4` (kpi): an open block: not decided yet |
| `kpi_momentum_dump_interval_verified` | blocked | p3a_5 has no value (evidence: no engine campaign of this case judges a metric against req.dump) | — | `p3a_5` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.dump) |
| `kpi_momentum_dump_interval_analysis` | blocked | gq_4 has no value (no value, relation or pseudocode yet) | — | `gq_4` (gdn): an open block: not decided yet |
| `kpi_adcs_mass_verified` | blocked | p4a_0 has no value (evidence: no engine campaign of this case judges a metric against req.mass) | — | `p4a_0` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.mass) |
| `kpi_adcs_mass_analysis` | blocked | gb_0 has no value (its module has 7 functions and names none for this node (by its id or its output's symbol)) | — | `gb_0` (design): its module has 7 functions and names none for this node (by its id or its output's symbol) |
| `kpi_adcs_orbit_average_power_verified` | fail | closes for the whole range: all 42 runs hold (least margin 0.04451) | residual_dipole (0.494 → 0.487); arg_lat_deg (0.489 → 0.489); epoch_days (0.489 → 0.489) | residual_dipole (mu* 0.00699 W), initial_error_deg (mu* 0.000998 W), inertia (mu* 0.000938 W) in edge_nadir_ais: its drivers, by Morris's mu* (power_mean; tools/sensitivity.py) |
| `kpi_adcs_orbit_average_power_analysis` | blocked | gb_1 has no value (its module has 7 functions and names none for this node (by its id or its output's symbol)) | — | `gb_1` (design): its module has 7 functions and names none for this node (by its id or its output's symbol) |
| `kpi_adcs_peak_power_verified` | blocked | not stated: the requirement p4k_2 has no value (the case does not state req.ppk); a person states it, the developer's proposal is not one (DR-design-004) | — | `p4k_2` (kpi): an open block: not decided yet |
| `kpi_adcs_peak_power_analysis` | blocked | not stated: the requirement p4k_2 has no value (the case does not state req.ppk); a person states it, the developer's proposal is not one (DR-design-004) | — | `p4k_2` (kpi): an open block: not decided yet |
| `kpi_adcs_volume_verified` | blocked | p4a_3 has no value (evidence: no engine campaign of this case judges a metric against req.vol) | — | `p4a_3` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.vol) |
| `kpi_adcs_volume_analysis` | blocked | gb_3 has no value (its module has 7 functions and names none for this node (by its id or its output's symbol)) | — | `gb_3` (design): its module has 7 functions and names none for this node (by its id or its output's symbol) |
| `kpi_rcs_propellant_per_year_verified` | blocked | not stated: the requirement p4k_4 has no value (the case does not state req.prop); a person states it, the developer's proposal is not one (DR-design-004) | — | `p4k_4` (kpi): an open block: not decided yet |
| `kpi_rcs_propellant_per_year_analysis` | blocked | not stated: the requirement p4k_4 has no value (the case does not state req.prop); a person states it, the developer's proposal is not one (DR-design-004) | — | `p4k_4` (kpi): an open block: not decided yet |

**Nodes that fail, refuse or are tight:**

- `kpi_adcs_orbit_average_power_verified` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour built-in -> closure: a KPI closure: the library compares its requirement with its achieved value in the requirement's sense (its closure row); no code computes it; fails: p4a_1 = 1.955 W <= 2.0 Watt (p4k_1); read each run; 12 of 12 runs within it: fail (the selected design is marked infeasible)
- `kpi_detumble_time_verified` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour built-in -> closure: a KPI closure: the library compares its requirement with its achieved value in the requirement's sense (its closure row); no code computes it; fails: p3a_0 = 75.11 min <= 284.0 Minute (p3k_0); read each run; 12 of 12 runs within it: fail (the selected design is marked infeasible)
- `p3a_0` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour open -> evidence: a KPI's evidence row: the campaign metric it names answers it (by result id); the same behaviour as every achieved holder; fails: decides kpi_detumble_time_verified, which fails
- `p4a_1` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour open -> evidence: a KPI's evidence row: the campaign metric it names answers it (by result id); the same behaviour as every achieved holder; fails: decides kpi_adcs_orbit_average_power_verified, which fails

## ais_img_3u: the ADCS is **fails**

From `tests/regression/design.tndb`.

| Group | Health | Nodes by health |
|---|---|---|
| act | **open** | 51 open, 115 unproven |
| business | **open** | 32 open, 8 unproven |
| catalogue | **open** | 8 open, 95 unproven |
| ctl | **open** | 24 open, 19 unproven |
| design | **open** | 17 open, 45 unproven |
| dyn | **open** | 5 open, 36 unproven |
| env | **blocked** | 1 blocked, 9 open, 131 unproven |
| fdir | **open** | 5 open, 7 unproven |
| fsw | **blocked** | 6 blocked, 24 open, 176 unproven |
| gdn | **open** | 18 open, 22 unproven |
| hils | **open** | 47 open, 19 unproven |
| kpi | **fails** | 8 fails, 33 blocked, 38 open, 26 unproven |
| lab | **open** | 37 open, 6 unproven |
| nav | **open** | 22 open, 18 unproven |
| oils | **open** | 31 open, 12 unproven |
| pnt | **blocked** | 2 blocked, 18 open, 15 unproven |
| programme | **open** | 5 open, 16 unproven |
| risk | **blocked** | 3 blocked, 19 open, 4 unproven |
| sens | **open** | 15 open, 30 unproven |
| systems | **open** | 5 open, 36 unproven |
| vv | **open** | 20 open, 32 unproven |

| Closure | Answer | Range verdict | Tornado: widest bars (margin at low → at high) | Cause |
|---|---|---|---|---|
| `kpi_absolute_pointing_error_ape_verified` | fail | closes for part of it: 30 of 42 runs hold; it fails at mc_dispatch_ais_img_3u run 1, mc_dispatch_ais_img_3u run 2, mc_dispatch_ais_img_3u run 3, mc_dispatch_ais_img_3u run 4, mc_dispatch_ais_img_3u run 5, mc_dispatch_ais_img_3u run 6, … | solar_flux (7.86e-05 → 0.000104); alt_km (7.81e-05 → 9.32e-05); accommodation (9.29e-05 → 0.000106) | solar_flux in edge_fine_img: the widest bar: margin 7.861e-05 at its low end, 0.0001036 at its high end; epoch_days (mu* 0.38 deg), initial_error_deg (mu* 0.174 deg), arg_lat_deg (mu* 0.104 deg) in edge_fine_img: its drivers, by Morris's mu* (ape_los_eclipse_60s_p9973; tools/sensitivity.py) |
| `kpi_absolute_pointing_error_ape_analysis` | blocked | gp_5 has no value (needs terms[1] from gp_0 (not computed), terms[2] from gp_1 (not computed), terms[3] from gp_2 (not computed), terms[4] from gp_3 (not computed), terms[5] from gp_4 (not computed)) | — | `gp_0` (pnt): computed during a run (generated into adcs-sim): its inputs ake are the run's state and the product it flies, not rows of the design; `gp_1` (pnt): computed during a run (generated into adcs-sim): its inputs ape, ake are the run's state and the product it flies, not rows of the design; `gp_2` (pnt): computed during a run (generated into adcs-sim): its inputs a are the run's state and the product it flies, not rows of the design |
| `kpi_absolute_knowledge_error_ake_verified` | fail | closes for part of it: 26 of 42 runs hold; it fails at edge_fine_img run 21, edge_fine_img run 25, edge_fine_img run 27, edge_fine_img run 28, mc_dispatch_ais_img_3u run 1, mc_dispatch_ais_img_3u run 2, … | ltan_h (-0.000287 → 3.24e-05); arg_lat_deg (4.68e-05 → 3.62e-05); inertia (4.62e-05 → 3.7e-05) | ltan_h in edge_fine_img: the widest bar: margin -0.0002867 at its low end, 3.238e-05 at its high end; epoch_days (mu* 0.0113 deg), ltan_h (mu* 0.00809 deg), alt_km (mu* 0.00292 deg) in edge_fine_img: its drivers, by Morris's mu* (ake_los_p9973; tools/sensitivity.py) |
| `kpi_absolute_knowledge_error_ake_analysis` | blocked | ge_5 has no value (no value, relation or pseudocode yet) | — | `ge_5` (nav): an open block: not decided yet |
| `kpi_relative_pointing_error_rpe_verified` | blocked | not stated: the requirement p1k_2 has no value (the case does not state req.rpe); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_2` (kpi): an open block: not decided yet |
| `kpi_relative_pointing_error_rpe_analysis` | blocked | not stated: the requirement p1k_2 has no value (the case does not state req.rpe); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_2` (kpi): an open block: not decided yet |
| `kpi_pointing_drift_error_pde_verified` | blocked | not stated: the requirement p1k_3 has no value (the case does not state req.pde); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_3` (kpi): an open block: not decided yet |
| `kpi_pointing_drift_error_pde_analysis` | blocked | not stated: the requirement p1k_3 has no value (the case does not state req.pde); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_3` (kpi): an open block: not decided yet |
| `kpi_rate_stability_verified` | blocked | p1a_4 has no value (evidence: no engine campaign of this case judges a metric against req.rks) | — | `p1a_4` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.rks) |
| `kpi_relative_knowledge_error_rke_verified` | blocked | not stated: the requirement p1k_5 has no value (the case does not state req.rke); a person states it, the developer's proposal is not one (DR-design-004) | — | `p1k_5` (kpi): an open block: not decided yet |
| `kpi_reference_slew_time_verified` | blocked | p2a_0 has no value (evidence: no engine campaign of this case judges a metric against req.slew) | — | `p2a_0` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.slew) |
| `kpi_reference_slew_time_analysis` | blocked | gc_5 has no value (no value, relation or pseudocode yet) | — | `gc_5` (ctl): an open block: not decided yet |
| `kpi_settling_time_after_a_slew_verified` | blocked | p2a_1 has no value (evidence: no engine campaign of this case judges a metric against req.settle) | — | `p2a_1` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.settle) |
| `kpi_settling_time_after_a_slew_analysis` | pass | by analysis: the design graph gives one value; its inputs carry no range yet | — | — |
| `kpi_slews_per_orbit_verified` | blocked | not stated: the requirement p2k_2 has no value (the case does not state req.spo); a person states it, the developer's proposal is not one (DR-design-004) | — | `p2k_2` (kpi): an open block: not decided yet |
| `kpi_target_tracking_rate_verified` | blocked | not stated: the requirement p2k_3 has no value (the case does not state req.track); a person states it, the developer's proposal is not one (DR-design-004) | — | `p2k_3` (kpi): an open block: not decided yet |
| `kpi_maximum_body_rate_verified` | blocked | p2a_4 has no value (evidence: no engine campaign of this case judges a metric against req.wmax) | — | `p2a_4` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.wmax) |
| `kpi_detumble_time_verified` | fail | closes for the whole range: all 12 runs hold (least margin 1.292e+04) | — | none ranked in results/sensitivity.json: no sensitivity study judges this requirement, so no driver is named (tools/sensitivity.py) |
| `kpi_detumble_time_analysis` | blocked | gq_0 has no value (no value, relation or pseudocode yet) | — | `gq_0` (gdn): an open block: not decided yet |
| `kpi_sun_acquisition_time_in_safe_mode_verified` | blocked | not stated: the requirement p3k_1 has no value (the case does not state req.sunacq); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_1` (kpi): an open block: not decided yet |
| `kpi_sun_acquisition_time_in_safe_mode_analysis` | blocked | not stated: the requirement p3k_1 has no value (the case does not state req.sunacq); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_1` (kpi): an open block: not decided yet |
| `kpi_faults_tolerated_verified` | blocked | not stated: the requirement p3k_2 has no value (the case does not state req.faults); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_2` (kpi): an open block: not decided yet |
| `kpi_faults_tolerated_analysis` | blocked | not stated: the requirement p3k_2 has no value (the case does not state req.faults); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_2` (kpi): an open block: not decided yet |
| `kpi_recovery_time_after_a_single_fault_verified` | blocked | not stated: the requirement p3k_3 has no value (the case does not state req.recover); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_3` (kpi): an open block: not decided yet |
| `kpi_recovery_time_after_a_single_fault_analysis` | blocked | not stated: the requirement p3k_3 has no value (the case does not state req.recover); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_3` (kpi): an open block: not decided yet |
| `kpi_momentum_saturation_margin_verified` | blocked | not stated: the requirement p3k_4 has no value (the case does not state req.hsat); a person states it, the developer's proposal is not one (DR-design-004) | — | `p3k_4` (kpi): an open block: not decided yet |
| `kpi_momentum_dump_interval_verified` | blocked | p3a_5 has no value (evidence: no engine campaign of this case judges a metric against req.dump) | — | `p3a_5` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.dump) |
| `kpi_momentum_dump_interval_analysis` | blocked | gq_4 has no value (no value, relation or pseudocode yet) | — | `gq_4` (gdn): an open block: not decided yet |
| `kpi_adcs_mass_verified` | blocked | p4a_0 has no value (evidence: no engine campaign of this case judges a metric against req.mass) | — | `p4a_0` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.mass) |
| `kpi_adcs_mass_analysis` | blocked | gb_0 has no value (its module has 7 functions and names none for this node (by its id or its output's symbol)) | — | `gb_0` (design): its module has 7 functions and names none for this node (by its id or its output's symbol) |
| `kpi_adcs_orbit_average_power_verified` | fail | closes for the whole range: all 42 runs hold (least margin 0.9312) | residual_dipole (0.936 → 0.931); accommodation (0.935 → 0.934); alt_km (0.935 → 0.933) | epoch_days (mu* 0.00457 W), arg_lat_deg (mu* 0.00369 W), ltan_h (mu* 0.00176 W) in edge_fine_img: its drivers, by Morris's mu* (power_mean; tools/sensitivity.py) |
| `kpi_adcs_orbit_average_power_analysis` | blocked | gb_1 has no value (its module has 7 functions and names none for this node (by its id or its output's symbol)) | — | `gb_1` (design): its module has 7 functions and names none for this node (by its id or its output's symbol) |
| `kpi_adcs_peak_power_verified` | blocked | not stated: the requirement p4k_2 has no value (the case does not state req.ppk); a person states it, the developer's proposal is not one (DR-design-004) | — | `p4k_2` (kpi): an open block: not decided yet |
| `kpi_adcs_peak_power_analysis` | blocked | not stated: the requirement p4k_2 has no value (the case does not state req.ppk); a person states it, the developer's proposal is not one (DR-design-004) | — | `p4k_2` (kpi): an open block: not decided yet |
| `kpi_adcs_volume_verified` | blocked | p4a_3 has no value (evidence: no engine campaign of this case judges a metric against req.vol) | — | `p4a_3` (kpi): evidence that no run gives yet (evidence: no engine campaign of this case judges a metric against req.vol) |
| `kpi_adcs_volume_analysis` | blocked | gb_3 has no value (its module has 7 functions and names none for this node (by its id or its output's symbol)) | — | `gb_3` (design): its module has 7 functions and names none for this node (by its id or its output's symbol) |
| `kpi_rcs_propellant_per_year_verified` | blocked | not stated: the requirement p4k_4 has no value (the case does not state req.prop); a person states it, the developer's proposal is not one (DR-design-004) | — | `p4k_4` (kpi): an open block: not decided yet |
| `kpi_rcs_propellant_per_year_analysis` | blocked | not stated: the requirement p4k_4 has no value (the case does not state req.prop); a person states it, the developer's proposal is not one (DR-design-004) | — | `p4k_4` (kpi): an open block: not decided yet |

**Nodes that fail, refuse or are tight:**

- `kpi_absolute_knowledge_error_ake_verified` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour built-in -> closure: a KPI closure: the library compares its requirement with its achieved value in the requirement's sense (its closure row); no code computes it; fails: p1a_1 = 0.03396 deg <= 0.005 Degree (p1k_1); read temporal at 99.73 %; 0 of 12 runs within it, to show 99.73 %: fail (R <= 0.2209 at 95 %)
- `kpi_absolute_pointing_error_ape_verified` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour built-in -> closure: a KPI closure: the library compares its requirement with its achieved value in the requirement's sense (its closure row); no code computes it; fails: p1a_0 = 57.59 deg <= 0.01 Degree (p1k_0); read temporal at 99.73 %; 0 of 12 runs within it, to show 99.73 %: fail (R <= 0.2209 at 95 %)
- `kpi_adcs_orbit_average_power_verified` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour built-in -> closure: a KPI closure: the library compares its requirement with its achieved value in the requirement's sense (its closure row); no code computes it; fails: p4a_1 = 3.576 W <= 6.0 Watt (p4k_1); read each run; 12 of 12 runs within it: fail (the selected design is marked infeasible)
- `kpi_detumble_time_verified` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour built-in -> closure: a KPI closure: the library compares its requirement with its achieved value in the requirement's sense (its closure row); no code computes it; fails: p3a_0 = 68.66 min <= 284.0 Minute (p3k_0); read each run; 12 of 12 runs within it: fail (the selected design is marked infeasible)
- `p1a_0` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour open -> evidence: a KPI's evidence row: the campaign metric it names answers it (by result id); the same behaviour as every achieved holder; fails: decides kpi_absolute_pointing_error_ape_verified, which fails
- `p1a_1` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour open -> evidence: a KPI's evidence row: the campaign metric it names answers it (by result id); the same behaviour as every achieved holder; fails: decides kpi_absolute_knowledge_error_ake_verified, which fails
- `p3a_0` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour open -> evidence: a KPI's evidence row: the campaign metric it names answers it (by result id); the same behaviour as every achieved holder; fails: decides kpi_detumble_time_verified, which fails
- `p4a_1` (kpi): fails: unproven: converted from 1.0.0, not yet signed by a person; the developer's revision S7.1b (2026-10-07), not yet signed by a person: behaviour open -> evidence: a KPI's evidence row: the campaign metric it names answers it (by result id); the same behaviour as every achieved holder; fails: decides kpi_adcs_orbit_average_power_verified, which fails

