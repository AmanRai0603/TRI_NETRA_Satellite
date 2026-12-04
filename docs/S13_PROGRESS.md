# S13 progress: where margins, statistics and budgets stand (hand-over record)

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

This is the working record of S13 (`docs/PLAN_2_0.md`, S13 margins, statistics, budgets (U2)). The steps are those of `docs/S13_INVENTORY.md` §5. Each session keeps this record current. `docs/S13_REPORT.md` is written from it at the phase's end. Everything here is the developer's and unsigned.

## Steps done (on `claude/brave-dijkstra-rshrb7`)

| step | items | commits | what it shows |
|---|---|---|---|
| S13 step 1 | the inventory | 31ae17ab, 8e279511 and before | 30 items, 18 owner decisions each with a default, 15 steps (`docs/S13_INVENTORY.md`). Traced by two read-only agents, written by the main session. |
| S13.1 | the 18 owner decisions, and two owner asks found by S12.19 | this commit (the hash is in the commit log) | 15 new decision records, each proposed and unsigned, `owner_question_stage = "S13"`: DR-ctl-002 (1, T1), DR-vv-006 (2 and 5, T2 and A9), DR-pnt-001 (3, A4), DR-kpi-002 (4, A6), DR-vv-007 (6, T3), DR-vv-008 (7, A15), DR-design-006 (8, Y6), DR-nav-002 (9 and 10, S6 and G10), DR-pnt-002 (11, D2: refused by name until the owner states the values; the developer proposes none), DR-kpi-003 (12, S3), DR-vv-009 (13 and 14, TS12 and TS12-OREKIT), DR-vv-010 (15 and 16, P13 and VAL), DR-env-012 (17, OEM), DR-vv-011 (18, TS9). DR-design-007 states the two owner asks with no default: each case's electronics, harness and bracket mass, and req.ppk (ADCS peak power). `docs/S13_INVENTORY.md` §3 gains a record column. `tests/test_decisions.py` asserts every decision 1-18 is carried once; the S13 records are not yet nodes of the regression copy (no revision was written in this step), so that test holds the S11 and S12 records to it and the S13 records to their file. No design, code, case, regression copy or result is changed. |

## Next

S13.2 (statistics core) and S13.5 (estimator) may start side by side; a revision that lands a record's choice also carries the record into the design as a node of kind decision, as S12.1 did.

## Open, found on the way

- **The owner states two things the design loop of S12.19 found (S13.1, DR-design-007), no default proposed.** (a) The electronics, harness and bracket mass of each case: every family's budget reports "mass_kg not closed: electronics, harness and brackets not stated" (`results/DESIGN_ais_3u.md`, `results/DESIGN_ais_img_3u.md`). (b) req.ppk, the ADCS peak power, still a proposal (1.5 W ais_3u, 4.0 W ais_img_3u); the detumble power_peak is 2.05 W in ais_3u's engine run.
- **Decision 11 (pointing allocations) has no value (S13.1, DR-pnt-002).** Payload alignment, thermal distortion, the RPE value and window, and the CMG/VSCMG imbalance are the owner's; S13.6 adds the RPE row and the imbalance refusal, and the budget stays "not stated" by name until then.
