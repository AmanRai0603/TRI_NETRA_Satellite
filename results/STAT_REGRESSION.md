# Statistical regression and convergence of the Monte Carlo campaigns (S13.10, TS10)

Owner: Agastya. `tools/stat_regression.py`. Every statistic is the design's (vv_statistical_regression, module statreg):
the two-sample Kolmogorov-Smirnov test with its exact p, the Anderson-Darling test of Scholz and Stephens (1987) with its
interpolated significance (held to 0.25 above and 0.001 below their table), and the exact bootstrap interval of a percentile
(Efron 1979). The level (vv_param_regression_alpha) and the reduced size (vv_param_reduced_runs) are stated parameters.
Verdicts are reported, never tuned.

## Reduced Monte Carlo against the baseline (100 runs a campaign, p < 0.01 is a move)

The first runs of each campaign (its own seed: the baseline's first draws) flown on this engine against the persisted
baseline (`results/stat_baseline.json`, the stored campaign's runs). A move is a different distribution on this
engine than in the stored campaign: a change of the system to be declared or fixed, never a test to retune.

| campaign | metric | runs (base, now) | KS D | KS p | AD T | AD p | status |
|---|---|---|---:|---:|---:|---:|---|
| mc_agile_rw_rcs | ape_los_on_target_p9973 | 1109, 100 | 0.05216 | 0.952 | -1.029 | 0.25 (>= 0.25) | same |
| mc_detumble_ais | detumble_time | 24, 100 | 0.1467 | 0.7428 | -0.5446 | 0.25 (>= 0.25) | same |
| mc_detumble_ais | power_mean | 24, 100 | 0.1783 | 0.5092 | -0.4104 | 0.25 (>= 0.25) | same |
| mc_detumble_ais | power_peak | 24, 100 | 0.1917 | 0.4189 | -0.3129 | 0.25 (>= 0.25) | same |
| mc_fine_img | ape_los_p9973 | 1109, 100 | 0.06879 | 0.7498 | -0.4557 | 0.25 (>= 0.25) | same |
| mc_fine_img | ake_los_p9973 | 1109, 100 | 0.06587 | 0.7941 | -0.3321 | 0.25 (>= 0.25) | same |
| mc_fine_img | rate_stability_p9973 | 1109, 100 | 0.1327 | 0.0717 | 1.889 | 0.05405 | same |
| mc_fine_img | power_mean | 1109, 100 | 0.07362 | 0.6728 | -0.7529 | 0.25 (>= 0.25) | same |
| mc_fine_img | power_margin_last_orbit | 1109, 100 | 0.141 | 0.04674 | 1.079 | 0.1171 | same |
| mc_nadir_ais | ape_los_last_orbit | 1109, 100 | 0.08216 | 0.5362 | 0.04068 | 0.25 (>= 0.25) | same |
| mc_nadir_ais | ake_los_last_orbit | 1109, 100 | 0.1063 | 0.2329 | 0.1995 | 0.25 (>= 0.25) | same |
| mc_nadir_ais | power_mean | 1109, 100 | 0.07692 | 0.6195 | -0.6495 | 0.25 (>= 0.25) | same |
| mc_nadir_ais | power_margin_last_orbit | 1109, 100 | 0.1464 | 0.03498 | 3.207 | 0.01618 | same |
| mc_slew_cmg | settle_time_after_slew | 1091, 99 | 0.0525 | 0.9517 | -0.86 | 0.25 (>= 0.25) | same |
| mc_slew_cmg | ape_los_on_target_p9973 | 1109, 100 | 0.05887 | 0.8879 | -0.7642 | 0.25 (>= 0.25) | same |
| mc_slew_img | settle_time_after_slew | 1094, 98 | 0.08803 | 0.4605 | -0.2848 | 0.25 (>= 0.25) | same |
| mc_slew_img | ape_los_on_target_p9973 | 1109, 100 | 0.06062 | 0.8666 | -0.9388 | 0.25 (>= 0.25) | same |

## Convergence of the claimed percentile

For each judged metric with a claimed level, the percentile of the runs' values at that level in the requirement's sense
(kpistats' rank), the percentile interval of its exact bootstrap distribution at the campaign's confidence, the running
percentile at a few run counts, and the count from which the running value stays inside the interval (0: the last does not).

| campaign | metric | req | runs | percentile | interval | inside from | at 24 | at 100 | at 370 | at 1109 |
|---|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| mc_agile_rw_rcs | ape_los_on_target_p9973 | 0.01 | 1109 | 0.1458 | [0.03435, 0.1979] | 100 | 0.00924 | 0.07016 | 0.1979 | 0.1458 |
| mc_fine_img | ape_los_p9973 | 0.01 | 1109 | 0.0687 | [0.05203, 0.07063] | 20 | 0.0687 | 0.07029 | 0.07063 | 0.0687 |
| mc_fine_img | ape_los_eclipse_60s_p9973 | 0.01 | 1109 | 1.181 | [0.9681, 1.38] | 375 | 0.7963 | 0.7963 | 1.245 | 1.181 |
| mc_fine_img | ake_los_p9973 | 0.005 | 1109 | 0.06888 | [0.0515, 0.0707] | 20 | 0.06888 | 0.07008 | 0.0707 | 0.06888 |
| mc_fine_img | rate_stability_p9973 | 0.005 | 1109 | 0.004076 | [0.004022, 0.004156] | 60 | 0.004016 | 0.004058 | 0.004061 | 0.004076 |
| mc_nadir_ais | ape_los_last_orbit | 10 | 1109 | 176.9 | [174.5, 178] | 97 | 151.3 | 174.5 | 177.1 | 176.9 |
| mc_nadir_ais | ake_los_last_orbit | 5 | 1109 | 4.49 | [4.187, 4.673] | 387 | 3.261 | 3.261 | 4.196 | 4.49 |
| mc_slew_cmg | ape_los_on_target_p9973 | 0.01 | 1109 | 3.78 | [2.41, 7.128] | 399 | 0.2626 | 1.188 | 2.707 | 3.78 |
| mc_slew_img | ape_los_on_target_p9973 | 0.01 | 1109 | 3.581 | [2.543, 4.853] | 80 | 0.03799 | 3.796 | 4.853 | 3.581 |

