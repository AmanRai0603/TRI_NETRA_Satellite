"""S13.4, campaigns (docs/S13_INVENTORY.md A16, A15, A14). Each test was written to fail first.

Expected values come from referents that are not the code under test: set arithmetic on the campaigns' own files (no two
streams seed + 7919 k meet), the sampling theory of a mean and a standard deviation of n normal draws (standard errors
sigma / sqrt(n) and sigma / sqrt(2 (n - 1))), the success-run theorem by hand (ln 0.05 / ln 0.9973 = 1108.1, so 1,109) and
SciPy's Clopper-Pearson bound (`scipy.stats.beta.ppf`) for 24 passes in 24 runs, and the case's own stated detumble time
(284 min = 17,040 s).
Copyright (c) 2026 Agastya. All rights reserved."""
import json
import math
import pathlib
import statistics
import unittest
from unittest import mock

from scipy.stats import beta

import _path
import common
import engine_campaigns as EC

_ = _path  # imported for its effect: tools/ on sys.path
CAMP = pathlib.Path(__file__).resolve().parents[1] / "matlab_sils" / "data" / "campaigns"
SCEN = pathlib.Path(__file__).resolve().parents[1] / "matlab_sils" / "data" / "scenarios"


def campaigns():
    return {p.stem: json.loads(p.read_text()) for p in sorted(CAMP.glob("*.json"))}


def one(kind="solar_flux", **kw):
    return {"id": "fixture", "case": "ais_3u", "scenario": "nadir_ais", "seed": 7, "runs": 5000, "type": "montecarlo",
            "dispersions": [dict({"kind": kind}, **kw)]}


class A16Seeds(unittest.TestCase):
    def test_no_two_campaigns_share_a_stream(self):
        seen = {}
        for cid, C in campaigns().items():
            for k in range(1, EC.claim(C)[1] + 1):
                s = C["seed"] + 7919 * k
                self.assertNotIn(s, seen, f"{cid} run {k} and {seen.get(s)} fly the stream {s}")
                seen[s] = f"{cid} run {k}"

    def test_no_two_campaigns_share_a_seed(self):
        by = {}
        for cid, C in campaigns().items():
            by.setdefault(C["seed"], []).append(cid)
        self.assertEqual({s: c for s, c in by.items() if len(c) > 1}, {})

    def test_the_tool_refuses_a_shared_seed_by_name(self):
        a, b = dict(one(), id="alpha"), dict(one(), id="beta")
        with self.assertRaises(SystemExit) as c:
            EC.check_seeds([a, b])
        self.assertIn("alpha", str(c.exception))
        self.assertIn("beta", str(c.exception))
        EC.check_seeds([a, dict(b, seed=8)])


class A15Pedigree(unittest.TestCase):
    N = 5000

    def test_a_normal_dispersion_has_its_mean_and_sigma(self):
        mean, sigma = 150.0, 20.0
        C = one(dist="normal", mean=mean, sigma=sigma, source="a test fixture")
        v = [EC.draw(C, k)[1]["F107"] for k in range(1, self.N + 1)]
        # sampling theory of n normal draws: the mean's standard error is sigma/sqrt(n), the deviation's sigma/sqrt(2(n-1)); 4 of them
        self.assertLess(abs(statistics.fmean(v) - mean), 4 * sigma / math.sqrt(self.N))
        self.assertLess(abs(statistics.stdev(v) - sigma), 4 * sigma / math.sqrt(2 * (self.N - 1)))

    def test_a_uniform_dispersion_is_unchanged(self):
        C = one(lo=70.0, hi=220.0)
        v = [EC.draw(C, k)[1]["F107"] for k in range(1, self.N + 1)]
        self.assertGreaterEqual(min(v), 70.0)
        self.assertLessEqual(max(v), 220.0)
        self.assertLess(abs(statistics.fmean(v) - 145.0), 4 * 150.0 / math.sqrt(12 * self.N))     # a uniform's sigma is width/sqrt(12)

    def test_a_normal_dispersion_with_no_mean_or_sigma_is_refused(self):
        for kw in ({"dist": "normal"}, {"dist": "normal", "mean": 1.0}, {"dist": "normal", "mean": 1.0, "sigma": -1.0}):
            with self.assertRaises(SystemExit) as c:
                EC.draw(one(**kw), 1)
            self.assertIn("solar_flux", str(c.exception))

    def test_a_distribution_that_is_neither_is_refused_by_name(self):
        with self.assertRaises(SystemExit) as c:
            EC.draw(one(lo=1, hi=2, dist="lognormal"), 1)
        self.assertIn("lognormal", str(c.exception))

    def test_a_distribution_the_kind_fixes_cannot_be_overruled(self):
        with self.assertRaises(SystemExit):
            EC.draw(one("mass", frac=0.03, dist="uniform"), 1)

    def test_an_unsourced_dispersion_is_labelled_and_a_sourced_one_is_not(self):
        C = one()
        C["dispersions"] = [{"kind": "solar_flux", "lo": 70, "hi": 220, "source": "NOAA SWPC F10.7 cycle 24 range"}, {"kind": "kp", "lo": 0, "hi": 9}]
        p = EC.pedigree(C)
        self.assertEqual([(x["kind"], x["dist"], x["source"]) for x in p],
                         [("solar_flux", "uniform", "NOAA SWPC F10.7 cycle 24 range"), ("kp", "uniform", None)])
        self.assertEqual(EC.unsourced(C), ["kp"])

    def test_an_edge_campaign_needs_bounds_for_a_normal_dispersion(self):
        C = dict(one(dist="normal", mean=1.0, sigma=0.1), type="edge")
        with self.assertRaises(SystemExit):
            EC.draw(C, 1)

    def test_the_ledger_names_the_unsourced_ones(self):
        text = EC.pedigree_sentence("mc_x", one(lo=1, hi=2))
        self.assertIn("solar_flux", text)
        self.assertIn("no stated source", text)


class A14Duration(unittest.TestCase):
    def requirement_s(self, C, m):
        rows = {r["key"].strip(): r for r in common.case_rows(C["case"])}
        r = rows[m["requirement"]]
        return float(r["value"]) * {"Minute": 60.0, "Second": 1.0}[r["unit"]]

    def test_every_campaign_flies_at_least_the_time_its_requirement_names(self):
        for cid, C in campaigns().items():
            sc = json.loads((SCEN / f"{C['scenario']}.json").read_text())
            flown = C.get("duration_s", sc["time"]["duration_s"])
            for m in sc["metrics"]:
                if m["kind"] == "time_to_rate" and m.get("requirement"):
                    self.assertGreaterEqual(flown, self.requirement_s(C, m), f"{cid} flies {flown} s")

    def test_the_detumble_campaign_flies_284_minutes_or_more(self):
        C = campaigns()["mc_detumble_ais"]
        sc = json.loads((SCEN / "detumble_ais.json").read_text())
        self.assertGreaterEqual(C.get("duration_s", sc["time"]["duration_s"]), 284 * 60)

    def test_the_tool_refuses_a_campaign_too_short_for_its_requirement(self):
        C = dict(campaigns()["mc_detumble_ais"], duration_s=11480.0)
        with self.assertRaises(SystemExit) as c:
            EC.check_duration(C)
        self.assertIn("req.detumble", str(c.exception))
        EC.check_duration(dict(C, duration_s=17220.0))

    def test_a_stated_level_sizes_the_detumble_campaign_to_1109_runs(self):
        C = campaigns()["mc_detumble_ais"]
        rows = [dict(r, level="99.73" if r["key"].strip() == "req.detumble" else r["level"]) for r in common.case_rows(C["case"])]
        with mock.patch.object(common, "case_rows", lambda case: rows):
            p, n = EC.claim(C)
        self.assertEqual((p, n), (0.9973, 1109))
        self.assertEqual(math.ceil(math.log(0.05) / math.log(0.9973)), 1109)

    def test_24_clean_runs_do_not_demonstrate_99_73_percent(self):
        shown = EC.reliability_lower(24, 0, 0.95)
        self.assertAlmostEqual(shown, beta.ppf(0.05, 24, 1), places=9)
        self.assertLess(shown, 0.9973)


if __name__ == "__main__":
    unittest.main()
