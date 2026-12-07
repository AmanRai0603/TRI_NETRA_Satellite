# S13 check report: margins, statistics, budgets (U2)

> **Answer first.** S13's done-when ("every mode reports margins, and every claim either passes with confidence or
> names its drivers") holds in part:
> - **Every mode reports margins: holds for the four modes DR-ctl-002 names** (detumble, nadir hold, fine hold, slew):
>   248 loop axes with phase, gain, delay and modulus margins, and the coils' periodic loops certified by Floquet
>   (`results/MARGINS.md`). Sun acquisition, sun pointing and spin-up are outside DR-ctl-002 and report no margin;
>   a relay B-dot has no linear loop and says so. The repository states no limit for any margin, so none is judged.
> - **Every claim passes with confidence or names its drivers: holds for the campaigns, not yet for every claim.** A
>   requirement judged on a Monte Carlo campaign carries its confidence (S13.2 and S13.3: Clopper-Pearson on the runs,
>   the percentile's bootstrap interval), and its failing runs are attributed one dispersion at a time
>   (`results/ATTRIBUTION.md`) and screened by Morris with the adverse corner searched (`results/SENSITIVITY.md`).
>   A requirement judged on a single scenario run passes or fails without confidence, and 34 requirement lines are
>   still not stated in the cases (`results/TRACEABILITY.md`: 7 met, 8 not met, 5 owed, 34 not stated).
>
> The gates on the re-flown code: `tools/check_all.py` 25 of 27, failing only on trace (5 requirements nothing checks) and the design loop (ais_img_3u). The parity gate reads equal in every part (inputs 244, layout 161,
> blobs 124, runs 124, campaign runs 5,629 bit-exact, evaluation 2,712, soft OILS 2, twin 1); the golden table is 124
> of 124 bit-exact.
>
> **Kind:** report · **For:** the owner · **Status:** complete; S8 starts next (your order: S13, S8, S17 = 2.0.0).
> Nothing in S13 is signed. The work is on `claude/brave-dijkstra-rshrb7`, not merged into `main`.

## 1 · The done-when, item by item

| item | what it gives | where |
|---|---|---|
| T1 margins | phase, gain (up and down), delay and modulus margins of every closed attitude loop, per axis; Floquet for the coils | `results/MARGINS.md` (S13.7) |
| T2, A9 drivers and worst case | Morris screening of each edge campaign's dispersions, the seeded adverse-corner search; Sobol owed | `results/SENSITIVITY.md` (S13.9) |
| A4, D2 pointing budget | ECSS-E-ST-60-10C APE, AKE and the other indices per contributor, summed, against the flown value | `results/POINTING_BUDGET.md` (S13.6) |
| A6, A8, A12, A17, A18 statistics | windowed RPE/MPE/PDE (and their knowledge forms), percentiles with their interval, the three interpretations (temporal, ensemble, mixed) | design revision S13.2 |
| A10, A11 verdicts | a campaign's verdict with its confidence and run count, in the trace | `tools/trace.py` (S13.3) |
| A14, A15, A16 campaigns | campaigns as design cases, their seeds, their sizes | design revision S13.4 |
| S3, TS9 scenarios | 27 scenarios (eclipse windows, faults in their U2 part) | design revision S13.8 |
| S6, G10, TS2 estimator | the flight filter's NEES and NIS consistency, with its tests | design revision S13.5 |
| Y6, S1, TS10 robustness, statistics | the loop's robustness rule, failing runs attributed, KS and Anderson-Darling regression of the campaigns, convergence | `results/ATTRIBUTION.md`, `results/STAT_REGRESSION.md` (S13.10) |
| TS12, P13, VAL referents | Basilisk (4 cases) and Orekit (frames, forces, orbit) against the engine; the orbit validation campaign | `results/REFERENTS.md` (S13.12) |
| OEM | CCSDS 502.0-B-3 OEM writer and reader | `adcs oem` (S13.11) |
| T3, A13 credibility | NASA-STD-7009B's five factors for 12 models, read from the evidence | `results/CREDIBILITY.md` (S13.13) |

## 2 · The gates after the re-fly (S13.14)

Everything was flown once on the merged code: 124 scenarios, the four Monte Carlo campaigns (1,109 runs each, 0
failed), the golden table, soft OILS on QEMU (124 scenarios), the OILS gate (6, 0 failures, 0 overruns), evaluation,
health, trace, pointing budget, the statistical regression (17 of 17 the same), attribution, credibility, both
ledgers, the design loop on both cases, and the parity gate in full. Details in `docs/S13_PROGRESS.md`, row S13.14.

- **One defect found and fixed, test first.** S13.8's eclipse-window statistic and S13.2's ensemble rule met: runs
  whose samples share no instant stopped the whole campaign summary. The ensemble of that one statistic is now
  refused by name and judged blocked; the rest of the summary is written.
- **The first full parity pass differed in 3 evaluation rows**, because evaluation was written before the design loop
  re-flew ais_3u. Written again after the loop, they read equal. An ordering slip, not a code difference.
- **Soft OILS differs from SILS by more than 5 % in 44 of 124 rows** (S12: 20), mostly coils-only last-orbit APE.
  Recorded, not tuned; the oils ledger fails on them.
- **The design loop:** ais_3u converges in 5 iterations on mtq_fmr; ais_img_3u runs 21 iterations and stops on a
  sizing refusal (a spare fluid ring that does not fit). Neither case is feasible: the ADCS mass is far over budget
  and not closed. The design-loop check stays failed.

## 3 · What changed, by step

S13.1 the 18 owner decisions as records (proposed, unsigned); S13.2 the statistics core; S13.5 the estimator checks;
S13.3 verdict plumbing; S13.7 margins; S13.11 OEM; S13.4 campaigns as cases; S13.8 scenarios; S13.6 the pointing
budget; S13.12 the referents; S13.9 sensitivity and search; S13.10 robustness and statistics; S13.13 credibility;
S13.14 the re-fly. Each row of `docs/S13_PROGRESS.md` names its commits, tests and design revision.

## 4 · The developer's choices you may change

Each is carried as a decision record, proposed and unsigned:

- DR-ctl-002: the four modes that report margins; no margin limit stated.
- DR-vv-006: Morris's trajectories and levels, the adverse search's budget.
- DR-design-006: the robustness rule's 3 deg gross boundary, regression level 0.01, reduced size 100 runs, the
  24-run detumble baseline.
- DR-vv-007: the credibility scale (7009A's levels read for 7009B's factors), the model-to-evidence table, Basilisk's
  B-dot counted for the coils and not for the field, unsigned records counted against pedigree.
- DR-vv-008, DR-kpi-003, DR-vv-011, DR-pnt-001, DR-kpi-002, DR-nav-002: campaign sizes, scenario choices, the
  budget's contributors, the KPI windows, the filter's consistency bounds.
- Decision 11 was refused by name, with no value proposed.

## 5 · Findings, for the owning groups

- **The design loop stops on a sizing refusal without writing its ledger.** ais_img_3u's selection and loop files are
  still those of 4 Dec while iterations 9 to 21 are this run's. Owed (it needs the loop re-run).
- **No case is feasible**: ADCS mass 14.8 kg against 1.6 (ais_3u) and 12.1 against 1.85 (ais_img_3u), and the mass
  not closed until electronics, harness and bracket mass are stated (DR-design-007).
- **ais_img_3u's nadir pointing** fails APE and rate stability at 99.73 % with every lever the loop has.
- **Every model's credibility is at most 1**, limited by pedigree (no dispersion has a source, the cases' mass and
  magnetic values are unconfirmed, every part is synthetic, nothing is signed); six models read 0 for robustness (the
  parts' errors were never screened). Sobol is owed everywhere.
- **The failing runs of mc_fine_img sit about 29.5 days apart in epoch**: a lunar month. Whether the Moon in the star
  tracker's exclusion drives them is not traced.
- **The Earth-rate finding stays open**; nothing was changed without your answer.
- **The twin's campaign stores were not re-flown** (about 140 Octave-hours) and are stale; the twin's parity flies
  detumble_ais afresh and reads equal.

## 6 · What the record says that it should not

- `results/PARITY_2_0.md` is the tool's own page written from three passes (full; quick after evaluation was written
  again; twin), not from one run.
- The token ledger's S13 rows were recorded at the end of the phase; agents lost to container restarts recorded
  nothing, and 10 of 16 are unclassified.

## 7 · What S13 cost (the token ledger)

`python3 tools/tokens.py ledger --stage S13`:

| stage | kind | tier | agents | tokens | weighted |
|---|---|---|---:|---:|---:|
| S13 | code | deep | 1 | 123 k | 613 k |
| S13 | code | standard | 2 | 276 k | 828 k |
| S13 | decide | standard | 1 | 117 k | 352 k |
| S13 | migrate | deep | 1 | 346 k | 1.73 M |
| S13 | run | standard | 1 | 141 k | 424 k |
| S13 | unclassified | deep | 4 | 1.25 M | 6.27 M |
| S13 | unclassified | standard | 5 | 1.03 M | 3.09 M |
| S13 | watch | standard | 1 | 76 k | 227 k |

16 agents recorded, 13.5 M weighted tokens; 1.37 M weighted would have been saved on the policy's tiers. The main
session (`tools/tokens.py report`), 4 to 6 Dec, about 20.5 M weighted, part of 4 Dec being S12.19's. Its context ran
above 200 k in 221 of 1,003 replies: hand over to a new session sooner.

## 8 · What you are asked

1. Sign or change the S13 decision records (§4), above all DR-design-006's gross boundary and DR-vv-007's scale.
2. State electronics, harness and bracket mass and `req.ppk` (DR-design-007), so the mass budget can close.
3. Say whether the 5 % SILS-vs-OILS rule fits a coils-only last-orbit APE (44 rows). **Answered (S13.16):** confirmed as it is, stated by the owner in session, 7 Dec 2026 (docs/TEST_BENCH_PLAN.md section 5).
4. The Earth-rate fix: yes or no.
5. Decision 11, the margin limits, the dispersions' sources, the tip-off bound, iint = imax.
6. Whether to merge S0-S13 into `main` (not done without your word).
