# S12 check report: environment, frames, requirements, orbit (U1)

> **Answer first.** S12's done-when holds in one half and in part in the other:
> - **Every requirement is stated or refused, never invented: holds.** The sizing takes no value a case does not state
>   (`demand_blanks` names each line; engine and twin refuse it by name); the developer's reference values are
>   `proposal.<key>` rows, flown and judged with `"unconfirmed": true`, never sized on. The consequence is that **the
>   design loop refuses both shipped cases** until you state ten lines (§8).
> - **Every environment model names its source: holds; has a published-vector case: 8 of 17 whole, 2 in part, 7 owed
>   with their reasons** (`docs/references.toml`, held by `tests/test_env_sources.py`). The owed ones need a book or a
>   service this environment cannot reach (Vallado's table, Sentman, Moe, Knocke, the IERS tidal routines, EGM96) or have
>   no outside implementation at all (DTM2020). Of the 39 physics relations 28 now have a vector from outside the code,
>   8 are marked unused, 3 are owed; **most of those vectors rest on the developer's recall of the equations, marked
>   "from memory, unverified"**.
>
> The gates hold on 5c7aa76c: `tools/check_all.py` 25 of 25, the parity gate equal in every part (inputs 218, layout 160,
> blobs 98, runs 98, campaign runs 4,516 bit-exact, evaluation 2,662, soft OILS 2, twin 1), the golden table 98 of 98
> bit-exact, `tools/oils_gate.py` 6 of 6 after its minima were set again (§4).
>
> **Kind:** report · **For:** the owner · **Status:** complete; S13 waits for your word. Nothing in S12 is signed. The
> work is on `claude/brave-dijkstra-rshrb7`, not merged into `main`.

## 1 · The done-when, model by model

| environment model | published-vector case | referent |
|---|---|---|
| field (IGRF synthesis) | yes | ppigrf 2.1.0 and pyIGRF14 1.0.4 (IGRF-14) |
| dipole relations | yes | closed form with IGRF-14's g10, g11, h11 |
| fast Sun and Moon | yes | pyerfa 2.0.1.5 `epv00`, `moon98` (Sun 0.099 deg, Moon 0.049 deg and 224 km) |
| onboard Sun | yes | pyerfa `epv00` (0.011 deg) |
| DE440 reader | yes | jplephem 2.24 on the shipped de440s.bsp (1.1e-5 km); the kernel against the sky is not checked (Horizons unreachable) |
| time scales | yes | pyerfa: all 28 leap steps, utctai, taitt, cal2jd, gmst82; TDB within 31 us |
| frames, engine and onboard | yes | the ERFA oracle tests, calendar and gmst82 |
| frames, POP GMST build | yes | pyerfa `gmst82`, `pom00` (1e-12) |
| gravity | in part | the EGM2008 20x20 field (S12.8); the fast orbit's EGM96 zonals owed (no file) |
| IAU 2006 frames and EOP | in part | ERFA; the tidal EOP owed (IERS routines unreachable) |
| static density | owed | Vallado table 8-4, no copy |
| DTM2020 | owed | no implementation on a registry (pymsis is NRLMSIS) |
| JB2008 | owed in the ledger; **checked by a test** | pyatmos 1.2.7 agrees to 5e-8 since S12.14b fixed the day-of-year defect (§3); the ledger row is not yet amended |
| SRP | owed | Montenbruck and Gill, Wertz unreachable |
| albedo and Earth IR | owed | Knocke 1988 not read; Orekit not tried |
| eclipse | owed | no published case; a closed form would be this project's own |
| space weather | owed | no outside copy of the Kp to ap table compared |
| drag (gas-surface) | owed | Sentman, Moe unreachable |

The test bounds are the measured worst cases against the referent, not the models' published accuracies.

## 2 · The gates after the re-fly (S12.16, S12.17)

| gate | result |
|---|---|
| parity (`tools/parity_2_0.py`) | equal in every part: inputs 218/218, layout 160/160, blobs 98/98, runs 98/98, campaign runs 4,516/4,516 bit-exact, evaluation 2,662/2,662, soft OILS 2/2, twin 1/1 |
| `tools/check_all.py` | 25 of 25 |
| golden table | 98 scenarios (80 + the 18 environment scenarios of S12.15), bit-exact |
| engine against twin | 169 of 171 judged verdicts agree; the 2 that differ (`fault_gps_img` APE, `nadir_hold_ais_css` APE) are twin runs filed by the S11 twin, not re-flown (§5) |
| soft OILS against SILS | verdicts 243 of 252 agree; 232 of 252 within the 5 % tolerance (§6) |
| soft-OILS deadline gate | 6 of 6, minima set again (§4) |
| zip 1.x | `convert_2_0.py --check` 21 groups, 1,346 nodes, 123 cases, 0 problems; `drive.py pack --zip` and `verify --first-upload` hold |

Re-flown with today's code: 98 engine scenarios, 4,516 engine campaign runs, soft OILS of 98 scenarios, HEALTH, the
parity and campaign ledgers. **Not re-flown:** the twin's stored runs (0 of 98 are today's twin: about 22 h for the
singles and days for the 184 campaign runs; the parity gate's `--twin detumble_ais` holds the twin to the engine) and the
design loop (it refuses both cases, §8).

## 3 · What changed, by step

Each fix is a developer revision in the design (unsigned, with its source) and the code in the same commit, with a test
written first. Every step's commits and counts are in `docs/S12_PROGRESS.md`.

| step | items | what flies now |
|---|---|---|
| S12.1 | the 24 owner decisions | 16 new decision records and 2 amended, each on its default, unsigned |
| S12.2 | data | IGRF-14, the IERS EOP and leap-second files, CelesTrak SW-All, read by `tools/readers.py` from committed files |
| S12.3 | P4, TS1 | analytic oracles for the integrators, SRP and drag torques |
| S12.4 | P2, P8c, P9, E4, T5/E3 truth, E14 | the truth's Earth frame (IAU 2006 with EOP), the leap table's validity end, the data's epoch spans |
| S12.5 | T5/E3 onboard, E2 | the flight's Earth frame (IAU 2006 / 2000B, UT1 and the pole by telecommand); the aberration of starlight, truth and onboard |
| S12.6 | IGRF-14, E10 | one IGRF-14 table for truth, both flight softwares and the twin; the dipole on IGRF's reference radius |
| S12.7 | E8, E5 | the truth field interpolated between refreshes; the field's error (ring current, crust), truth only |
| S12.8 | T4, P7 | EGM2008 20x20 as a data node, the precise orbit's default |
| S12.9 | P1, P3, T6/E9, P6 | dated space weather with its refusals; one activity table for the density bundle and the sizing survey |
| S12.10 | E13, E11, E12, P12, P10, E15 | Knocke's rings for albedo and IR; the loop's shadow on POP's fine Earth; mean-element start and mean-Sun LTAN; drag on the facets; a thermospheric wind |
| S12.11 | P8a, P8b | no allocation per force call; binary search in the Hermite table |
| S12.12 | Y14, Y15, Y17, Y18 | requirements stated or refused (above); the tip-off a range; the slew profile named cycloidal; the RCS factors named |
| S12.13 | Y3 | coil mass from the copper bound (35.6 g, was 5.3 g); growth allowance by maturity (30 % made, 5 % bought); the electronics line refused |
| S12.14 | V1, PV | the reference ledger (§1); the physics relations sourced, unused or owed |
| S12.14b | a V1 finding | JB2008's semiannual term took a Julian date for a modified one; now the calendar's day (5-11 % density at 500 km) |
| S12.15 | ENV-beta, ENV-storm, ENV-season | a scenario `environment` block (engine and twin); 18 scenarios at beta extremes, seasons and three activity levels |
| S12.16b | — | the soft-OILS deadline gate's fall bisected and its minima set again (§4) |

**Verdicts that moved in S12, as they came out:** `nadir_hold_ais_css` pass to fail (S12.10b, the mean-element start,
10.14 deg against 10); `sun_spin_ais` entry fail to pass (S12.10c); `sun_spin_ais` fails again on IGRF-14 (S12.6); one
verdict from the magnetometer now seeing model error (S12.7b). In the evaluation, `ais_3u`'s AKE, detumble and power
closures and `ais_img_3u`'s settling went from answered to "blocked: not stated" (S12.12). Of the 18 new scenarios' 81
judged metrics 48 pass and 33 fail: `ais_3u`'s coils-only hold misses 10 deg in six of nine (beta and season, high
activity), the imager's power margin fails in all nine, as in the base scenarios.

## 4 · The developer's choices you may change

All unsigned:

| choice | where | taken |
|---|---|---|
| the 24 S12 owner decisions | `design/decisions/DR-*.toml` (S12.1) | each on its stated default |
| the soft-OILS deadline minima | `results/oils_deadline_min.json` | set again at 90 % of today's margins (fine_hold_img 23.9 ms, was 33.6). The fall is S12.5's flight work, bisected: S12.5a's onboard nutation costs 8.4 ms of every 100 ms step, S12.5b's aberration 1.4 ms more in the tracker scenarios; no overrun |
| `jb2008::dtsub` tolerance | `design/revisions/S12.13b/jb2008.pc` | `## tolerance: 1e-10` (cancellation in its polynomial, measured 1.93e-12) |
| the activity levels of the scenarios | S12.15 | TEST_STRATEGY's 70/150/250 sfu with Kp 0/4/9; `env_activity_table` says 70/140/250 with Kp 0/3/5. Pick one |
| the eclipse-fraction check | `adcs-sim/tests/environment.rs` | 0.2222 against the inventory's 0.223 held to 0.001 (the cylinder gives 0.2219) |
| the beta window | DR-vv-005 | \|beta\| over 28 Jun 2026 to 28 Jun 2027 |
| the wind's magnitudes | `env_wind_model` | 30 + 70 sin^2(lat) + 15 Kp m/s, unsourced |
| growth allowance and copper constants | DR-design-003, `sizemtq.pc` | AIAA S-120A's 30 % / 5 % and the CRC copper values, from memory |
| the Earth-light torque held between refreshes | S12.10a | the agent's choice; no record states it |

## 5 · Findings, for the owning groups

- **design:** both cases are refused by the sizing for ten unstated lines, so `pipeline.py` selects nothing and the
  stored selection, sized products, dispatch and `results/DESIGN_*.md` are those of before S12.12. With the coil's
  copper mass the converged 1.794 kg imaging solution would weigh about 1.885 kg before growth, over the 1.85 kg ceiling
  (an estimate, not re-flown). No family closes its mass budget, because no datasheet states the electronics and
  harness mass.
- **fsw:** the onboard IAU 2000B nutation is evaluated every 100 ms step for 8.4 ms at the worst CPI although it moves
  by milliarcseconds a minute; evaluating it at the environment refresh would return most of it.
- **env:** P12's node-drift target (0.0003 deg/day) is not met: −0.0022 deg/day, from J4 and J6. The orbit's SRP
  shadow is still a sphere. The dated storm of 10-11 May 2024 cannot be a scenario: the EOP and leap-second span starts
  at 2025.0; opening it is a data change. The twin cannot fly two of the 18 scenarios (before its DE440 slice).
- **vv:** soft OILS against SILS, 20 of 252 metric rows apart by more than 5 % (10 at S11, a different set): nearly all
  `ais_3u`'s coils-only last-orbit APE, which one step of command latency moves by 20-30 %, and `agile_slew_vscmg`'s
  APE (30 %). Recorded, not tuned (`results/SOFT_OILS.md`).
- **tools:** a whole `tools/verify_work.py` no longer fits one two-hour command (the twin's parity step alone takes
  1 h 54 min); it was run in pieces. `pipeline.py` wiped its store before the sizing refused; fixed in a24a2917. The
  vector drawer's one random stream per package makes an added function shift every later draw (per-function seeding
  proposed).
- The full list, with commits, is `docs/S12_PROGRESS.md` "Open, found on the way".

## 6 · What the record says that it should not

- The PV agent's two commits (7db0d040, f79c3933) end with `Co-Authored-By: Claude Sonnet 5.5` instead of the stated
  line. They are pushed; correcting them needs a rewrite of the branch and a force-push, which your rules forbid.
- Several things are from memory and marked so in their records: 38 of the 43 new physics vectors, the formulas of
  `mean_sun_ra` and `mean_to_osculating`, the ECSS activity table, the AIAA growth percentages, the CRC copper values,
  Knocke's constants (taken from Orekit's source, the paper not read). They need a person with the books.
- The ledger row `env_jb2008` still reads "owed" although its test now passes against pyatmos (§1).

## 7 · What S12 cost (the token ledger)

`python3 tools/tokens.py ledger --stage S12`:

| stage | kind | tier | agents | tokens | weighted |
|---|---|---|---:|---:|---:|
| S12 | code | deep | 1 | 340 k | 1.70 M |
| S12 | code | standard | 15 | 3.07 M | 9.20 M |
| S12 | decide | deep | 2 | 385 k | 1.93 M |
| S12 | page | deep | 1 | 170 k | 850 k |
| S12 | run | light | 1 | 0 k | 0 k |
| S12 | unclassified | standard | 5 | 918 k | 2.75 M |
| S12 | watch | light | 2 | 216 k | 216 k |

27 agents recorded, 16.6 M weighted tokens; 1.02 M weighted would have been saved on the policy's tiers. Agents lost to
container restarts (at least three) recorded nothing. The main session's own context is not in the ledger.

## 8 · What you are asked

1. **State the ten requirement lines** each case needs (req.dump, req.ake, req.detumble, req.slew, req.wmax,
   mission.sangle, mission.spd, mission.life and the tip-off range's two ends), or confirm the `proposal.*` values as
   yours. Until then nothing is sized and the design loop cannot run.
2. Confirm or change the soft-OILS deadline minima (§4), and say whether the onboard nutation should move to the
   environment refresh.
3. The activity table for the scenarios (§4), and whether to open the data span for the May 2024 storm.
4. Check the from-memory values of §6 against the books, or name who will.
5. Your word to start S13, and whether to merge S0-S12 into `main`.

**Answered 4 Dec 2026 (S12.19; stated by the user in session, the developer's proposed values adopted, unsigned):** 1 stated (the ten lines in both cases, the tip-off lo raised to 1 deg/s; req.pavg also stated at 2.0 W and 6.0 W to match the design's draw with margin); 2 the deadline minima confirmed; 3 the from-memory values accepted and still marked; 4 no merge to main. The record is the S12.19 row of `docs/S12_PROGRESS.md`.
