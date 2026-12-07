"""S13.16: the owner's answers of 7 Dec 2026 to S13's questions, applied.

Referents (none from the code under test): the owner's own statements (20 % of the summed parts' mass; DR-design-006's 3 deg
confirmed; the 5 % SILS-vs-OILS rule confirmed), the closed form of a rotation's rate (a rotation about a known axis by a known
rate over a known time), and the file system.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import sys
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


if __name__ == "__main__":
    unittest.main()
