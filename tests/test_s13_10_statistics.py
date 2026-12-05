"""S13.10, TS10 (docs/S13_INVENTORY.md; docs/TEST_STRATEGY.md TS10): statistical regression of the campaigns. Two
campaigns' run k draw distinct values; a campaign's per-run values are compared with a persisted baseline by the
two-sample Kolmogorov-Smirnov and Anderson-Darling tests, failing at p below the stated level (0.01) unless declared; a
reduced Monte Carlo of the stated size (100 runs) is what the nightly flies; the running p99.73 is shown with the
bootstrap interval of the 99.73rd percentile.

Referents (none from the code under test): SciPy's ks_2samp (method 'exact') and anderson_ksamp (the midrank statistic
of Scholz and Stephens 1987 and its interpolated significance), SciPy's binomial survival function for the exact bootstrap
distribution of an order statistic (Efron 1979), a NumPy bootstrap of 20,000 resamples, NumPy's percentile (method
'inverted_cdf'), and the campaigns' own draw function sampled at independent streams.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import math
import sys
import unittest
import warnings
from pathlib import Path

import numpy as np
from scipy import stats

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import engine_campaigns as E          # noqa: E402

CAMP = ROOT / "matlab_sils" / "data" / "campaigns"
STATED = ROOT / "matlab_sils" / "data" / "stated.json"


def R():
    import stat_regression
    return stat_regression


class Stated(unittest.TestCase):
    def test_the_design_states_the_level_and_the_reduced_size(self):
        v = json.loads(STATED.read_text())["value"]
        self.assertEqual(v.get("vv_param_regression_alpha"), 0.01)
        self.assertEqual(v.get("vv_param_reduced_runs"), 100)
        self.assertEqual(R().stated(), {"alpha": 0.01, "reduced_runs": 100})


class DistinctDraws(unittest.TestCase):
    """A16 (S13.4) held here: no two campaigns' run k are the same draws."""

    def test_two_campaigns_run_k_draw_distinct_values(self):
        Cs = [json.loads(p.read_text()) for p in sorted(CAMP.glob("mc_*.json"))]
        for k in range(1, 101):
            seen = {}
            for C in Cs:
                d = {a: b for a, b in E.draw(C, k)[1].items() if isinstance(b, float)}
                for a, b in d.items():
                    self.assertNotIn((a, b), seen, f"run {k}: {C['id']} and {seen.get((a, b))} draw the same {a}")
                    seen[(a, b)] = C["id"]


class KolmogorovSmirnov(unittest.TestCase):
    def test_statistic_and_exact_p_equal_scipy(self):
        rng = np.random.default_rng(20261205)
        for n1, n2, shift in ((30, 40, 0.0), (100, 100, 0.3), (60, 90, 0.0), (100, 1109, 0.2), (7, 5, 1.0)):
            a, b = rng.normal(0, 1, n1), rng.normal(shift, 1, n2)
            ref = stats.ks_2samp(a, b, method="exact")
            got = R().ks(list(a), list(b))
            self.assertEqual((got["n1"], got["n2"]), (n1, n2))
            self.assertAlmostEqual(got["d"], ref.statistic, places=14)
            self.assertLess(abs(got["p"] - ref.pvalue), 1e-10 + 1e-8 * ref.pvalue, (n1, n2, got["p"], ref.pvalue))

    def test_values_that_are_no_number_are_left_out_and_an_empty_side_is_no_test(self):
        got = R().ks([1.0, float("nan"), 2.0, 3.0], [1.5, 2.5])
        self.assertEqual((got["n1"], got["n2"]), (3, 2))
        self.assertTrue(math.isnan(R().ks([], [1.0])["p"]))


class AndersonDarling(unittest.TestCase):
    def test_statistic_and_significance_equal_scipy(self):
        rng = np.random.default_rng(7)
        for n1, n2, shift in ((30, 40, 0.0), (100, 100, 0.25), (60, 90, 0.4), (100, 1109, 0.0), (50, 50, 2.0)):
            a, b = rng.lognormal(0, 1, n1), rng.lognormal(shift, 1, n2)
            a[:3] = b[:3]                                         # a few ties, for the midrank statistic
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                ref = stats.anderson_ksamp([a, b], midrank=True)
            got = R().ad(list(a), list(b))
            self.assertAlmostEqual(got["t"], ref.statistic, delta=1e-9 * max(1.0, abs(ref.statistic)))
            self.assertAlmostEqual(got["p"], ref.significance_level, delta=1e-9)
            self.assertEqual(got["capped"], 1 if ref.significance_level == 0.25 else 2 if ref.significance_level == 0.001 else 0)


class Regression(unittest.TestCase):
    """KS p > 0.01 for a re-fly and < 0.01 with one dispersion scaled 1.5x (the campaign's own draws as the sample)."""

    def sample(self, C, ks):
        return [E.draw(C, k)[1]["residual_dipole_Am2"] for k in ks]

    def test_a_refly_passes_and_a_scaled_dispersion_is_caught(self):
        C = json.loads((CAMP / "mc_slew_cmg.json").read_text())
        base = self.sample(C, range(1, 101))
        refly = self.sample(C, range(101, 201))           # 100 other runs: other streams, the same distribution
        S = json.loads(json.dumps(C))
        for s in S["dispersions"]:
            if s["kind"] == "residual_dipole":
                s["lo"], s["hi"] = 1.5 * s["lo"], 1.5 * s["hi"]
        scaled = self.sample(S, range(101, 201))
        self.assertGreater(R().ks(base, refly)["p"], 0.01)
        self.assertGreater(stats.ks_2samp(base, refly, method="exact").pvalue, 0.01)
        self.assertLess(R().ks(base, scaled)["p"], 0.01)
        self.assertLess(stats.ks_2samp(base, scaled, method="exact").pvalue, 0.01)
        self.assertGreater(R().ad(base, refly)["p"], 0.01)
        self.assertLess(R().ad(base, scaled)["p"], 0.01)

    def summary(self, vals, cid="mc_x"):
        return {"id": cid, "type": "montecarlo", "seed": 1, "confidence": 0.95,
                "stats": [{"id": "ape", "req": 0.01, "unit": "deg", "values": vals, "pass_rate": None, "level": 0.9973}],
                "per_run": [{"k": i + 1, "metrics": [{"id": "ape", "value": v, "pass": int(v <= 0.01)}]} for i, v in enumerate(vals)]}

    def test_the_baseline_persists_quantiles_and_bounds_and_a_moved_metric_fails_unless_declared(self):
        rng = np.random.default_rng(3)
        b = R().baseline_of(self.summary(list(rng.lognormal(-6, 0.5, 300))))
        row = b["metrics"]["ape"]
        self.assertEqual(row["n"], 300)
        v = np.array(row["values"])
        self.assertEqual(row["p9973"], float(np.percentile(v, 99.73, method="inverted_cdf")))
        self.assertEqual(row["p50"], float(np.percentile(v, 50, method="inverted_cdf")))
        k = int((v <= 0.01).sum())
        self.assertAlmostEqual(row["cp_lower"], stats.beta.ppf(0.05, k, 300 - k + 1), places=8)
        same = R().compare(b, self.summary(list(rng.lognormal(-6, 0.5, 100))), 0.01)
        self.assertEqual([x["status"] for x in same], ["same"])
        moved = R().compare(b, self.summary(list(rng.lognormal(-5.4, 0.5, 100))), 0.01)
        self.assertEqual([x["status"] for x in moved], ["moved"])
        b["declared"] = {"mc_x/ape": "the gains were retuned on purpose (a test)"}
        self.assertEqual([x["status"] for x in R().compare(b, self.summary(list(rng.lognormal(-5.4, 0.5, 100))), 0.01)], ["declared"])


class Convergence(unittest.TestCase):
    """The running p99.73 of 1,109 lognormal draws lies inside the bootstrap interval of its 99.73rd percentile."""

    def test_exact_bootstrap_interval_against_scipy_and_numpy(self):
        rng = np.random.default_rng(1109)
        x = rng.lognormal(0, 1, 1109)
        got = R().interval(list(x), 0.9973, False, 0.95)
        n = len(x)
        r = math.ceil(0.9973 * n)
        s = np.sort(x)
        self.assertEqual(got["rank"], r)
        self.assertEqual(got["value"], s[r - 1])
        cdf = [stats.binom.sf(r - 1, n, (j + 1) / n) for j in range(n)]
        lo = s[next(j for j in range(n) if cdf[j] >= 0.025)]
        hi = s[next(j for j in range(n) if cdf[j] >= 0.975)]
        self.assertEqual((got["lo"], got["hi"]), (lo, hi))
        boot = np.sort(rng.choice(x, (20000, n), replace=True), axis=1)[:, r - 1]
        mlo, mhi = np.percentile(boot, [2.5, 97.5], method="inverted_cdf")
        pos = lambda v: int(np.searchsorted(s, v))
        self.assertLessEqual(abs(pos(mlo) - pos(lo)), 1, "a resampled bootstrap agrees within one order statistic")
        self.assertLessEqual(abs(pos(mhi) - pos(hi)), 1)

    def test_the_running_p9973_of_1109_lognormal_draws_is_inside_its_interval(self):
        x = list(np.random.default_rng(1109).lognormal(0, 1, 1109))
        run = R().running(x, 0.9973, False)
        self.assertEqual(len(run), 1109)
        for mm in (1, 24, 100, 370, 1109):
            self.assertEqual(run[mm - 1], float(np.percentile(x[:mm], 99.73, method="inverted_cdf")), mm)
        iv = R().interval(x, 0.9973, False, 0.95)
        self.assertTrue(iv["lo"] <= run[-1] <= iv["hi"])
        st = R().settled(run, iv["lo"], iv["hi"])
        self.assertTrue(1 <= st <= 1109)
        self.assertTrue(all(iv["lo"] <= v <= iv["hi"] for v in run[st - 1:]))
        if st > 1:
            self.assertFalse(iv["lo"] <= run[st - 2] <= iv["hi"])

    def test_the_low_tail_for_a_requirement_a_value_must_exceed(self):
        x = [float(i) for i in range(1, 101)]
        self.assertEqual(R().running(x, 0.95, True)[-1], 5.0, "kpistats' low tail: the 5th of 1 .. 100")
        self.assertEqual(R().interval(x, 0.95, True, 0.95)["value"], 5.0)


if __name__ == "__main__":
    unittest.main()
