"""S13.10, Y6 (docs/S13_INVENTORY.md; decision DR-design-006, owner question 8, the developer's proposed default, unsigned):
the design loop's robustness node checks that a move helped, keeps to the mass budget, classes a gross miss apart from
an authority shortfall, and keeps the previous pass's failing runs.

Referents (none from the code under test): the inventory's own numbers (a pass rate that falls from 92 to 83 % after
the move; a move that takes the mass to 2.32 kg against a budget of 2.0 kg; a 10 deg APE miss), the design's stated
capture angle (fsw_param_capture_deg, read from the design's stated values), and the file system.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import pipeline_base as B          # noqa: E402
import pipeline_verify as V        # noqa: E402
from design_call import call       # noqa: E402

STATED = json.loads((ROOT / "matlab_sils" / "data" / "stated.json").read_text())["value"]
NAN = float("nan")


class Rules(unittest.TestCase):
    """The three rules as methods of the design (design/looprules.pc, revision S13.10)."""

    def test_a_move_after_which_the_pass_rate_falls_did_not_help(self):
        helped = lambda a, b: call("looprules::loop_robust_helped", a, b)[0]
        self.assertEqual(helped(0.92, 0.83), 0.0, "92 % to 83 %: undone")
        self.assertEqual(helped(0.92, 0.92), 0.0, "no gain is no help")
        self.assertEqual(helped(0.83, 0.92), 1.0)
        self.assertEqual(helped(NAN, 0.92), 0.0, "no rate before: nothing shows it helped")

    def test_a_move_that_breaks_the_mass_budget_is_blocked(self):
        over = lambda m, lim: call("looprules::loop_robust_budget", m, lim)[0]
        self.assertEqual(over(2.32, 2.0), 1.0)
        self.assertEqual(over(1.9, 2.0), 0.0)
        self.assertEqual(over(2.0, 2.0), 0.0, "at the limit is within it")
        self.assertEqual(over(2.32, NAN), 0.0, "no stated limit: nothing to break")
        self.assertEqual(over(NAN, 2.0), 1.0, "a mass that is no number cannot be shown within the limit")

    def test_a_miss_beyond_the_boundary_is_gross(self):
        gross = lambda v, b: call("looprules::loop_robust_gross", v, b)[0]
        self.assertEqual(gross(10.0, 3.0), 1.0, "a 10 deg APE miss is gross")
        self.assertEqual(gross(0.0708, 3.0), 0.0)
        self.assertEqual(gross(NAN, 3.0), 1.0, "a run that gave no value is no authority shortfall")
        self.assertEqual(gross(10.0, NAN), 0.0, "no stated boundary: not classed gross")


def fail(i, values, req, unit="deg"):
    return {"id": i, "unit": unit, "req": req, "values": values, "pass_rate": sum(1 for v in values if v is not None and v <= req) / len(values), "pass": False}


class Gross(unittest.TestCase):
    """A performance failure whose every failing run lies beyond the fine loop's capture angle is not an authority shortfall."""

    def test_the_boundary_is_the_design_capture_angle(self):
        self.assertEqual(STATED["fsw_param_capture_deg"], 3.0)
        self.assertEqual(V.gross_boundary("fine"), STATED["fsw_param_capture_deg"])
        self.assertIsNone(V.gross_boundary("coarse"), "the coarse class states no boundary: refused by name, not invented")

    def test_every_failing_run_gross_blocks_the_authority_move(self):
        knobs = {"scale": {"fmr": 1.0}}
        k, ch, bl = V.node_robust({"selected": "rw_fmr", "class": "fine"}, [fail("ape_los_p9973", [0.005, 10.0, 12.0], 0.01)], knobs, {})
        self.assertEqual(ch, [])
        self.assertEqual(k["scale"]["fmr"], 1.0)
        self.assertTrue(any("gross" in b for b in bl), bl)

    def test_a_marginal_failure_still_raises_authority_and_the_gross_runs_are_named(self):
        k, ch, bl = V.node_robust({"selected": "rw_fmr", "class": "fine"}, [fail("ape_los_p9973", [0.005, 0.02, 10.0], 0.01)], {"scale": {"fmr": 1.0}}, {})
        self.assertEqual(k["scale"]["fmr"], B.UP)
        self.assertTrue(any("1 gross" in c for c in ch), ch)

    def test_the_coarse_class_says_its_failures_are_not_classed(self):
        k, ch, bl = V.node_robust({"selected": "mtq", "class": "coarse"}, [fail("ape_los_last_orbit", [5.0, 177.0], 10.0)], {"scale": {"mtqp": 1.0}}, {})
        self.assertEqual(k["scale"]["mtqp"], B.UP)
        self.assertTrue(any("no gross boundary" in c for c in ch), ch)


class Budget(unittest.TestCase):
    """DR-design-006: a robustness move that breaks the mass budget is blocked and the family is reported infeasible."""

    def sel(self):
        return {"selected": "rw_fmr", "class": "fine", "demand": {"req": {"mass": 2.0}},
                "families": {"rw_fmr": {"feasible": True, "gaps": []}}}

    def test_a_move_over_the_budget_is_blocked_and_the_family_infeasible(self):
        sized = []
        size = lambda kn: sized.append(json.loads(json.dumps(kn))) or {"families": {"rw_fmr": {"mass_kg": 2.32}}}
        sel = self.sel()
        k, ch, bl = V.node_robust(sel, [fail("ape_los_p9973", [0.005, 0.02], 0.01)], {"scale": {"fmr": 1.0}}, {}, size=size)
        self.assertEqual(sized[0]["scale"]["fmr"], B.UP, "the proposed knobs are sized")
        self.assertEqual(ch, [])
        self.assertEqual(k["scale"]["fmr"], 1.0, "the move is undone")
        self.assertTrue(any("2.32" in b and "DR-design-006" in b for b in bl), bl)
        self.assertFalse(sel["families"]["rw_fmr"]["feasible"])
        self.assertTrue(any("robustness" in g and "mass" in g for g in sel["families"]["rw_fmr"]["gaps"]))

    def test_a_move_within_the_budget_stands(self):
        sel = self.sel()
        k, ch, bl = V.node_robust(sel, [fail("ape_los_p9973", [0.005, 0.02], 0.01)], {"scale": {"fmr": 1.0}}, {},
                                  size=lambda kn: {"families": {"rw_fmr": {"mass_kg": 1.9}}})
        self.assertEqual(k["scale"]["fmr"], B.UP)
        self.assertTrue(sel["families"]["rw_fmr"]["feasible"])


class DidItHelp(unittest.TestCase):
    """A move after which the pass rate falls (92 to 83 %) is undone and its lever closed."""

    def moved(self):
        h = {}
        k, ch, bl = V.node_robust({"selected": "rw_fmr", "class": "fine"}, [fail("ape_los_p9973", [0.005] * 92 + [0.02] * 8, 0.01)],
                                  {"scale": {"fmr": 1.0}}, h)
        self.assertEqual(k["scale"]["fmr"], B.UP)
        self.assertIn("_robust_last", h)
        return k, h

    def test_a_move_that_lowered_the_pass_rate_is_undone_and_its_lever_closed(self):
        k, h = self.moved()
        after = [fail("ape_los_p9973", [0.005] * 83 + [0.02] * 17, 0.01)]
        k2, undone = V.node_robust_check({"selected": "rw_fmr"}, after, k, h)
        self.assertEqual(k2["scale"]["fmr"], 1.0)
        self.assertTrue(h.get("_robust_closed.scale.fmr"))
        self.assertNotIn("_robust_last", h)
        self.assertTrue(undone and "92 %" in undone[0] and "83 %" in undone[0], undone)
        # the closed lever is not moved again: the same failure is blocked
        k3, ch, bl = V.node_robust({"selected": "rw_fmr", "class": "fine"}, [fail("ape_los_p9973", [0.005] * 92 + [0.02] * 8, 0.01)], k2, h)
        self.assertEqual(ch, [])
        self.assertEqual(k3["scale"]["fmr"], 1.0)
        self.assertTrue(any("closed" in b for b in bl), bl)

    def test_a_move_that_raised_the_pass_rate_is_kept(self):
        k, h = self.moved()
        k2, undone = V.node_robust_check({"selected": "rw_fmr"}, [fail("ape_los_p9973", [0.005] * 97 + [0.02] * 3, 0.01)], k, h)
        self.assertEqual(undone, [])
        self.assertEqual(k2["scale"]["fmr"], B.UP)

    def test_a_requirement_that_now_passes_counts_as_helped(self):
        k, h = self.moved()
        k2, undone = V.node_robust_check({"selected": "rw_fmr"}, [], k, h)
        self.assertEqual(undone, [])


class FailingRunsKept(unittest.TestCase):
    """The previous pass's Monte Carlo is set aside, its failing runs kept, before the next pass flies."""

    def test_the_previous_pass_failing_runs_still_exist(self):
        with tempfile.TemporaryDirectory() as t:
            base = Path(t) / "mc"
            for k in (1, 2, 3):
                (base / f"run_{k:04d}").mkdir(parents=True)
                (base / f"run_{k:04d}" / "manifest.json").write_text("{}")
            per = [{"k": 1, "metrics": [{"id": "a", "pass": 1}]}, {"k": 2, "metrics": [{"id": "a", "pass": 0}]},
                   {"k": 3, "metrics": [{"id": "a", "pass": 1}]}]
            (base / "summary.json").write_text(json.dumps({"per_run": per}))
            kept = V.keep_previous_pass(base)
            self.assertEqual(kept, Path(t) / "mc_pass_1")
            self.assertFalse(base.exists())
            self.assertTrue((kept / "summary.json").exists())
            self.assertTrue((kept / "run_0002" / "manifest.json").exists(), "the failing run is kept")
            self.assertTrue((kept / "run_0001").exists(), "run 1 is kept as the provenance")
            self.assertFalse((kept / "run_0003").exists(), "a passing run is not")
            base.mkdir()
            (base / "summary.json").write_text(json.dumps({"per_run": []}))
            self.assertEqual(V.keep_previous_pass(base), Path(t) / "mc_pass_2")
            self.assertTrue((Path(t) / "mc_pass_1" / "run_0002").exists())

    def test_nothing_to_keep_when_there_was_no_pass(self):
        with tempfile.TemporaryDirectory() as t:
            self.assertIsNone(V.keep_previous_pass(Path(t) / "mc"))


if __name__ == "__main__":
    unittest.main()
