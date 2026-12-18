"""S13.3, verdict plumbing (docs/S13_INVENTORY.md A10, A11). Each test was written to fail first.

Every expected value comes from a referent that is not the code under test: the arc second's definition (1/3600 of a degree,
a degree pi/180 radian), SciPy's exact binomial bounds (`scipy.stats.beta.ppf`, the Clopper-Pearson interval) for the verdict
of 20 passes in 24 runs, and a hand count. The design's relations are asked of the engine as the tools ask them.
Copyright (c) 2026 Agastya. All rights reserved."""
import json
import math
import pathlib
import tempfile
import unittest
from unittest import mock

from scipy.stats import beta

import _path
import common
import engine_campaigns as EC
import evaluate as E
import health
import trace as T
import verdict as V

_ = _path  # imported for its effect: tools/ on sys.path
ARCSEC = math.pi / 180.0 / 3600.0        # one arc second in radian: 1/3600 of a degree


def run(k, ok, unit="s", req=20.0, key="req.settle", kind="time_to_threshold", mid="settle_time_after_slew", value=5.0):
    return {"k": k, "metrics": [{"id": mid, "kind": kind, "value": value if ok else req * 2, "unit": unit, "req": req, "req_key": key,
                                 "pass": 1 if ok else 0}]}


def summary(case, scenario, passed, n=24, kind="time_to_threshold", mid="settle_time_after_slew", key="req.settle", unit="s",
            type_="montecarlo", cid="mc_fixture"):
    runs = [run(k + 1, k < passed, unit=unit, key=key, kind=kind, mid=mid) for k in range(n)]
    return {"id": cid, "scenario": scenario, "case": case, "type": type_, "runs": n, "per_run": runs,
            "stats": [{"id": mid, "unit": unit, "req": 20.0, "values": [m["metrics"][0]["value"] for m in runs]}],
            "interpretations": []}


class Units(unittest.TestCase):
    def test_arcsec_is_converted(self):
        for name in ("arcsec", "ArcSecond"):
            self.assertAlmostEqual(E.si_factor(name, "a test metric"), ARCSEC, delta=1e-15)
        self.assertAlmostEqual(E.si_factor("arcmin", "a test metric"), 60 * ARCSEC, delta=1e-12)
        self.assertEqual(E.si_factor("deg", "a test metric"), math.pi / 180.0)
        self.assertEqual(E.si_factor("rad", "a test metric"), 1)

    def test_a_unit_that_is_not_known_is_refused_by_name(self):
        with self.assertRaises(SystemExit) as c:
            E.si_factor("Furlong", "the metric ape_los")
        self.assertIn("Furlong", str(c.exception))
        self.assertIn("ape_los", str(c.exception))

    def evidence(self, unit):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / "pipeline" / "ais_img_3u" / "mc"
            p.mkdir(parents=True)
            s = summary("ais_img_3u", "fine_hold_img", 24, kind="ape_los", mid="ape_los_p9973", key="req.ape", unit=unit)
            s["stats"][0]["values"] = [3600.0 * (k + 1) for k in range(24)]
            (p / "summary.json").write_text(json.dumps(s))
            with mock.patch.object(E, "STORE", pathlib.Path(d)):
                return E.evidence("ais_img_3u", rows=[{"key": "req.ape", "level": "", "value": "10"}])

    def test_evidence_converts_arcsec(self):
        got = self.evidence("arcsec")["req.ape"]
        self.assertAlmostEqual(got[0], 3600.0 * 24 * ARCSEC, delta=1e-12)          # the largest value of 24 runs, the 99.73 % rank

    def test_evidence_refuses_a_judged_metric_in_an_unknown_unit(self):
        with self.assertRaises(SystemExit) as c:
            self.evidence("Furlong")
        self.assertIn("Furlong", str(c.exception))

    def test_health_refuses_a_judged_metric_in_an_unknown_unit(self):
        for unit, ok in (("Furlong", False), ("arcsec", True)):
            with tempfile.TemporaryDirectory() as d:
                p = pathlib.Path(d) / "pipeline" / "ais_img_3u" / "mc"
                p.mkdir(parents=True)
                (p / "summary.json").write_text(json.dumps(summary("ais_img_3u", "fine_hold_img", 24, kind="ape_los", mid="ape_los_p9973",
                                                                   key="req.ape", unit=unit)))
                with mock.patch.object(health, "STORE", pathlib.Path(d)), mock.patch.object(health, "CAMPAIGNS", pathlib.Path(d) / "none"):
                    if ok:
                        self.assertEqual(health.evidence_ranges("ais_img_3u", "req.ape", 1.0, "<=")[0], "whole")
                    else:
                        with self.assertRaises(SystemExit) as c:
                            health.evidence_ranges("ais_img_3u", "req.ape", 1.0, "<=")
                        self.assertIn("Furlong", str(c.exception))


class Levels(unittest.TestCase):
    def test_a_level_is_a_percentage_of_a_number(self):
        self.assertAlmostEqual(common.parse_level("99.73", "req.ape"), 0.9973, delta=1e-12)
        self.assertAlmostEqual(V.level(None, "95"), 0.95, delta=1e-12)
        self.assertEqual(V.level(None, ""), 0.0)           # blank: every run

    def test_a_level_that_is_no_percentage_is_refused_by_name(self):
        for bad in ("99,73", ">100", "100.5", "-1", "nan", "inf", "99.73 %", "high"):
            with self.assertRaises(SystemExit, msg=bad) as c:
                common.parse_level(bad, "req.ape")
            self.assertIn("req.ape", str(c.exception))
            with self.assertRaises(SystemExit, msg=bad):
                V.level(None, bad)
            with self.assertRaises(SystemExit, msg=bad):
                EC.level_for([{"key": "req.ape", "level": bad}], {"id": "m", "kind": "ape_los", "requirement": "req.ape"})

    def test_the_case_reader_refuses_a_bad_level(self):
        head = "section,key,label,unit,value,lo,hi,level,note\n"
        with tempfile.TemporaryDirectory() as d:
            (pathlib.Path(d) / "matlab_sils" / "cases").mkdir(parents=True)
            f = pathlib.Path(d) / "matlab_sils" / "cases" / "x.csv"
            f.write_text(head + "req,req.ape,APE,deg,0.01,,,\"99,73\",\n")
            with mock.patch.object(common, "ROOT", pathlib.Path(d)):
                with self.assertRaises(SystemExit) as c:
                    common.case_rows("x")
            self.assertIn("req.ape", str(c.exception))
            f.write_text(head + "req,req.ape,APE,deg,0.01,,,99.73,\n")
            with mock.patch.object(common, "ROOT", pathlib.Path(d)):
                self.assertEqual(common.case_rows("x")[0]["level"], "99.73")


class CampaignVerdict(unittest.TestCase):
    """A10: a requirement whose campaign passes 20 of 24 is not met; the verdict is the campaign's, not one nominal run's."""

    ROWS = [{"key": "req.settle", "level": "", "value": "20"}, {"key": "req.ape", "level": "", "value": "0.01"}]

    def test_20_of_24_each_run_fails(self):
        v = T.campaign_verdict(summary("c", "s", 20), "settle_time_after_slew", self.ROWS)
        self.assertEqual(v["answer"], "fail")
        self.assertEqual((v["n"], v["k"]), (24, 20))

    def test_20_of_24_at_a_level_matches_scipys_bounds(self):
        rows = [{"key": "req.ape", "level": "99.73", "value": "0.01"}]
        s = summary("c", "s", 20, kind="ape_los", mid="ape", key="req.ape")
        v = T.campaign_verdict(s, "ape", rows)
        upper = beta.ppf(0.95, 21, 24 - 20)            # Clopper-Pearson one-sided 95 % bounds of 20 successes in 24
        lower = beta.ppf(0.05, 20, 24 - 20 + 1)
        self.assertLess(upper, 0.9973)
        self.assertEqual(v["answer"], "fail")
        self.assertAlmostEqual(v["upper"], upper, delta=1e-6)
        self.assertAlmostEqual(v["lower"], lower, delta=1e-6)

    def test_24_of_24_at_a_level_is_not_demonstrated(self):
        rows = [{"key": "req.ape", "level": "99.73", "value": "0.01"}]
        v = T.campaign_verdict(summary("c", "s", 24, kind="ape_los", mid="ape", key="req.ape"), "ape", rows)
        self.assertEqual(v["answer"], "not demonstrated")           # 0.05 ** (1/24) = 0.88 < 0.9973

    def test_a_run_that_has_no_pass_is_a_failure(self):
        s = summary("c", "s", 24)
        s["per_run"][3]["metrics"][0]["pass"] = None
        s["per_run"][3]["metrics"][0]["value"] = None
        v = T.campaign_verdict(s, "settle_time_after_slew", self.ROWS)
        self.assertEqual((v["answer"], v["k"]), ("fail", 23))

    def trace_row(self, s, key="req.settle"):
        nominal = {"metrics": {m: {"id": m, "value": 5.0, "pass": 1} for m in ("settle_time_after_slew", "ape")}, "created": "t",
                   "engine_source": None}
        with tempfile.TemporaryDirectory() as d:
            (pathlib.Path(d) / s["id"]).mkdir()
            (pathlib.Path(d) / s["id"] / "summary.json").write_text(json.dumps(s))
            with mock.patch.object(T, "CAMPAIGNS", pathlib.Path(d)), mock.patch.object(T, "latest", lambda sc: nominal):
                t = T.build()
        return next(r for r in t["rows"] if r["case"] == s["case"] and r["key"] == key)

    def test_the_matrix_takes_the_campaigns_verdict_over_a_nominal_run(self):
        with mock.patch.object(T, "CAMPAIGNS", pathlib.Path("/nonexistent")), mock.patch.object(
                T, "latest", lambda sc: {"metrics": {"settle_time_after_slew": {"id": "settle_time_after_slew", "value": 5.0, "pass": 1}},
                                         "created": "t", "engine_source": None}):
            alone = next(r for r in T.build()["rows"] if r["case"] == "ais_img_3u" and r["key"] == "req.settle")
        self.assertEqual(alone["status"], "met")                      # one nominal run per scenario: what the matrix said before
        r = self.trace_row(summary("ais_img_3u", "slew_cmg", 20))
        self.assertTrue(r["status"].startswith("not met"), r["status"])
        self.assertIn("mc_fixture", r["status"])
        self.assertEqual(r["campaigns"][0]["k"], 20)

    def test_an_edge_campaign_is_not_a_sample(self):
        r = self.trace_row(summary("ais_img_3u", "slew_cmg", 20, type_="edge"))
        self.assertEqual(r["status"], "met")


if __name__ == "__main__":
    unittest.main()
