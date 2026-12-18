"""S13.16: the owner's answers of 7 Dec 2026 to S13's questions, applied.

Referents (none from the code under test): the owner's own statements (20 % of the summed parts' mass; DR-design-006's 3 deg
confirmed; the 5 % SILS-vs-OILS rule confirmed), the closed form of a rotation's rate (a rotation about a known axis by a known
rate over a known time), and the file system.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import shutil
import subprocess
import sys
import tomllib
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import pipeline  # noqa: E402


class RefusalEndsTheLoop(unittest.TestCase):
    """Item 5: a node that refuses by name inside the converge loop ends the loop as blocked, and the store stays consistent."""

    TEXT = "size c: fluid ring S (spare ...): no feasible pump design"

    def fly(self, tmp, refuse_at):
        calls = []

        def size(case, it, knobs):
            if it == refuse_at:
                raise SystemExit(self.TEXT)
            d = Path(tmp) / case / f"iter_{it}" / "sized"
            (d / "products").mkdir(parents=True, exist_ok=True)
            (d / "products" / f"SZ-{case}-rw.json").write_text(json.dumps({"fill": []}))
            return d, {"class": "fine", "demand": {"k_h": 1.0}}

        def sel(case, res, sizing, modes, families):
            return {"selected": "rw", "status": "feasible", "families": {"rw": {"feasible": True, "gaps": [], "budget": {}}}}

        def converge(*a, **k):
            return {"scale": {"x": 1.0}}, set(), ["raise authority"], []

        def stub(name):
            return lambda *a, **k: calls.append(name)

        patches = {
            "PIPE": Path(tmp), "node_size": size, "node_matrix": lambda *a, **k: [], "node_assess": lambda *a, **k: {},
            "node_select": sel, "node_converge": converge, "node_faults": lambda *a, **k: calls.append("faults") or {},
            "select_pick": lambda *a, **k: {"fault_policy": "gap"},
            "node_redundancy": lambda sel, knobs: (knobs, []), "node_dispatch": lambda *a, **k: {},
            "node_mc": lambda *a, **k: None, "node_family_missions": stub("missions"), "node_certify": stub("certify"),
            "node_soft_oils": lambda *a, **k: None, "ledger": stub("ledger"),
        }
        args = types.SimpleNamespace(max_iter=30, seeds="1", jobs=1, mc_runs=0, no_oils=True)
        with mock.patch.multiple(pipeline, **patches):
            pipeline.run_case("c", args, [], [], "b")
        return calls

    def test_a_refusal_in_a_later_iteration_blocks_and_writes_the_store(self):
        with tempfile.TemporaryDirectory() as tmp:
            calls = self.fly(tmp, refuse_at=3)
            state = Path(tmp) / "c"
            sel = json.loads((state / "selection.json").read_text())
            log = json.loads((state / "loop.json").read_text())
            self.assertEqual([e["iteration"] for e in log], [1, 2], "the iterations it has")
            self.assertFalse(sel["converged"])
            self.assertIn(self.TEXT, sel["refusal"], "the refusal's text kept")
            self.assertTrue(any(self.TEXT in b for b in log[-1]["blocked"]))
            self.assertEqual(sel["iterations"], 2)
            self.assertIn("faults", calls, "the rest of the pipeline steps that can run")
            self.assertIn("ledger", calls)

    def test_a_refusal_at_the_first_sizing_still_leaves_the_store_as_it_was(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(SystemExit):
                self.fly(tmp, refuse_at=1)
            self.assertFalse((Path(tmp) / "c" / "selection.json").exists())


class DecisionRecords(unittest.TestCase):
    def test_solution_families_only_is_the_owners(self):
        d = tomllib.loads((ROOT / "design" / "decisions" / "DR-design-001.toml").read_text(encoding="utf-8"))
        self.assertIn("stated by the owner in session, 7 Dec 2026", d["owner_statement"])
        self.assertIn("solution families only", d["owner_statement"])
        self.assertEqual(d["signature"], {})

    """Items 1-3: the owner's statements of 7 Dec 2026 are in the records and the docs, stated as the owner's in session."""

    WHEN = "stated by the owner in session, 7 Dec 2026"

    def rec(self, n):
        return tomllib.loads((ROOT / "design" / "decisions" / f"{n}.toml").read_text(encoding="utf-8"))

    def test_the_gross_boundary_is_the_owners(self):
        d = self.rec("DR-design-006")
        self.assertEqual(d["status"], "owner-stated")
        self.assertIn(self.WHEN, d["owner_statement"])
        self.assertIn("3 deg", d["owner_statement"])
        self.assertEqual(d["signature"], {}, "a statement in session is not a signature")

    def test_the_electronics_allowance_is_the_owners_and_the_peak_power_is_still_a_proposal(self):
        d = self.rec("DR-design-007")
        self.assertIn(self.WHEN, d["owner_statement"])
        self.assertIn("20 %", d["choice"])
        self.assertEqual(d["status"], "proposed", "(b) req.ppk was not answered")
        self.assertIn("req.ppk", d["owner_statement"])

    def test_the_five_percent_rule_is_recorded_as_confirmed(self):
        text = (ROOT / "docs" / "TEST_BENCH_PLAN.md").read_text(encoding="utf-8")
        self.assertRegex(text, r"5 % SILS-vs-soft-OILS rule[^\n]*" + self.WHEN)


class MassIsAHardLimitInTheLoop(unittest.TestCase):
    """Item 7: a lever whose resulting family mass would exceed the case's mass limit is not taken; the loop names it "blocked by
    mass" and tries the next lever. Referents: the numbers of the finding (ais_3u's mtq_fmr at 14.8 kg against req.mass 1.6 kg)
    and arithmetic written here; the sizing is a stand-in (mass by knob)."""

    MODES = [{"id": "nadir_pointing", "objective": "ape_los_p9973",
              "options": [{"id": "mtq", "actuator": "mtq", "family": "mtq"},
                          {"id": "fmr+mtq", "actuator": "fmr", "dump": "mtq", "family": "fmr"}]}]

    @staticmethod
    def res(option, failing, slot="pointing"):
        import pipeline_base as B
        return {"mode": "nadir_pointing", "option": option, "alg": None, "slot": slot, "feasible": False,
                "failing": {m: B.cls(m) for m in failing}, "violation": {m: 1.0 for m in failing}, "objective": 5.0,
                "objective_id": "ape_los_p9973", "objective_req": 10.0}

    @staticmethod
    def size(per_lambda=14.8):
        """a stand-in sizing: 1.5 kg; the pump's copper (lambda above 0.1) takes the fluid family to 14.8 kg; a star tracker adds 0.05."""
        def f(k):
            fmr = 1.5 if k.get("fmr_lambda", 0.1) <= 0.1 else per_lambda
            return {"families": {"mtq_fmr": {"mass_kg": fmr + (0.05 if k.get("star_tracker") else 0.0)}, "mtq": {"mass_kg": 0.9}}}
        return f

    def converge(self, results, knobs, limit, sel_extra=None):
        import pipeline_design as D
        sel = {"demand": {"req": {"mass": limit}}, "families": {}}
        return D.node_converge("ais_3u", results, knobs, set(), {}, False, self.MODES, sel, size=self.size())

    def test_the_predicate_blocks_a_raise_that_ends_over_the_limit_only(self):
        from design_call import call
        over = lambda b, a, lim: call("looprules::loop_lever_over_mass", b, a, lim)[0]
        self.assertEqual(over(1.5, 14.8, 1.6), 1.0)
        self.assertEqual(over(1.5, 1.55, 1.6), 0.0)
        self.assertEqual(over(1.7, 1.9, 1.6), 1.0, "a family already over is not raised further")
        self.assertEqual(over(1.9, 1.7, 1.6), 0.0, "a lever that lowers the mass is never blocked")
        self.assertEqual(over(1.5, 14.8, float("nan")), 0.0, "no stated limit: nothing to break")
        self.assertEqual(over(1.5, float("nan"), 1.6), 1.0, "a mass that is no number against a stated limit")

    def test_a_pump_lever_over_the_limit_is_blocked_by_mass_and_the_next_lever_is_tried(self):
        r = {("nadir_pointing", "fmr+mtq"): self.res("fmr+mtq", ["power_mean"]),
             ("nadir_pointing", "mtq"): self.res("mtq", ["ake_los_p9973"], slot="mtq_pointing")}
        k, v, ch, bl = self.converge(r, {"fmr_lambda": 0.1}, 1.6)
        self.assertEqual(k["fmr_lambda"], 0.1, "the pump's copper is not raised: 14.8 kg against 1.6")
        self.assertTrue(any(b.startswith("blocked by mass") and "14.8" in b and "1.6" in b for b in bl), bl)
        self.assertTrue(k.get("star_tracker"), "the next lever is tried and stands (1.55 kg)")
        self.assertTrue(any("star tracker" in c for c in ch), ch)

    def test_a_lever_within_the_limit_stands(self):
        r = {("nadir_pointing", "fmr+mtq"): self.res("fmr+mtq", ["power_mean"])}
        k, v, ch, bl = self.converge(r, {"fmr_lambda": 0.1}, 20.0)
        self.assertAlmostEqual(k["fmr_lambda"], 0.3)
        self.assertFalse([b for b in bl if b.startswith("blocked by mass")])

    def test_only_blocked_levers_left_ends_with_the_gaps_named(self):
        r = {("nadir_pointing", "fmr+mtq"): self.res("fmr+mtq", ["power_mean"])}
        k, v, ch, bl = self.converge(r, {"fmr_lambda": 0.1}, 1.6)
        self.assertEqual(ch, [], "nothing taken: the loop ends")
        self.assertTrue(any(b.startswith("blocked by mass") for b in bl), "and says why, never silently")

    def test_the_spare_ring_over_the_limit_is_blocked_by_mass_too(self):
        import pipeline_design as D
        sel = {"selected": "mtq_fmr", "demand": {"req": {"mass": 1.6}},
               "families": {"mtq_fmr": {"fault_gaps": ["fault: rotor_fail: ape_los_p9973"], "gaps": []}}}
        size = lambda k: {"families": {"mtq_fmr": {"mass_kg": 14.8 if k.get("fmr_spare") else 1.5}}}
        k, ch = D.node_redundancy(sel, {"scale": {}}, size=size)
        self.assertFalse(k.get("fmr_spare"))
        self.assertEqual(ch, [])
        self.assertTrue(any(g.startswith("blocked by mass") for g in sel["families"]["mtq_fmr"]["gaps"]), sel)


class MatlabTwinEarthRate(unittest.TestCase):
    """Item 4: the twin's generated earth_rate_from is the exact rotation too (Octave, against Rodrigues' formula)."""

    @unittest.skipUnless(shutil.which("octave"), "octave is not installed")
    def test_the_twin_reads_the_rate_of_a_uniform_turn_exactly(self):
        code = ("addpath('%s'); w0 = 7.292115e-5; d = 15; n = [1;2;2]/3; K = [0 -n(3) n(2); n(3) 0 -n(1); -n(2) n(1) 0];"
                "R = @(t) eye(3) + sin(w0*t)*K + (1-cos(w0*t))*K*K; w = asils.models.earthframes.earth_rate_from(R(1234.5+d), R(1234.5-d), d);"
                "printf('%%.17g\\n', (w(:) - w0*n)/w0);") % (ROOT / "matlab_sils")
        r = subprocess.run(["octave", "--no-gui", "--quiet", "--eval", code], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        for x in r.stdout.split():
            self.assertLess(abs(float(x)), 1e-12, r.stdout)


if __name__ == "__main__":
    unittest.main()
