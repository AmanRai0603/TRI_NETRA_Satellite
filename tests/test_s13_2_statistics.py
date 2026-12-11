"""S13.2, the statistics core (docs/S13_INVENTORY.md A8, A12, A18, A6, A17; DR-kpi-002). Each test was written to fail first.

Every expected value comes from a referent that is not the code under test: a closed form (a ramp, a step, an arithmetic
mean), numpy's own percentile (method 'inverted_cdf', the definition the design's rank rule is), a hand count. The design's
relations are read from the regression copy and run in the interpreter, or asked of the engine (NaN has no JSON form).
Copyright (c) 2026 Agastya. All rights reserved."""
import json
import math
import pathlib
import sqlite3
import tempfile
import unittest

import numpy as np

from _path import ROOT
import engine_campaigns as C
import evaluate as E
import pcode
from design_call import Buf, call

DB = ROOT / "tests" / "regression" / "design.tndb"
MAX, RMS, MEAN, P95, P9973 = 0, 1, 2, 3, 4          # kpistats' MetricStat, in its order
RELATIVE, MEAN_ERR, DRIFT = 0, 1, 2                 # kpiecss' EcssIndex, in its order
DEG = math.pi / 180.0


def node_source(node):
    with sqlite3.connect(f"file:{DB}?mode=ro", uri=True) as c:
        content = json.loads(c.execute("SELECT content FROM design_node WHERE id = ?", (node,)).fetchone()[0])
    return [v for s, f, v, _o in content["body"]["content"] if (s, f) == ("code", "pseudocode")][-1]


class Design(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        cls.files = {}
        for name, node in (("kpistats", "kpi_metric_statistics"), ("kpiecss", "kpi_metric_ecss"), ("kpimetrics", "kpi_metric_evaluate")):
            f = pathlib.Path(cls.dir.name) / f"{name}.pc"
            f.write_text(node_source(node))
            cls.files[name] = f

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()


def moving_means(x, t, delta):
    """The reference the sliding windows are held to, written here from the definition and not from the design: the mean of x
    over the samples after t - delta up to t, for every sample whose window starts no earlier than the first sample."""
    t, x = np.asarray(t, float), np.asarray(x, float)
    out = {}
    for j in range(len(t)):
        if t[j] - delta >= t[0] - 1e-9:
            m = (t > t[j] - delta + 1e-9) & (t <= t[j])
            out[j] = x[m].mean()
    return out


class A8SlidingWindows(Design):
    def ecss(self, vals_deg, kind, delta, sep, los=False, bs=(0, 0, 1)):
        n = len(vals_deg)
        t = [float(i) for i in range(n)]
        e = []
        for v in vals_deg:
            e += [v * DEG, 0.0, 0.0]
        r = pcode.cli("run", self.files["kpiecss"], "--fn", "kpi_ecss", "--args",
                      json.dumps([kind, los, e, list(bs), t, list(range(n)), n, delta, sep, [0.0] * 3 * n, [0] * n, [0.0] * n]))
        return r[-1][:int(r[0])]

    def test_a_ramp_drifts_by_its_slope_times_the_separation_at_every_offset(self):
        # closed form: a ramp of 0.001 deg/s, windows of 10 s, 10 s apart: every drift is 0.001 * 10 = 0.01 deg; a 25 s record
        # holds the windows that end at t = 20 ... 25, six of them (fixed blocks from the first sample gave two, 0.01 and 0.008)
        got = self.ecss([0.001 * i for i in range(26)], DRIFT, 10.0, 10.0)
        self.assertEqual(len(got), 6)
        for g in got:
            self.assertAlmostEqual(g, 0.01, places=12)

    def test_a_step_is_seen_whole_by_the_window_pair_that_straddles_it(self):
        # a step of 0.01 deg at t = 15: some pair of 10 s windows, 10 s apart, has the step wholly between them (the window
        # ending at t = 14 is all before it, the one ending at 24 all after): the drift is 0.01 (fixed blocks gave 0.005)
        step = [0.0 if i < 15 else 0.01 for i in range(41)]
        got = self.ecss(step, DRIFT, 10.0, 10.0)
        self.assertAlmostEqual(max(got), 0.01, places=12)
        # the window means of the step, counted by hand: ending at t = 15 + m (m = 0 .. 9) a window holds m + 1 samples of 0.01
        ref = moving_means(step, range(41), 10.0)
        want = [abs(ref[j] - ref[j - 10]) for j in sorted(ref) if (j - 10) in ref]
        np.testing.assert_allclose(got, want, rtol=0, atol=1e-12)

    def test_the_relative_error_of_a_ramp_is_the_distance_of_a_sample_from_its_window_mean(self):
        # a sample against the mean of the 10 samples up to it, 1 s apart: (10 - 1)/2 steps of 0.001 deg = 0.0045 deg
        got = self.ecss([0.001 * i for i in range(26)], RELATIVE, 10.0, 10.0)
        self.assertEqual(len(got), 16)
        for g in got:
            self.assertAlmostEqual(g, 0.0045, places=12)

    def test_a_constant_has_no_relative_error_no_drift_and_a_mean_error_of_itself(self):
        c = [0.02] * 30
        self.assertEqual(max(self.ecss(c, RELATIVE, 10.0, 10.0)), 0.0)
        self.assertEqual(max(self.ecss(c, DRIFT, 10.0, 10.0)), 0.0)
        got = self.ecss(c, MEAN_ERR, 10.0, 10.0)
        self.assertEqual(len(got), 20, "30 samples 1 s apart: the windows ending at t = 10 ... 29")
        for g in got:
            self.assertAlmostEqual(g, 0.02, places=12)

    def test_across_the_boresight_the_part_along_it_is_left_out(self):
        self.assertEqual(max(self.ecss([0.02] * 30, MEAN_ERR, 10.0, 10.0, los=True, bs=(1, 0, 0))), 0.0)

    def test_against_the_reference_on_irregular_data(self):
        rng = np.random.default_rng(13)
        x = list(np.cumsum(rng.normal(0, 0.01, 60)))
        ref = moving_means(x, range(60), 7.0)
        mean = self.ecss(x, MEAN_ERR, 7.0, 5.0)
        np.testing.assert_allclose(mean, [abs(ref[j]) for j in sorted(ref)], rtol=0, atol=1e-12)
        rel = self.ecss(x, RELATIVE, 7.0, 5.0)
        np.testing.assert_allclose(rel, [abs(x[j] - ref[j]) for j in sorted(ref)], rtol=0, atol=1e-12)
        drift = self.ecss(x, DRIFT, 7.0, 5.0)
        np.testing.assert_allclose(drift, [abs(ref[j] - ref[j - 5]) for j in sorted(ref) if (j - 5) in ref], rtol=0, atol=1e-12)

    def test_a_separation_that_is_not_above_zero_gives_no_drift(self):
        self.assertEqual(self.ecss([0.001 * i for i in range(26)], DRIFT, 10.0, 0.0), [])


class A12SenseOfTheStatistic(Design):
    def stat(self, x, st, sense_min):
        n = len(x)
        r = pcode.cli("run", self.files["kpistats"], "--fn", "kpi_statistic_sense", "--args",
                      json.dumps([list(map(float, x)), n, st, sense_min, [0.0] * n, [0.0] * n]))
        return r[0]

    def test_a_requirement_that_a_value_must_exceed_takes_the_low_tail(self):
        # values 1 .. 100, "at least 50" at 95 %: 95 % of them must be at least 50, so the statistic is the 5th percentile, 5
        # (numpy.percentile(x, 5, method='inverted_cdf') = 5); a "at most" requirement takes the 95th, 95
        x = list(range(1, 101))
        self.assertEqual(float(np.percentile(x, 5, method="inverted_cdf")), 5.0)
        self.assertEqual(float(np.percentile(x, 95, method="inverted_cdf")), 95.0)
        self.assertEqual(self.stat(x, P95, True), 5.0)
        self.assertEqual(self.stat(x, P95, False), 95.0)

    def test_the_low_tail_is_numpys_for_other_sizes_and_the_3_sigma_level(self):
        rng = np.random.default_rng(5)
        for n in (1, 7, 20, 100, 1109, 2000):
            x = list(rng.normal(0, 1, n))
            for st, q in ((P95, 95), (P9973, 99.73)):
                low = float(np.percentile(x, 100 - q, method="inverted_cdf"))
                self.assertEqual(self.stat(x, st, True), low, f"n {n} q {q}")

    def test_the_largest_becomes_the_smallest_and_the_mean_and_rms_do_not_change(self):
        x = [3.0, -2.0, 7.0, 0.5]
        self.assertEqual(self.stat(x, MAX, True), -2.0)
        self.assertEqual(self.stat(x, MAX, False), 7.0)
        self.assertAlmostEqual(self.stat(x, MEAN, True), np.mean(x), places=14)
        self.assertAlmostEqual(self.stat(x, RMS, True), math.sqrt(np.mean(np.square(x))), places=14)

    def test_the_evaluation_asks_the_design_for_it(self):
        x = [float(i) for i in range(1, 101)]
        self.assertEqual(E.statistic(x, P95, ">="), 5.0)
        self.assertEqual(E.statistic(x, P95, "<="), 95.0)
        self.assertEqual(E.statistic(x, P95), 95.0, "the sense is stated; none is an at-most requirement, as before")

    def test_a_failing_design_no_longer_passes(self):
        # the requirement 50 and a metric whose runs run 1 .. 100: judged by the high tail it passed (95 >= 50); by the low tail,
        # the statistic the requirement is about, it fails (5 < 50)
        x = [float(i) for i in range(1, 101)]
        self.assertTrue(E.statistic(x, P95, "<=") >= 50)
        self.assertFalse(E.statistic(x, P95, ">=") >= 50)


class A18AnEmptyOrUnreadPower(unittest.TestCase):
    def power(self, a, ni):
        n = max(len(a), 1)
        flat = call("kpimetrics::kpi_adcs_power", Buf(a or [0.0]), Buf([0.0] * n), Buf([0.0] * n), Buf([0.0] * n), Buf(list(range(ni))), ni)
        return flat[0], flat[1]

    def test_an_empty_window_has_no_mean_and_no_peak(self):
        mean, peak = self.power([0.0], 0)
        self.assertTrue(math.isnan(peak), "the peak of no sample is no value (it was the least double)")
        self.assertTrue(math.isnan(mean), "the mean of no sample is no value (it was 0 W)")

    def test_a_series_with_no_finite_value_has_no_peak(self):
        mean, peak = self.power([float("nan")] * 3, 3)
        self.assertTrue(math.isnan(peak))
        self.assertTrue(math.isnan(mean))

    def test_a_series_with_a_value_keeps_its_peak_and_mean(self):
        mean, peak = self.power([0.5, 2.0, 1.0], 3)
        self.assertEqual(peak, 2.0)
        self.assertAlmostEqual(mean, 3.5 / 3, places=14)


def runs_of(values, kind="ape_los", req=0.01, rid="a"):
    return [{"metrics": [{"id": rid, "kind": kind, "value": v, "req": req, "pass": int(v <= req), "unit": "deg", "req_key": "req.x"}]} for v in values]


class A18PerRequirementLevels(unittest.TestCase):
    def test_a_metric_the_case_states_no_level_for_is_not_judged_at_another_s_level(self):
        runs = [{"metrics": [{"id": "ape", "value": 0.005, "req": 0.01, "pass": 1, "req_key": "req.ape"},
                             {"id": "pavg", "value": 1.0, "req": 2.0, "pass": 1, "req_key": "req.pavg"}]} for _ in range(24)]
        # the old call, one claim for every judged metric: the unstated one shows the claim's reliability too
        old = C.summarise(runs, claim=(0.9973, 0.95)) if "claim" in C.summarise.__code__.co_varnames else None
        if old is not None:
            self.assertNotIn("claim_met", old[1], "the metric with no level of its own is judged each run")
        s = C.summarise(runs, levels={"ape": 0.9973, "pavg": 0.0}, confidence=0.95)
        self.assertEqual((s[0]["level"], s[1]["level"]), (0.9973, 0.0))
        self.assertIn("claim_met", s[0])
        self.assertFalse(s[0]["claim_met"], "24 runs cannot show 99.73 % (1109 are needed)")
        self.assertNotIn("claim_met", s[1])
        self.assertNotIn("reliability_shown", s[1])
        self.assertTrue(s[1]["pass"], "each run passed")

    def test_the_level_of_a_metric_is_the_case_s_for_its_requirement(self):
        rows = [{"key": "req.ape", "level": "99.73"}, {"key": "req.pavg", "level": ""}, {"key": "req.ake", "level": "95"}]
        self.assertEqual(C.level_for(rows, {"id": "x", "kind": "ape_los", "requirement": "req.ape"})[0], 0.9973)
        self.assertEqual(C.level_for(rows, {"id": "x", "kind": "ake_los", "requirement": "req.ake"})[0], 0.95, "the case's level, not the default")
        self.assertEqual(C.level_for(rows, {"id": "x", "kind": "power_mean", "requirement": "req.pavg"}), (0.0, "each_run"))
        self.assertIsNone(C.level_for(rows, {"id": "x", "kind": "ape_los"})[0], "no requirement, no verdict")


class A6Interpretation(unittest.TestCase):
    ROWS = [{"key": "req.ape", "level": ""}, {"key": "req.pavg", "level": ""}, {"key": "req.settle", "level": "90"}]

    def test_the_default_per_kind_is_the_design_s(self):
        # DR-kpi-002 (developer's proposal, unsigned): pointing and knowledge, temporal at 99.73 %; every other requirement each run
        schema = json.loads((ROOT / "matlab_sils" / "data" / "scenario_schema.json").read_text())
        order = next(v["values"] for v in schema["keys"] if v.get("values") and "ape_los" in v["values"] and "power_mean" in v["values"])
        for kind in ("ape", "ape_los", "ake", "ake_los", "rpe", "rpe_los", "mpe", "mpe_los", "pde", "pde_los", "rke", "rke_los", "mke", "mke_los", "kde", "kde_los"):
            interp, p = call("kpimetrics::kpi_default_claim", order.index(kind))
            self.assertEqual((interp, p), (1.0, 0.9973), kind)        # 1 = temporal in ClaimInterpretation's order
        for kind in ("power_mean", "power_peak", "time_to_rate", "wheel_momentum_peak", "propellant", "jitter", "battery_dod", "rate_stability"):
            self.assertEqual(tuple(call("kpimetrics::kpi_default_claim", order.index(kind))), (0.0, 0.0), kind)

    def test_a_pointing_requirement_with_no_stated_level_gets_the_default_and_a_case_may_override(self):
        self.assertEqual(C.level_for(self.ROWS, {"id": "x", "kind": "ape_los", "requirement": "req.ape"}), (0.9973, "temporal"))
        self.assertEqual(C.level_for(self.ROWS, {"id": "x", "kind": "power_mean", "requirement": "req.pavg"}), (0.0, "each_run"))
        self.assertEqual(C.level_for(self.ROWS, {"id": "x", "kind": "time_to_threshold", "requirement": "req.settle"})[0], 0.9, "the stated level wins")
        over = self.ROWS + [{"key": "meta.interpretation.req.ape", "level": "", "value": "ensemble"}]
        self.assertEqual(C.level_for(over, {"id": "x", "kind": "ape_los", "requirement": "req.ape"}), (0.9973, "ensemble"))

    def test_a_word_that_is_not_an_interpretation_is_refused_by_name(self):
        bad = self.ROWS + [{"key": "meta.interpretation.req.ape", "level": "", "value": "median"}]
        with self.assertRaisesRegex(SystemExit, "interpretation.*req.ape.*median"):
            C.level_for(bad, {"id": "x", "kind": "ape_los", "requirement": "req.ape"})

    def test_two_runs_high_at_different_instants_judge_differently_by_ensemble_and_temporal(self):
        # each run's worst is 5 (against a limit of 4), never both at once: at 50 % the ensemble's worst instant is 1 <= 4
        # while the temporal worst run is 5 > 4 (the ECSS readings differ, and the requirement says which)
        runs_si, limit = [5.0, 5.0], 4.0
        j_t = E.judge(runs_si, limit, "<=", 0.0, True, "temporal", None)
        self.assertEqual(j_t["answer"], "fail")
        j_e = E.judge(runs_si, limit, "<=", 0.0, True, "ensemble", 1.0)
        self.assertEqual(j_e["answer"], "pass", "judged by the ensemble value 1.0, not by the runs' own")
        self.assertIn("ensemble", j_e["text"])
        j_f = E.judge(runs_si, limit, "<=", 0.0, True, "ensemble", 6.0)
        self.assertEqual(j_f["answer"], "fail")

    def test_the_lower_bound_is_shown_with_the_verdict(self):
        # 12 runs, all within the limit, at 99.73 %: Clopper-Pearson's lower bound 0.05 ** (1/12) = 0.7792 (scipy.stats.beta.ppf)
        j = E.judge([1.0] * 12, 2.0, "<=", 0.9973, True, "temporal", None)
        self.assertEqual(j["answer"], "not demonstrated")
        self.assertAlmostEqual(j["lower"], 0.05 ** (1 / 12), places=9)
        self.assertEqual(j["upper"], 1.0)

    def test_each_run_passes_only_when_every_run_does(self):
        self.assertEqual(E.judge([1.0, 1.0, 3.0], 2.0, "<=", 0.0, True, "each_run", None)["answer"], "fail")
        self.assertEqual(E.judge([1.0, 1.0, 1.0], 2.0, "<=", 0.0, True, "each_run", None)["answer"], "pass")

    def test_a_case_may_state_its_own_confidence(self):
        rows = self.ROWS + [{"key": "meta.confidence.req.ape", "level": "", "value": "0.9"}]
        self.assertEqual(C.confidence_for(rows, "req.ape"), 0.9)
        self.assertIsNone(C.confidence_for(self.ROWS, "req.ape"))
        for bad in ("0.3", "ninety", "1.2"):
            with self.assertRaisesRegex(SystemExit, "confidence.*req.ape"):
                C.confidence_for(self.ROWS + [{"key": "meta.confidence.req.ape", "level": "", "value": bad}], "req.ape")


class A17AlignmentByTime(unittest.TestCase):
    def runs(self, series):
        """series: [(times, values)] one run each."""
        tmp = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(tmp, ignore_errors=True))
        dirs = []
        for k, (t, x) in enumerate(series):
            d = tmp / f"run_{k:04d}"
            d.mkdir()
            (d / "channels.csv").write_text("t_s,ape_los_deg\n" + "".join(f"{a},{b}\n" for a, b in zip(t, x)))
            (d / "manifest.json").write_text(json.dumps({"orbit": {"period_s": 100.0}}))
            dirs.append(d)
        return dirs

    M = [{"id": "e", "kind": "ape_los", "statistic": "max"}]

    def test_runs_offset_by_half_a_step_have_no_ensemble(self):
        # runs that share no instant have no ensemble (A17): that one interpretation is refused by name, the campaign is not (S13.14:
        # an eclipse window moves with each dispersed orbit, so mc_fine_img's eclipse metric has none); temporal and mixed stand:
        # each run's max is 5, and the pooled max is 5
        a = ([0.0, 1.0, 2.0, 3.0], [5, 1, 1, 1])
        b = ([0.5, 1.5, 2.5, 3.5], [1, 1, 1, 5])
        x = C.interpretations(self.runs([a, b]), self.M)[0]
        self.assertIsNone(x["ensemble"])
        self.assertRegex(x["ensemble_refused"], "instant")
        self.assertEqual((x["temporal"], x["mixed"], x["runs"], x["instants"]), (5.0, 5.0, 2, 0))

    def test_runs_that_hold_other_samples_are_aligned_by_their_times_not_their_places(self):
        # run A's window holds t = 2, 3, 4 and run B's t = 3, 4, 5 (an eclipse window moves with the run). By place 2 is paired with 3
        # (the old answer, 7); by time only t = 3 and t = 4 are in both runs: at t = 3 the runs hold 1 and 8, at t = 4 they hold 9 and 2,
        # and at 50 % the ensemble takes each instant's smaller value (the 1st of 2 by the rule), 1 and 2: the worst instant is 2
        a = ([2.0, 3.0, 4.0], [7, 1, 9])
        b = ([3.0, 4.0, 5.0], [8, 2, 3])
        C.INTERP_Q["p50"] = 0.5
        try:
            x = C.interpretations(self.runs([a, b]), [{"id": "e", "kind": "ape_los", "statistic": "p50"}])[0]
        finally:
            del C.INTERP_Q["p50"]
        self.assertEqual(x["ensemble"], 2.0)
        self.assertEqual(x["instants"], 2)

    def test_runs_on_one_grid_are_as_before(self):
        a = ([0.0, 1.0, 2.0, 3.0], [5, 1, 1, 1])
        b = ([0.0, 1.0, 2.0, 3.0], [1, 1, 1, 5])
        x = C.interpretations(self.runs([a, b]), self.M)[0]
        self.assertEqual((x["temporal"], x["ensemble"], x["mixed"], x["runs"]), (5.0, 5.0, 5.0, 2))


if __name__ == "__main__":
    unittest.main()
