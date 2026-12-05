# Pointing error budget (gp_0 to gp_5)

> **Kind:** generated (`python3 tools/pointing_budget.py`): each scenario flown once on today's engine; the flown APE and AKE are the scenario's Monte Carlo campaign's where one flew it (its stored summary).

The flown APE holds knowledge and control together (and what the loop flies of the contributors listed below), so the total adds to it only what the loop does not fly: payload alignment (gp_2, the product's `payload_alignment_rad`), thermal distortion (gp_3, the case's `pointing.et`) and rotor jitter (gp_4). The terms add by their class (S13.6, DR-pnt-001, ECSS-E-HB-60-10A, the developer's proposal, unsigned): biases linearly, random terms in quadrature, periodic terms at their peak, the three summed; the flown APE is random, gp_2 a bias, gp_3 and gp_4 periodic, so each adds to the flown APE linearly. gp_0 and gp_1 are reported and not added (gp_1 is inferred in quadrature, which assumes the two independent). A term nobody states keeps the budget incomplete and is named with what would state it (DR-pnt-002: the developer proposes no allocation). The room column is what req.ape leaves for alignment and thermal together, req − APE − gp_4: the allocation those two terms must fit. Degrees, p99.73.

| scenario | product | flown from | gp_0 knowledge | gp_1 control (inferred) | flown APE (random) | gp_2 alignment (bias) | gp_3 thermal (periodic) | gp_4 jitter (periodic) | gp_5 total | req.ape | room for gp_2 + gp_3 | verdict |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| fine_hold_img | TRN-P-3U-IMG | campaign mc_fine_img (1109 runs, temporal) | 0.07070 | 0.00000 | 0.07063 | not stated | not stated | 0.00009 | not stated | 0.01000 | 0.00000 | incomplete: gp_2, gp_3 not stated (the product TRN-P-3U-IMG states no payload_alignment_rad; the case ais_img_3u states no pointing.et) |
| fine_hold_rw_rcs | TRN-P-3U-RW-RCS | one run | 0.00249 | 0.00456 | 0.00520 | not stated | not stated | 0.00009 | not stated | 0.01000 | 0.00472 | incomplete: gp_2, gp_3 not stated (the product TRN-P-3U-RW-RCS states no payload_alignment_rad; the case ais_img_3u states no pointing.et) |
| fine_hold_cmg | TRN-P-3U-CMG | one run | 0.00249 | 0.00312 | 0.00399 | not stated | not stated | not stated | not stated | 0.01000 | not stated | incomplete: gp_2, gp_3, gp_4 not stated (the product TRN-P-3U-CMG states no payload_alignment_rad; the case ais_img_3u states no pointing.et; the rotor part TRN-CMG-1 (4 rotors) states no static_imbalance_kgm and dynamic_imbalance_kgm2) |
| fine_hold_fmr | TRN-P-3U-FMR | one run | 0.00249 | 0.00418 | 0.00487 | not stated | not stated | 0.00000 | not stated | 0.01000 | 0.00513 | incomplete: gp_2, gp_3 not stated (the product TRN-P-3U-FMR states no payload_alignment_rad; the case ais_img_3u states no pointing.et) |
| fine_hold_fmr_rcs | TRN-P-3U-FMR-RCS | one run | 0.00249 | 0.00418 | 0.00487 | not stated | not stated | 0.00000 | not stated | 0.01000 | 0.00513 | incomplete: gp_2, gp_3 not stated (the product TRN-P-3U-FMR-RCS states no payload_alignment_rad; the case ais_img_3u states no pointing.et) |
| fine_hold_vscmg | TRN-P-3U-VSCMG | one run | 0.00250 | 0.00580 | 0.00631 | not stated | not stated | not stated | not stated | 0.01000 | not stated | incomplete: gp_2, gp_3, gp_4 not stated (the product TRN-P-3U-VSCMG states no payload_alignment_rad; the case ais_img_3u states no pointing.et; the rotor part TRN-VSCMG-1 (4 rotors) states no static_imbalance_kgm and dynamic_imbalance_kgm2) |
| target_img | TRN-P-3U-IMG | one run | 0.01699 | 0.00262 | 0.01720 | not stated | not stated | 0.00009 | not stated | 0.01000 | 0.00000 | incomplete: gp_2, gp_3 not stated (the product TRN-P-3U-IMG states no payload_alignment_rad; the case ais_img_3u states no pointing.et) |

## The RPE row

A stated relative pointing requirement (req.rpe) and its window (the case's `meta.window.req.rpe`, seconds) give the flown RPE over that window against it (ECSS-E-ST-60-10C, the window ending at each sample, S13.2); the window is the owner's, not the scenarios' diagnostic 10 s (DR-pnt-002).

| scenario | req.rpe | window [s] | flown RPE | verdict |
|---|---:|---:|---:|---|
| fine_hold_img | not stated | not stated | not stated | not stated: req.rpe (the case ais_img_3u states no req.rpe); the RPE window (the case ais_img_3u states no meta.window.req.rpe) |
| fine_hold_rw_rcs | not stated | not stated | not stated | not stated: req.rpe (the case ais_img_3u states no req.rpe); the RPE window (the case ais_img_3u states no meta.window.req.rpe) |
| fine_hold_cmg | not stated | not stated | not stated | not stated: req.rpe (the case ais_img_3u states no req.rpe); the RPE window (the case ais_img_3u states no meta.window.req.rpe) |
| fine_hold_fmr | not stated | not stated | not stated | not stated: req.rpe (the case ais_img_3u states no req.rpe); the RPE window (the case ais_img_3u states no meta.window.req.rpe) |
| fine_hold_fmr_rcs | not stated | not stated | not stated | not stated: req.rpe (the case ais_img_3u states no req.rpe); the RPE window (the case ais_img_3u states no meta.window.req.rpe) |
| fine_hold_vscmg | not stated | not stated | not stated | not stated: req.rpe (the case ais_img_3u states no req.rpe); the RPE window (the case ais_img_3u states no meta.window.req.rpe) |
| target_img | not stated | not stated | not stated | not stated: req.rpe (the case ais_img_3u states no req.rpe); the RPE window (the case ais_img_3u states no meta.window.req.rpe) |

## In the flown APE, not added again

| contributor | class | how the loop flies it |
|---|---|---|
| star tracker mount bias | bias | each head's mount bias and misalignment drawn once, less the calibrated residual (sens: design/revisions/S12.5b/sttracker.pc st_new; product.rs fit_sensor) |
| star tracker time tag | random | the attitude the frame saw the part's latency ago (sttracker.pc st_delayed) |
| ephemeris | random | the guidance's reference from the onboard orbit, the metric's from the truth orbit (kpichannels.pc kpi_reference) |
| aberration of starlight | bias | the stars aberrated by the spacecraft's velocity, taken out onboard (DR-nav-001; starcat.pc st_aberrate, estimation.pc) |
| nutation | periodic | the onboard IAU 2006/2000B frames against the truth's (fsw/pseudocode/02_time_frames_models.pc) |
