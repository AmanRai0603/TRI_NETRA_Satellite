TRI-NETRA 2.0.0: one application for the ADCS design, from the node to the released design, with the engine in it. The design it carries is the developer's conversion of 1.0.0 and the developer's corrections, **not yet signed by its owners**; the ownership stage follows this release (docs/PLAN_2_0.md S18, S19).

**Start here:** download the kit for your system, or the one Python package for any system, then read `START_HERE.md` (inside every kit). The first time, Windows and macOS ask once before opening an unsigned program; `FIRST_RUN.md` shows what to press. Check a download against `SHA256SUMS.txt`.

| download | for |
|---|---|
| `trinetra-adcs-2.0.0-windows-x86_64.zip` | Windows: the app **TRI-NETRA ADCS** and `adcs.exe` |
| `TRI-NETRA-ADCS-2.0.0-macos-arm64.zip` | macOS (Apple silicon): the app |
| `trinetra-adcs-2.0.0-macos-arm64.zip` | macOS: the command line and the data |
| `trinetra-adcs-2.0.0-linux-x86_64.zip` | Linux: `trinetra-app` and `adcs` |
| `trinetra_adcs-2.0.0-py3-none-any.whl` | any of them, with Python 3.8+: `pip install` it, then `trinetra-adcs-app` |
| `TRINETRA_ADCS_SILS_matlab_asils-1.0.0.zip` | the MATLAB / GNU Octave SILS twin (the twin keeps its own version, `asils-1.0.0`) |
| `TRINETRA_ADCS_flight_engine_2.0.0.zip` | the flight software (C and Rust) and the engine's source |
| `TRINETRA_ADCS_VV_report.pdf` | the verification and validation report |

## What 2.0.0 changes

**For everyone.**
- **One application, `apps/TRI-NETRA.html`.** The installed app serves it, and it opens from disk as a page: the same
  screens either way, in five workspaces. The 1.0 pages (Files, Node, Group), the test apps and the desktop app's old
  tabs are gone (docs/S8_REPORT.md §4).
- **The design is in the database.** Today's design (`design.tndb`) is built from every group's sealed release; the
  application opens a drive or a database and builds today's design. The repository holds no design of its own: what
  the code reads that is design is generated from the regression copy (`tests/regression/design.tndb`).
- **The engine in the page (WebAssembly).** A page flies a case with the Rust flight software. It is not bit for bit
  with the native engine (another libm): DR-vv-003's rule holds it, every verdict equal and every metric within 5 %. The
  C flight software, campaigns, soft OILS and the flight build need the installed application, and the page says so by
  name (DR-app-002). The page file in a kit (`pages/apps/TRI-NETRA.html`) carries no engine: opened from disk it cannot
  fly a case (the installed app flies it); the page with the engine in WebAssembly is the Drive pack's.
- **The Drive pack (zip 2).** The application with its engine beside the design converted into a 2.0 drive: every
  group's baseline release 0.1, the cases, today's design built from them, START HERE.
- **Explore and compare:** the tree, every value with its state, maturity, range and source; methods, wires, closures,
  loops, cases and owners; released designs compared.
- **The health map:** each failing closure traced to its cause, range verdicts and the tornado, in the page.
- **Runs, campaigns and variations in the application:** a case flown with its results, figures and report; Monte
  Carlo and edge campaigns (`adcs campaign`), sweeps and soft OILS; a variation (`.tncase`) flown beside its base with its
  impact on closures, KPIs and budgets; every ADCS budget of a case in one view (System); the flight build: build,
  seal, sign.

**Node engineer.** Your node is given to you (W2); you write it and sign it, and a second writer is stopped (W3); you
see today's design and its red marks (W6), raise an issue on a group (W11), and ask the developer for what is needed (W14).

**Checker.** Who you are is your key, opened with its passphrase; your signature on a node or a stage covers it as it
is; a seal is seen by a second person (W5); each level reviews a release (W9).

**Subsystem engineer (the 1.0 lead).** The group is set up for you (W1); you issue nodes (W2), change contracts with
their readers named first (W4), seal a signed release that rebuilds today's design (W5), answer objections (W7), move
the group's base (W12), break a node down (W13), and a refused release is marked and replaced (W16).

**System engineer.** The design released with its flight images (W8), its review (W9), the health map, the budgets,
variations and campaigns.

**Programme manager.** Programme decisions (W10), and taking one back.

**Developer.** Requests arrive as W14; an application release is W15, and gives the released design's answers
unchanged (the regression copy). `python3 tools/check_all.py --strict` proves a release; a failure the owner keeps open
is named in `docs/OPEN_FINDINGS.toml` and nowhere else.

## The design in this release

The design is **the developer's conversion of 1.0.0 and the developer's corrections** (S11 to S13, each a revision in
`design/revisions_2_0.toml` with its reason), **not yet signed by its owners**. Every group's release is the baseline
0.1, converted and unsigned; the decision records are proposed and unsigned unless the owner stated them. The
ownership stage, after this release, passes it to the people who own it, group by group (S18, S19).

## Corrections to 1.0.0's statements

1.0.0's notes were corrected on 5 Oct 2026 (`docs/RELEASE_NOTES_1_0_0_CORRECTION.md`). In 2.0.0:
- **Verdicts carry their confidence.** One verdict function, the design's (Clopper-Pearson at the stated 95 %), answers
  every closure; a run with no value counts as a failure, an infeasible selection never passes. 1.0.0's APE and AKE
  "pass" is read as **not demonstrated** (S11).
- **Power is whole-ADCS:** the sensors' power by flight mode is counted. Made honest, the verdicts are worse (S11).
- **The CMG cluster is one unit** on its own figures, not four times one (S11.8).
- **The twin flies the flight frame:** engine and twin give the same position, density, Sun and nadir direction; the
  parity tool measures directions, not only magnitudes (S11, S11.11).
- **A failed ring or CMG spins down** and hands over its momentum (S11.7); **the wheel loop flies at its bandwidth**
  (S11.6); **an inertia draw that is no body is drawn again** (S11.9).
- **A campaign's pass rate never reads 100 % when a run failed:** the campaign ledger (`results/ENGINE_CAMPAIGNS.md`)
  rounded to whole percent, so 1106 of 1109 read "100 %"; it is floored at one decimal now (99.7 %).
- **No design is feasible:** the design loop finds none for either case. With the owner's 20 % electronics allowance
  and the mass limit hard in the loop, the closest families are 10.7 kg (`ais_3u`, against 1.6 kg) and 15.1 kg
  (`ais_img_3u`, against 1.85 kg) (S13.16).

## Not in 2.0.0

- **The flight images are not yet assured.** No TM/TC, reproducible build, coverage or MISRA evidence until 2.2 (S15);
  no 2.0.0 flight image is to be treated as qualified, and "seal" carries its full guarantee from 2.2.
- **Soft OILS runs on QEMU only;** Renode comes with S15, in 2.2.

## What is still open, by owner

**The owner (Agastya).**
- **F1 to F5**, kept open at this release by your word (13 Dec 2026), each with its check, values and diagnosis
  (generated below, from `docs/OPEN_FINDINGS.toml`). F5, found when the slew campaigns were re-flown for
  `body_rate_max`: `ais_img_3u` `req.wmax` (2°/s) is not met over the dispersed slews (`mc_slew_cmg` 1106 of 1109 runs,
  largest 3.694°/s; `mc_slew_img` 1107 of 1109, largest 2.246°/s), while every single reference slew passes.
- **`req.ppk`:** not answered; it stays the developer's proposal, 1.5 W (`ais_3u`) and 4.0 W (`ais_img_3u`) (DR-design-007).
- **The page run's tolerance:** every verdict equal and every metric within 5 % (DR-vv-003, unsigned). mission_img's
  `ape_los_last_half_orbit_p9973` reads 2.48e-3 relative between the page and the native engine.
- **The application's decisions D1 to D8** (DR-app-001..008, proposed, unsigned; built on your "go on defaults", 7 Dec 2026).
- **The S13 decision records** (DR-ctl-002, DR-vv-006, DR-vv-007 and the rest, proposed, unsigned), decision 11, the
  margin limits, the dispersions' sources, the tip-off bound, the intermediate axis (iint = imax).
- **The mass limits:** no family meets them (above).
- **Soft OILS against SILS:** 42 of 124 rows differ by more than 5 %, the rule you confirmed (7 Dec 2026); they stay
  failures, the cause not traced.

**The groups, once their owners are named (S18).** Every node, release and decision record of the converted design.

**The developer.** The twin's stored runs and campaigns are stale (not re-flown since S13.14; after S13.17 its store has
no `body_rate_max`, so the twin does not yet answer `req.wmax`); the manual still speaks 1.0 in places; the
relations crate's WebAssembly face has no consumer (docs/S8_REPORT.md §5, docs/S13_PROGRESS.md).

## CI: a stopgap

Every Ubuntu runner of the workflows is pinned to `ubuntu-24.04`, because `ubuntu-latest` (26.04) has no Chromium for
Playwright 1.56.1, and its QEMU 10.2 dropped the plugin call that `insn_count.so` (the soft-OILS instruction counter)
uses. To undo: port `insn_count.so` to QEMU 10, upgrade Playwright, then unpin.

<!-- tn:generated:start (tools/release_notes.py) -->

## Open at this release, by the owner's word

5 findings a check still finds, kept open by name (`docs/OPEN_FINDINGS.toml`). The owner's word: "Currently keep all open and go for release it's open area for improvement so that we can focus on that directly". Each verdict is printed as computed, with the entry beside it; nothing was tuned, and no requirement, value, limit or tolerance changed. A failure no entry names still fails its check, and an entry whose failure is gone fails its check until the register is updated.

- **F1** ais_3u mean power in the Rust soft-OILS flight. `design-loop` prints **FAIL** `soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS` (open: F1, the owner's word 13 Dec 2026). ais_3u req.pavg (orbit-average power), judged by power_mean in the design loop's soft-OILS flights (store/pipeline/ais_3u/soft_oils.json): stated 2.0 W; measured Rust soft OILS 2.01 W (fails); SILS 1.74 W (passes); C soft OILS 1.99 W (passes). Not a code defect. The soft-OILS latency pattern shortens the detumble's coils-off window (about 191 ms against 200 ms), so the detumble ends earlier (45.2 min against 50.9 min); the ring momentum then crosses the 2 % field-on threshold and a ring field (1.217 W) stays on for about an hour. It moved from 1.84 W when S13.16's hard mass limit removed the spare ring. The verdict is as computed; the 5 % rule and req.pavg are unchanged. To improve: hysteresis on the ring field's 2 % field-on threshold; ring momentum management in sun_acq_rotor; the spare ring back, if the mass allows. Owner: Agastya (the owner); the design and fdir groups once owners are named (S18). In the gaps: D15, D4.
- **F2** ais_3u slew: nothing checks it. `trace --check` prints **REFUSED** `stated requirement nothing checks: ais_3u req.slew` (open: F2, the owner's word 13 Dec 2026). ais_3u req.slew (10 slews a day of mission.sangle 30 deg): stated 30 deg in 60 s; measured not flown: the coils-only product TRN-P-3U-AIS has no slew mode (the flight software refuses slew_fine on it, -13 'a mode ... needs hardware the configuration does not fit'; nadir_mtq flies nadir guidance only). Refused by trace, by name: no scenario on ais_3u slews, because the product the case flies carries coils only. The design loop's selected family (mtq_fmr) could slew but is infeasible on mass (10.7 kg against 1.6 kg) and has no stored product to fly (S13.17). To improve: state whether ais_3u slews at all (and blank req.slew if it does not); a product with stored momentum within the mass limit, then a slew scenario on it. Owner: Agastya (the owner): whether the AIS mission slews, and with which product. In the gaps: D13.
- **F3** ais_3u momentum dump: nothing checks it. `trace --check` prints **REFUSED** `stated requirement nothing checks: ais_3u req.dump` (open: F3, the owner's word 13 Dec 2026). ais_3u req.dump (momentum dump interval): stated 6 h; measured not flown: TRN-P-3U-AIS stores no momentum, so it has none to dump. Refused by trace, by name: the coils-only design stores no momentum. The selected family mtq_fmr stores it (fluid rings) but is infeasible on mass and has no stored product to fly (S13.17). To improve: state whether req.dump applies to ais_3u; fly the hold-time metric (momentum_hold_time) on a product that stores momentum, once one fits the mass. Owner: Agastya (the owner): whether req.dump applies to a coils-only design. In the gaps: D13, D7.
- **F4** ais_3u body rate in the Sun-spin safe mode. `trace` reads `ais_3u req.wmax: not met (1 of 2)` (results/TRACEABILITY.md) (open: F4, the owner's word 13 Dec 2026). ais_3u req.wmax (largest body rate), judged by body_rate_max on nadir_hold_ais, mission_ais and sun_spin_ais, and over the Monte Carlo campaign mc_nadir_ais (which flies nadir_hold_ais, so trace counts that scenario by the campaign: 1 of 2): stated 2 deg/s; measured sun_spin_ais 6.18 deg/s (fails); nadir_hold_ais 0.212 deg/s, mission_ais 0.255 deg/s, mc_nadir_ais 1109 of 1109 runs, largest 1.12 deg/s (pass). The Sun-spin safe mode spins the body at fsw_param_ss_spin_dps = 6 deg/s by design, three times the stated limit. Open question: whether req.wmax bounds the safe-mode spin at all. A verdict, not a failure of the trace check: noted here so it is released by name and held against going stale. To improve: state whether req.wmax applies in safe mode; if it does: a safe-mode spin rate within it, checked for power-positive Sun pointing. Owner: Agastya (the owner): whether req.wmax bounds the safe-mode spin. In the gaps: D13.
- **F5** ais_img_3u body rate in the dispersed slews. `trace` reads `ais_img_3u req.wmax: not met (mc_slew_cmg / body_rate_max: 1106 of 1109 runs, fail; mc_slew_img / body_rate_max: 1107 of 1109 runs, fail)` (results/TRACEABILITY.md) (open: F5, the owner's word 13 Dec 2026). ais_img_3u req.wmax (largest body rate), judged by body_rate_max on the reference slews, mission_img and sun_acq_rotor_img, and over the Monte Carlo campaigns mc_slew_cmg and mc_slew_img (each run, level 0): stated 2 deg/s; measured mc_slew_cmg 1106 of 1109 runs pass (3 fail, largest 3.694 deg/s); mc_slew_img 1107 of 1109 (2 fail, largest 2.246 deg/s); the single reference slews all pass (largest 1.17 deg/s). Found when the four campaigns over S13.17's scenarios were re-flown for body_rate_max (13 Dec 2026). Each campaign's summary reads pass = False; trace reads the requirement not met over the campaigns' runs. Which dispersions drive the five runs is not traced. A verdict, not a failure of the trace check: noted here so it is released by name and held against going stale. To improve: attribute the five failing runs to their dispersions (tools/attribution.py, as S13.10 does for the other metrics); a slew profile or rate limit in guidance that holds req.wmax under the dispersions. Owner: Agastya (the owner); the gdn and ctl groups once owners are named (S18). In the gaps: S1.

## Known gaps

31 gaps in the register (`docs/ADCS_GAPS.md`), each with its evidence and what closes it; none gates this release.

- **D. Design (the design loop and the sizing):** D1 Unconfirmed case values; D2 Pointing error budget incomplete; D3 Sensor trade and star-tracker outages; D4 Imaging power margin; D5 Spare ring mass; D6 FDIR beyond the rings; D7 Lifetime and momentum dumping; D8 Thermal and data budgets; D9 Beyond 3U; D10 Sizing constants and ranking; D11 Spec package; D12 RCS detumble floor; D13 Coils-only modes on AIS; D14 Physics relations awaiting their bundles; D15 AIS design loop: robustness against the mass budget
- **S. SILS fidelity and statistics:** S1 Monte Carlo claims; S2 Device fidelity left; S3 Eclipse transitions; S4 Engine vs twin; S5 Twin-only chains; S6 Filter consistency
- **V. Validation and evidence:** V1 Propagator outside validation; V2 Algorithms against references; V3 Catalogue; V4 Algorithms confirmed; V5 IGRF-14
- **H. Hardware (OILS with a real OBC, HILS):** H1 Reference board; H2 Soft-OILS calibration; H3 Firmware leftovers; H4 HILS; H5 Safe-mode policy

<!-- tn:generated:end -->
