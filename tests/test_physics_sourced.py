"""Every relation of spec/plan/physics.toml against a source (docs/S12_INVENTORY.md item PV, DR-vv-006).

Each of the 39 relations is exactly one of
  sourced  a fixture whose provenance is not 'interpreter' (the 'outside' ones of tools/carry_over.py) and that names
           its source and where in it (a section, an equation, or 'from memory, unverified'), from the seed content's
           rows (spec/plan/seed_content.toml) or tests/data/physics_sourced.toml;
  unused   no row of the design uses it (the registry's used_by is empty), so it is not sourced (owner decision 17);
  owed     with a reason: no source of its own exists.
A relation marked 'unused' that a row uses, an 'owed' without a reason, and a fixture with provenance 'interpreter' fail.
The fixtures themselves are run through the interpreter by tools/pcode.py fixtures.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import pathlib
import tomllib
import unittest

import _path  # puts tools/ on the import path
import from_design

_ = _path
ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCED = ROOT / "tests" / "data" / "physics_sourced.toml"
OUTSIDE = {"independent-derivation", "published-source", "independent-tool", "physical-bound"}


def status():
    """(registry, {relation: [fixtures]}, {relation: (state, why)}) for the registry's 39; state is sourced, unused, owed, none or unused-but-used."""
    reg = tomllib.loads(from_design.text("spec/plan/physics.toml"))["function"]
    rows = tomllib.loads(from_design.text("spec/plan/seed_content.toml"))["row"]
    own = tomllib.loads(SOURCED.read_text()) if SOURCED.is_file() else {}
    fx = {}
    for r in rows:
        for f in r.get("fixture", []):
            if "physics" in r:
                fx.setdefault(r["physics"], []).append({"provenance": f.get("provenance", ""), "source": f.get("source", ""),
                                                        "where": f.get("where") or f.get("note", "")})
    for f in own.get("fixture", []):
        fx.setdefault(f["relation"], []).append({"provenance": f.get("provenance", ""), "source": f.get("source", ""), "where": f.get("where", "")})
    marks = {m["relation"]: m for m in own.get("mark", [])}
    out = {}
    for f in reg:
        k = f"{f['module']}::{f['name']}"
        good = [x for x in fx.get(k, []) if x["provenance"] in OUTSIDE and x["source"] and x["where"]]
        m = marks.get(k)
        if good:
            out[k] = ("sourced", "")
        elif m and m.get("status") == "unused":
            out[k] = ("unused" if not f["used_by"] else "unused-but-used", m.get("why", ""))
        elif m and m.get("status") == "owed" and m.get("why", "").strip():
            out[k] = ("owed", m["why"])
        else:
            out[k] = ("none", "")
    return reg, fx, out


class PhysicsSourced(unittest.TestCase):
    def test_every_relation_is_sourced_unused_or_owed(self):
        _, _, st = status()
        bad = sorted(k for k, (s, _) in st.items() if s in ("none", "unused-but-used"))
        self.assertEqual(len(st), 39)
        self.assertEqual(bad, [], f"{len(bad)} of {len(st)} relations are neither sourced, unused nor owed with a reason")

    def test_unused_means_no_row_uses_it(self):
        reg, _, st = status()
        unused = {f"{f['module']}::{f['name']}" for f in reg if not f["used_by"]}
        marked = {k for k, (s, _) in st.items() if s == "unused"}
        self.assertEqual(unused, marked, "the relations no row uses are exactly those marked unused")
        self.assertEqual(len(unused), 8)

    def test_no_fixture_is_the_interpreters(self):
        _, fx, _ = status()
        for k, xs in fx.items():
            for x in xs:
                self.assertNotEqual(x["provenance"], "interpreter", k)
                self.assertIn(x["provenance"], OUTSIDE, k)
                self.assertTrue(x["source"] and x["where"], f"{k}: a fixture names its source and where in it")


if __name__ == "__main__":
    unittest.main()
