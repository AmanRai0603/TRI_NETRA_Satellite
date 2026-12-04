# S13 inventory: margins, statistics, budgets (U2)

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

> **Kind:** inventory · **For:** the owner and the developer · **Status:** step 1 of S13 (4 Dec 2026), traced by two
> read-only agents at 31ae17ab and written by the main session. Nothing here is signed; each decision carries the
> developer's proposed default.

S13 in `docs/PLAN_2_0.md`: **done when every mode reports margins, and every claim either passes with confidence or
names its drivers.** It fails today on both halves: no loop reports a gain, phase or delay margin (only the coils-only
nadir loop has a Floquet certificate), and no failing claim names its driver (the tornado is one-at-a-time edges; no
campaign attributes its failing runs).

Already done before S13 and not repeated: A1 (one verdict function), A2, A5 (realisable inertia draws), A7 (eclipse
windows), TS3 (S11.6), Y15 (the tip-off a range, S12.12), TS1 (S12.3). req.detumble is now stated (S12.19), which
settles the inventory's question on A14.

## 1 · Summary table

| id | group | status | lives | kind | size | step |
| --- | --- | --- | --- | --- | --- | --- |
| A8 | statistics | open | both | code | S | S13.2 |
| A12 | statistics | open | both | code | S | S13.2 |
| A18 | statistics | partly fixed | code | code | S | S13.2 |
| A6 | statistics | partly fixed | both | code | M | S13.2 |
| A17 | statistics | open | code | code | S | S13.2 |
| A10 | verdicts | open | code | code | S | S13.3 |
| A11 | verdicts | open | code | code | S | S13.3 |
| A16 | campaigns | open | code | code | S | S13.4 |
| A15 | campaigns | open | both | code | S | S13.4 |
| A14 | campaigns | partly fixed | code | code | S | S13.4 |
| S6 | estimator | open | both | code | M | S13.5 |
| G10 | estimator | open | both | code | S | S13.5 |
| TS2 | tests | open | code | code | M | S13.5 |
| A4 | budgets | open | both | code | M | S13.6 |
| D2 | scope | partly fixed | both | code + owner values | S-M | S13.6 |
| T1 | margins | open | both | code | M-L | S13.7 |
| S3 | scope | partly fixed | both | code | S | S13.8 |
| TS9 (U2 part) | tests | partly fixed | both | code | M-L | S13.8 |
| T2 | drivers | partly fixed | both | code | M-L | S13.9 |
| A9 | campaigns | open | code | code | M | S13.9 |
| Y6 | robustness | open | both | code | M | S13.10 |
| S1 | scope | open | code | code | M | S13.10 |
| TS10 | tests | partly fixed | both | code | S-M | S13.10 |
| OEM | orbit | open | code | code | S-M | S13.11 |
| P13 | orbit | open | code | code | M | S13.11 |
| TS12-BSK | referents | open | code | code | L | S13.12 |
| TS12-OREKIT | referents | open | code | code | L | S13.12 |
| VAL | referents | partly fixed | code | code | L | S13.12 |
| TS12-42 | referents | blocked | code | — | L | not in scope |
| T3/A13 | credibility | open | both | code + decide | M | S13.13 |

30 items: 18 open, 9 partly fixed, 1 blocked; 9 owner decisions of this inventory are new (§3), one (A14) settled by S12.19.

## 2 · The items

### statistics core

**A8** RPE, MPE and PDE on fixed blocks, not sliding windows. Known from `design/revisions/S7.14b/kpiecss.pc` (consecutive
blocks from the first sample), `adcs-sim/src/gen/kpiecss.rs`, `metrics.rs:158`. Fails before: a ramp of 0.001 deg/s,
delta 10 s, window 25 s must give drift 0.01 deg at every offset; a step on a block boundary shows PDE 0 on fixed blocks
and 0.01 deg on a sliding window. Design then code, S.

**A12** A `>=` requirement takes the best tail. `tools/evaluate.py:242-275` takes P95/P99.73/MAX whatever the sense.
Fails before: values 1..100, requirement ">= 50" at 95 %: the statistic must be the 5th percentile (5), not 95; today a
failing design passes. Design (`kpi_statistic` gains the sense) then code, S.

**A18** The strictest level applied to unstated metrics (`engine_campaigns.py:236-239`, max over the scenario's levels);
`power_peak` over an empty or all-NaN series must give no value (the f64::MIN fold is unverified). Code, S.

**A6** The claim interpretation (ECSS ensemble, temporal, mixed) is computed (`engine_campaigns.py:282-340`) but nothing
judges by it; `evaluate.py:239-285` uses the temporal statistic; cases carry only `level`, no `interpretation` or
`confidence`; the CP lower bound is not shown. Fails before: two runs high at different instants give different ensemble
and temporal values; a requirement stated "ensemble" must be judged by the ensemble. Design (kpi rows, DR-kpi-001) and
code, M.

**A17** Ensemble aligned by sample index (`engine_campaigns.py:316-324`, `x[:n]`). Fails before: runs offset by half a
step must align by time or be refused. Code, S.

### verdicts

**A10** `tools/trace.py:105-150` takes a verdict from one stored nominal run. Fails before: a requirement whose campaign
passes 20 of 24 must trace "not met or not demonstrated". Code, S.

**A11** Units and levels unchecked: `evaluate.py` and `health.py:128` drop a metric silently when its unit is unknown.
Fails before: "arcsec" converted, "Furlong" refused by name, a level of "99,73" or ">100" refused. Code, S.

### campaigns

**A16** Campaigns share seeds: 20260930 in `mc_agile_rw_rcs`, `mc_slew_cmg`, `mc_slew_img`; 20260929 in `mc_fine_img`
and `edge_fine_img`; 20260928 in `mc_nadir_ais` and `edge_nadir_ais`. Fails before: a test that no two campaigns share
a stream. Code, S; re-flies the campaigns.

**A15** Every dispersion uniform, no pedigree (`engine_campaigns.py:46-80`). Fails before: a `normal` dispersion's mean
and sigma within their standard error over 5,000 draws; a dispersion with no `source` is labelled. Code, S.

**A14** `mc_detumble_ais` flies 11,480 s against the scenario's 17,220 s and the stated 284 min (17,040 s); 24 runs.
Fails before: the campaign flies at least the requirement's time; with a stated level 99.73 % at 95 % it sizes to 1,109
runs, and 24 runs read "not demonstrated". Code, S.

### estimator

**S6** The star-tracker update is ungated (`fsw/src/adcs_fsw.c:291` passes gate 0); the only consistency test is the
twin's `t_mekf` (6 runs, a loose 3.5..10 band); no covariance is recorded (`adcs-sim/src/rec.rs`). Fails before: (1) the
6-state time-averaged NEES over 50 independent samples lies in the exact chi-square band (about 5.0 to 7.0); (2) a
tracker quaternion 5 deg off a converged filter is refused (today taken). Design (`estimation.pc` tracker gate) and
code, M.

**G10** The vector-update gate counts 3 degrees of freedom for a rank-2 measurement (`estimation.pc:127-161, 225-242`,
16.27 = 99.9 % at 3 dof). Fails before: the false-refusal rate at gate g with 2 dof is exp(-g/2): 2.9e-4 at 16.27, not
the 1e-3 stated; the 2-dof gate at 99.9 % is 2 ln 1000 = 13.8155; a 3.9-sigma in-plane error (chi-square 15.2) is
refused only by the corrected gate. Design and code, S.

**TS2** NEES/NIS consistency tests: 50 seeds x 3 orbits, NEES and NIS per sensor in their exact chi-square 95 % bands,
innovation lag-1 autocorrelation below 0.1, the unobservable axis's covariance growing as P(0) + q t under a
magnetometer-only constant field, a mutation (P x 5) failing the band. Code (tests and a covariance channel), M.

### budgets and scope

**A4** The pointing budget RSS-sums biases (`design/groups/pnt.pc:7-13`; `tools/pointing_budget.py:55-70` flies one run
per scenario); gp_1 = sqrt(APE^2 - AKE^2) assumes independence; the tracker bias, time tag, ephemeris, aberration and
nutation terms are missing. Fails before: biases 0.004 and 0.003 deg with random 0.002 deg total 0.009 deg (biases linear,
random RSS), not 0.0051. Design (pnt nodes with error classes) then code, M.

**D2** The budget is "incomplete: gp_2, gp_3 not stated" on every row: no product states payload alignment, no case
states thermal distortion (`pointing.et` blank), `req.rpe` blank, CMG/VSCMG imbalance not stated; `target_img` has no
room (flown APE 0.01207 against 0.01). Fails before: with stated alignment 0.002 and thermal 0.0015 deg the
`fine_hold_img` budget closes linearly (room 0.0037 deg left); a stated RPE gives an RPE row. Code for the RPE row and
the imbalance refusal; **the values are the owner's**. S-M.

**S3** Every orbit-long scenario crosses eclipse; none judges the transition: the `eclipse_s` window exists (S11.10,
`metrics.rs:182-188`) but no scenario uses it. Fails before: a fine-hold scenario with `ape_los` on `eclipse_s:60`
holds exactly the samples within 60 s of each shadow change (entry and exit from S12.10a's geometry). Code and
scenarios, S.

**S1** No Monte Carlo claim shows its 99.73 %, and failing runs are not attributed: `mc_fine_img` 92 % (max APE 0.0708
deg), `mc_slew_img` 92 %, `mc_slew_cmg` 92 %, `mc_agile_rw_rcs` 98 % (`results/ENGINE_CAMPAIGNS.md`). Fails before: each
failing run re-flown with one dispersion at nominal at a time; the named driver is the one whose reset makes it pass; a
seeded control run is attributed to its forced cause. Code, M.

### margins and drivers

**T1** No gain, phase, modulus or delay margin anywhere (the "margin" in `adcs-sim/run.rs:245` is the deadline). Only
`ctl_floquet_certificate` (S7.15b) for the coils-only nadir loop. Fails before: a one-axis PD loop (J 0.05, Kp 0.2, Kd 0.5,
one tick of delay): the analytic gain crossover and phase margin of L(s) = (Kd s + Kp) e^(-s Td) / (J s^2) to 1e-3, and
the delay margin PM / wc; Kd = 0 must return "no margin". Design (ctl nodes: linearisation, open-loop response, margins,
mu over the dispersion corners, the filter lag G14) then code, M-L.

**T2** One-at-a-time tornado only (`tools/health.py:115-166`); no Morris, Sobol or worst-case search; failing runs'
directories deleted (`engine_campaigns.py:390`). Fails before: y = x1 + 10 x2 + 0 x3: Morris mu* ranks x2 > x1 > x3
(10, 1, 0); a seeded search returns the corner (hi, hi, any) with y = 11, the same from the same seed. Design (a method
node) and code (a sensitivity/search campaign type, drivers per failing closure), M-L.

**A9** Edge campaigns are not worst cases: random directions, "all upper bounds" assumed adverse, dispersions left out
(`engine_campaigns.py:43-80`). Fails before: y = 3 - x1 + x2: the adverse run is (lo, hi), y = 4, not the all-upper
y = 3. Code, M, after T2.

**Y6** The design loop's robustness node raises authority with no did-it-help check, ignores the budget and deletes the
previous pass's runs (`pipeline_verify.py:425-502`, `looprules.pc:487-525`). Fails before: a move after which the pass
rate falls (92 to 83 %) is undone and its lever closed; a move that breaks the mass budget is blocked; a 10 deg APE miss is
classed gross; the previous pass's failing runs still exist. Design (looprules) then code, M.

**TS10** Statistical regression: shared seeds (A16), no KS or Anderson-Darling against a persisted baseline, no
running-p99.73 convergence with a bootstrap interval, no nightly reduced Monte Carlo. Fails before: two campaigns' run k
draws distinct; KS p > 0.01 for a re-fly and < 0.01 with one dispersion scaled 1.5x; the running p99.73 of 1,109
lognormal draws inside its bootstrap interval. Code, S-M.

### scenarios

**TS9 (U2 part)** No tip-off envelope to 30 deg/s about the major, minor and intermediate axes, no LEOP day, no eclipse
transition scenarios (the fault matrix is S14's). Fails before: a 30 deg/s intermediate-axis tip-off reaches nadir within
the case's 17,040 s or degrades within a stated bound; a one-day LEOP scenario. Code and scenarios, M-L.

### orbit and referents

**OEM** No CCSDS OEM/OPM anywhere (`ORBIT_PROPAGATOR_AUDIT.md:38`). Fails before: a 1-hour arc written as OEM and parsed
by Orekit's `OemParser` and against CCSDS 502.0-B-3's annex example: epochs, frame, time system and states equal to the
printed digits. Code (`adcs-pop/src/oem.rs`, an `adcs-cli` subcommand) and a design statement of the frame, S-M.

**P13** The MATLAB validation tooling is not ported (`matlab_sils/pop/06_validation`: SP3, ITSG metrics, RTN, TLE).
Fails before: an SP3-c reader on the format's own example; a 100 m along-track offset projects to R 0, T 100 m, N 0
exactly. Code, M.

**TS12-BSK** Basilisk on three shared scenarios (torque-free body, gravity-gradient libration, B-dot with a dipole, a
wheel PD hold), histories within about 0.1 deg. `bsk` 2.12.2 is on PyPI (73 MB wheel downloaded); its SPICE and
magnetic data come through `pooch` from GitHub, so the scenarios must avoid them. Code, L.

**TS12-OREKIT** A 7-day orbit with matched forces, along-track within 100 m; forces one at a time to 1e-12 relative;
GCRF to ITRF under 1 mas. `orekit-jpype` 13.1.9.0 is on PyPI (jars inside; Java 21 present); `orekit-data` is not, and
`gitlab.orekit.org` is unreachable: the data would be composed from `astropy-iers-data` (leap seconds, EOP) and the
committed `EGM2008_n20.gfc`; the Sun and Moon ephemeris has no registry source (whether Orekit reads the repository's
DE440 slice is unverified). Code, L.

**VAL** The orbit validation campaign (`ORBIT_PROPAGATOR_AUDIT.md` §3): items 5-7 partly done in S12 (ERFA, DE440, the
integrator closed forms); items 1 (GRACE-FO/Swarm arcs) and 2 (TU Delft densities) and DTM2020's Fortran outputs need
hosts off the registries. Code, L.

**TS12-42** NASA 42 as a second attitude referent: GitHub only (`github.com/nasa/42` answers 403 through the proxy;
not on PyPI or crates.io). Blocked.

### credibility

**T3/A13** No credibility assessment (NASA-STD-7009B): engine-against-twin parity is verification by one author, not
validation. Fails before: a table of each model's factors (verification, validation, input pedigree, uncertainty,
robustness); a model with no independent referent reads level 0 or 1 for validation; removing the propagator's referent
drops the overall level to the minimum factor. Design (a vv node and rule) and code, M; last, since it reads every
other step's evidence.

## 3 · Owner decisions, each with the developer's default

| # | question | default | record |
|---|---|---|
| 1 | Which loops are "every mode" for margins (T1) | each mode's closed attitude loop (detumble, nadir hold, fine hold, slew); the magnetic loops by the Floquet certificate, kept; a delay margin for each sampled loop | DR-ctl-002 |
| 2 | Sensitivity sample sizes (T2) | Morris r = 20 trajectories; Sobol n = 1,024 only if Morris ranks more than 5 factors; the search seeded and budgeted at 200 runs | DR-vv-006 |
| 3 | The budget's combination rule (A4) | biases linear, random RSS, periodic at peak, summed (ECSS-E-HB-60-10A); the flown term from a campaign, not one run | DR-pnt-001 |
| 4 | The default interpretation and confidence (A6) | temporal p99.73 for pointing and knowledge (ECSS-E-ST-60-10C) at 95 % confidence; other requirements "each run"; a case may override | DR-kpi-002 |
| 5 | The adverse corner (A9) | by the seeded search, starting from a stated sign table | DR-vv-006 |
| 6 | Credibility levels (T3) | from the repository's evidence only; no validation level above 1 without an independent referent | DR-vv-007 |
| 7 | Dispersion pedigree (A15) | `dist` and `source` fields; an unsourced dispersion is reported, not refused | DR-vv-008 |
| 8 | May robustness break the mass budget (Y6) | no: the move is blocked and the family reported infeasible with the cause | DR-design-006 |
| 9 | The tracker gate (S6) | chi-square 99.9 % at 3 dof (16.27), reinitialise after 30 consecutive refusals | DR-nav-002 |
| 10 | The vector gate (G10) | the tangent plane's 2 dof, 13.8155 at 99.9 % | DR-nav-002 |
| 11 | Pointing allocations (D2): payload alignment, thermal distortion, RPE value and window, CMG/VSCMG imbalance | refused by name until the owner states them; the developer proposes none | DR-pnt-002 |
| 12 | The eclipse window (S3) | 60 s half width | DR-kpi-003 |
| 13 | The attitude referents (TS12) | Basilisk alone; 42 recorded as unobtainable unless GitHub access to `nasa/42` is granted | DR-vv-009 |
| 14 | Orekit's data (TS12-OREKIT) | composed from `astropy-iers-data` and the committed EGM2008 file; gravity, frames and drag first, the third body last | DR-vv-009 |
| 15 | Where the validation readers live (P13) | Python in `tools/` for the campaign; Rust only for the OEM export | DR-vv-010 |
| 16 | The validation campaign's scope this release (VAL) | items 3, 4, 7 and the reachable parts of 5 and 6; items 1, 2 and DTM2020's outputs stated as open with the hosts they need | DR-vv-010 |
| 17 | OEM | export first, frame written as ICRF; import and OPM later | DR-env-012 |
| 18 | The tip-off envelope and LEOP (TS9) | 2/10/20/30 deg/s on the three principal axes; LEOP of one day; the dated storm stays with S12's decision 8 | DR-vv-011 |

S13.1 (the developer's, unsigned): the 18 decisions are recorded in `design/decisions/` on these defaults, in 14 records
(DR-ctl-002, DR-vv-006 to -011, DR-pnt-001 and -002, DR-kpi-002 and -003, DR-design-006, DR-nav-002, DR-env-012), each with
`owner_question_stage = "S13"`; decision 11's record proposes no value. The two owner asks found by S12.19's design loop
(each case's electronics, harness and bracket mass; req.ppk, the ADCS peak power) are in DR-design-007, with no default.
No record changes the design: each says which S13 step lands its change.

## 4 · Blocked by the network

- **NASA 42:** GitHub only; 403 through the proxy; no registry package.
- **Orekit's data zip:** `gitlab.orekit.org` unreachable; no ephemeris for Orekit from a registry.
- **Real orbit arcs and densities (VAL 1, 2) and DTM2020's outputs:** GRACE-FO, Swarm, ITSG, TU Delft, JPL Horizons
  and NAIF are off the registries.
- **Basilisk's pooch downloads:** avoided by scenarios that need no SPICE or downloaded field.
- Reachable: `bsk`, `orekit-jpype`, `sgp4`, `astropy-iers-data`, `pyerfa`, scipy.

## 5 · The steps, in order

Steps in the same row group touch different files and may run side by side; each is a developer revision with its
test written first, its re-fly and `verify_work` (run in pieces: the twin's parity step alone takes 1 h 54 min).

| step | items | depends on |
|---|---|---|
| S13.1 | the 18 decisions as records (unsigned, on their defaults unless the owner says otherwise) | — |
| S13.2 | statistics core: A8, A12, A18, A6, A17 | S13.1 |
| S13.5 | estimator: TS2 first, then S6, G10 (beside S13.2) | S13.1 |
| S13.3 | verdict plumbing: A10, A11 | S13.2 |
| S13.4 | campaigns: A16, A15, A14 (re-flies the campaigns) | S13.2 |
| S13.7 | margins: T1 (beside S13.3/S13.4) | S13.1 |
| S13.6 | pointing budget: A4, D2's code | S13.2, S13.4 |
| S13.8 | scenarios: S3, TS9 | S13.4 |
| S13.11 | orbit exchange: OEM, P13 (beside S13.6/S13.8) | — |
| S13.9 | sensitivity and search: T2, then A9 | S13.4 |
| S13.10 | robustness and statistics tests: Y6, S1, TS10 | S13.9 |
| S13.12 | referents: Basilisk, Orekit, the reachable VAL items | S13.11 |
| S13.13 | credibility: T3/A13 | S13.6 to S13.12 |
| S13.14 | re-fly everything, the gates, the counts | all |
| S13.15 | the phase review and `docs/S13_REPORT.md` with the token ledger | S13.14 |
