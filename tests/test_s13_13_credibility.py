"""S13.13, T3/A13 (docs/S13_INVENTORY.md; decision DR-vv-007, owner question 6, the developer's proposed default, unsigned):
a credibility table in the manner of NASA-STD-7009B. Each model the simulator flies is assessed on five factors
(verification, validation, input pedigree, uncertainty, robustness), each from the repository's evidence only; no
validation level above 1 without an independent referent; the overall level is the minimum factor.

The stated rule (the developer's reading of the standard's credibility assessment scale, 0 to 4):
- verification: 3 when every outside-reference row of the model (docs/references.toml) is checked and the engine agrees
  with the twin; 2 when at least one row is checked; 1 when none is but the engine agrees with the twin (results/
  engine_parity.json, the same author's second implementation); 0 otherwise.
- validation: 3 when measured data of the real system agree (VAL 1, VAL 2); 2 when an independent referent agrees within
  its bound (results/referents.json, verdict pass); 1 when only the twin agrees; 0 otherwise.
- input pedigree: 2 when every input is traceable to a source; 1 when any input is unsourced (a dispersion with no source,
  S13.4), unconfirmed (a case value marked UNCONFIRMED, a synthetic part) or unsigned (a decision record); 0 when none is
  known.
- uncertainty: 3 when an input is dispersed in a Monte Carlo campaign whose claimed percentiles all settled inside their
  bootstrap intervals (S13.10); 2 when an input is dispersed, or the model's error is a quantified term of the pointing
  budget (S13.6); 1 when only a referent measured its error; 0 otherwise.
- robustness: 3 when Morris ranks an input and the Sobol indices were flown; 2 when Morris ranks an input (S13.9); 1 when
  an input is only named as a driver of a failing run (S13.10); 0 otherwise.
- overall: the minimum of the five.

Expected values here are read from the evidence files themselves (docs/references.toml, results/referents.json,
results/engine_parity.json, matlab_sils/data/campaigns, the cases, results/stat_regression.json, results/sensitivity.json)
by the rule above, never from the tool under test.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import copy
import csv
import json
import sys
import tomllib
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

TABLE = ROOT / "results" / "CREDIBILITY.json"
PAGE = ROOT / "results" / "CREDIBILITY.md"
FACTORS = ["verification", "validation", "pedigree", "uncertainty", "robustness"]
MODELS = ["orbit_propagator", "frames_time", "atmosphere_drag", "sun_moon_srp", "magnetic_field", "attitude_dynamics",
          "magnetorquers", "reaction_wheels", "momentum_thrusters", "sensors", "estimator", "control_guidance"]
# The propagator's evidence, as the test reads it: its outside-reference rows, its referents (S13.12), its dispersions.
PROP_REFS = ["egm2008", "integrators", "orbit_propagation"]
PROP_REFERENTS = ["engine/crates/adcs-pop/tests/orekit_reference.rs::the_forces_one_at_a_time_are_orekits_to_1e_12",
                  "engine/crates/adcs-pop/tests/orekit_reference.rs::a_seven_day_orbit_follows_orekit_within_100_m_along_track"]
PROP_DISP = ["alt_km", "arg_lat_deg", "ltan_h"]
# Models no comparison of results/referents.json covers: the drag comparison fails its bound (a finding), the Sun and Moon
# are blocked (REFERENTS.md, 'Not run'), and nothing compares the sensors, the estimator or the laws.
NO_REFERENT = ["atmosphere_drag", "sun_moon_srp", "momentum_thrusters", "sensors", "estimator", "control_guidance"]


def C():
    import credibility
    return credibility


def table():
    return json.loads(TABLE.read_text())


def row(doc, mid):
    return {m["id"]: m for m in doc["models"]}[mid]


def lv(m, f):
    return m["factors"][f]["level"]


class Table(unittest.TestCase):
    """(1) A table exists listing each model with its five factors; the overall is the minimum."""

    def test_the_table_lists_each_model_with_five_factors(self):
        self.assertTrue(TABLE.exists(), "results/CREDIBILITY.json is not written")
        doc = table()
        self.assertEqual(doc["decision"], "DR-vv-007")
        ids = [m["id"] for m in doc["models"]]
        self.assertEqual(sorted(ids), sorted(MODELS))
        for m in doc["models"]:
            self.assertEqual(sorted(m["factors"]), sorted(FACTORS), m["id"])
            levels = []
            for f in FACTORS:
                x = m["factors"][f]
                if x["level"] is None:
                    self.assertTrue(x.get("refused"), f"{m['id']} {f}: a refused level names what is missing")
                else:
                    self.assertIn(x["level"], range(5), f"{m['id']} {f}")
                    self.assertTrue(x["evidence"], f"{m['id']} {f}: a level cites its evidence")
                levels.append(x["level"])
            if None in levels:
                self.assertIsNone(m["overall"]["level"], m["id"])
            else:
                self.assertEqual(m["overall"]["level"], min(levels), m["id"])
                self.assertEqual(sorted(m["overall"]["limited_by"]), sorted(f for f in FACTORS if m["factors"][f]["level"] == min(levels)))

    def test_the_page_shows_every_model(self):
        self.assertTrue(PAGE.exists(), "results/CREDIBILITY.md is not written")
        text = PAGE.read_text()
        for mid in MODELS:
            self.assertIn(f"| {mid} |", text)

    def test_the_table_is_the_evidence_of_today(self):
        doc = C().assess(C().gather())
        self.assertEqual(json.loads(json.dumps(doc)), table(), "results/CREDIBILITY.json is stale: python3 tools/credibility.py")

    def test_the_rule_is_the_designs(self):
        from design_call import call
        self.assertEqual(call("credibility::cred_overall", 3, 2, 1, 3, 2)[0], 1.0)
        self.assertEqual(call("credibility::cred_overall", 4, 4, 4, 4, 0)[0], 0.0)
        self.assertEqual(call("credibility::cred_validation", 0, 0, True)[0], 1.0)
        self.assertEqual(call("credibility::cred_validation", 0, 0, False)[0], 0.0)
        self.assertEqual(call("credibility::cred_validation", 4, 0, True)[0], 2.0)
        self.assertEqual(call("credibility::cred_validation", 0, 1, True)[0], 3.0)
        self.assertEqual(call("credibility::cred_verification", 2, 1, True)[0], 2.0)
        self.assertEqual(call("credibility::cred_verification", 2, 0, True)[0], 3.0)
        self.assertEqual(call("credibility::cred_verification", 0, 3, True)[0], 1.0)
        self.assertEqual(call("credibility::cred_pedigree", 5, 1, 0)[0], 1.0)
        self.assertEqual(call("credibility::cred_pedigree", 5, 0, 0)[0], 2.0)
        self.assertEqual(call("credibility::cred_pedigree", 0, 0, 0)[0], 0.0)
        self.assertEqual(call("credibility::cred_uncertainty", 3, False, True, False)[0], 3.0)
        self.assertEqual(call("credibility::cred_uncertainty", 0, True, True, False)[0], 2.0)
        self.assertEqual(call("credibility::cred_uncertainty", 0, False, False, True)[0], 1.0)
        self.assertEqual(call("credibility::cred_robustness", 2, 0, 1)[0], 2.0)
        self.assertEqual(call("credibility::cred_robustness", 2, 1, 0)[0], 3.0)
        self.assertEqual(call("credibility::cred_robustness", 0, 0, 1)[0], 1.0)


class NoReferent(unittest.TestCase):
    """(2) A model with no independent referent reads level 0 or 1 for validation."""

    def test_a_model_with_no_passing_referent_reads_at_most_1(self):
        ref = json.loads((ROOT / "results" / "referents.json").read_text())
        passing = {c["test"] for c in ref["comparisons"] if c["verdict"] == "pass"}
        doc = table()
        for m in doc["models"]:
            named = set(m["factors"]["validation"]["inputs"]["referents"])
            if not named & passing:
                self.assertLessEqual(lv(m, "validation"), 1, m["id"])
        for mid in NO_REFERENT:
            self.assertLessEqual(lv(row(doc, mid), "validation"), 1, mid)

    def test_drag_s_failing_comparison_lifts_nothing(self):
        ref = json.loads((ROOT / "results" / "referents.json").read_text())
        drag = [c for c in ref["comparisons"] if "cannonball_drag" in c["test"]]
        self.assertEqual(len(drag), 1)
        self.assertNotEqual(drag[0]["verdict"], "pass")        # the engine's Earth rate (S13.12, an open owner question)
        m = row(table(), "atmosphere_drag")
        self.assertEqual(lv(m, "validation"), 1)
        self.assertIn(drag[0]["test"], m["factors"]["validation"]["inputs"]["disagree"])

    def test_with_no_referent_at_all_no_model_reads_above_1(self):
        ev = C().gather()
        ev["referents"]["comparisons"] = []
        doc = C().assess(ev)
        parity = json.loads((ROOT / "results" / "engine_parity.json").read_text())
        twin = any(r.get("agree") for r in parity)
        self.assertTrue(twin)
        for m in doc["models"]:
            self.assertEqual(lv(m, "validation"), 1, m["id"])       # the twin alone: the same author's second implementation


class PropagatorReferent(unittest.TestCase):
    """(3) Removing the propagator's referent drops the overall level to the minimum factor."""

    def expected(self, with_referent, sourced):
        refs = {r["id"]: r["status"] for r in tomllib.loads((ROOT / "docs" / "references.toml").read_text())["ref"]}
        checked = sum(refs[i] == "checked" for i in PROP_REFS)
        owed = sum(refs[i] == "owed" for i in PROP_REFS)
        twin = any(r.get("agree") for r in json.loads((ROOT / "results" / "engine_parity.json").read_text()))
        ver = 3 if checked and not owed and twin else 2 if checked else 1 if twin else 0
        ref = json.loads((ROOT / "results" / "referents.json").read_text())
        agree = sum(1 for c in ref["comparisons"] if c["test"] in PROP_REFERENTS and c["verdict"] == "pass") if with_referent else 0
        val = 2 if agree else 1 if twin else 0
        camps = [json.loads(p.read_text()) for p in sorted((ROOT / "matlab_sils" / "data" / "campaigns").glob("*.json"))]
        disp = [s for c in camps for s in c["dispersions"] if s["kind"] in PROP_DISP]
        rows = {}
        for case in ("ais_3u", "ais_img_3u"):
            with open(ROOT / "matlab_sils" / "cases" / f"{case}.csv", newline="") as f:
                rows.update({r["key"]: r for r in csv.DictReader(f)})
        unconfirmed = "UNCONFIRMED" in rows["orbit.ecc"]["note"]
        ped = 2 if sourced else 1 if (any(not s.get("source") for s in disp) or unconfirmed) else 2
        conv = json.loads((ROOT / "results" / "stat_regression.json").read_text())["convergence"]
        mc = {c["id"] for c in camps if c["type"] == "montecarlo" and any(s["kind"] in PROP_DISP for s in c["dispersions"])}
        settled = [r["settled_from"] > 0 for r in conv if r["campaign"] in mc]
        unc = 3 if (disp and settled and all(settled)) else 2 if disp else 0
        sens = json.loads((ROOT / "results" / "sensitivity.json").read_text())["studies"]
        ranked = sum(1 for s in sens for mm in s["morris"]["metrics"].values()
                     for k, x in zip(s["factors"], mm["mu_star"]) if k in PROP_DISP and x and x > 0)
        sobol = any(s["sobol"].get("flown") for s in sens)
        rob = 3 if ranked and sobol else 2 if ranked else 0
        return {"verification": ver, "validation": val, "pedigree": ped, "uncertainty": unc, "robustness": rob}

    def check(self, ev, sourced):
        before = row(C().assess(ev), "orbit_propagator")
        e = self.expected(True, sourced)
        self.assertEqual({f: lv(before, f) for f in FACTORS}, e)
        self.assertEqual(before["overall"]["level"], min(e.values()))
        cut = copy.deepcopy(ev)
        cut["referents"]["comparisons"] = [c for c in cut["referents"]["comparisons"] if c["test"] not in PROP_REFERENTS]
        after = row(C().assess(cut), "orbit_propagator")
        e2 = self.expected(False, sourced)
        self.assertEqual({f: lv(after, f) for f in FACTORS}, e2)
        self.assertEqual(lv(after, "validation"), 1)
        self.assertEqual(after["overall"]["level"], min(e2.values()))
        self.assertIn("validation", after["overall"]["limited_by"])
        return before["overall"]["level"], after["overall"]["level"]

    def test_as_the_repository_stands(self):
        b, a = self.check(C().gather(), sourced=False)
        self.assertEqual((b, a), (1, 1))          # pedigree holds it at 1 already: the dispersions are unsourced (S13.4)

    def test_with_every_input_sourced_the_referent_is_what_holds_it_up(self):
        ev = C().gather()
        for c in ev["campaigns"].values():
            for s in c["dispersions"]:
                s["source"] = "a source, for the test"
        for rows in ev["cases"].values():
            for r in rows.values():
                r["note"] = "a source, for the test"
        for d in ev["decisions"].values():
            d["signature"] = {"by": "a person, for the test"}
        b, a = self.check(ev, sourced=True)
        self.assertEqual((b, a), (2, 1))


if __name__ == "__main__":
    unittest.main()
