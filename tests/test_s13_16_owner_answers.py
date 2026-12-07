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
