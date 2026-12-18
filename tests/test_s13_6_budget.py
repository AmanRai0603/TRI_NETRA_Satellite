"""S13.6, the pointing budget (docs/S13_INVENTORY.md A4 and D2's code; DR-pnt-001, DR-pnt-002). Each test was written to
fail first.

A4: the budget's terms carry an error class and add by ECSS-E-HB-60-10A's rule (biases linearly, random terms in quadrature,
periodic terms at their peak, the three summed), not all in quadrature; the flown term comes from the scenario's Monte Carlo
campaign when one flew it, not from one run. D2: a stated req.rpe and window give an RPE row; an allocation nobody states
(the payload's alignment, the thermal distortion, the RPE and its window, a rotor's imbalance) is named, never guessed.

Every expected value is worked by hand here (sums and roots of the stated numbers, 3-4-5), or is a number this file
states; none comes from the code under test. The design's relations are read from the regression copy and run in the
interpreter; what needs NaN or a case and a product goes through the engine (`adcs results budget`).
Copyright (c) 2026 Agastya. All rights reserved."""
import csv
import io
import json
import math
import os
import pathlib
import shutil
import sqlite3
import tempfile
import unittest
from unittest import mock

from _path import ROOT
import pcode
import pointing_budget as B

DB = ROOT / "tests" / "regression" / "design.tndb"
BIAS, RANDOM, PERIODIC = 0, 1, 2                    # pntbudget's ErrorClass, in its order
CLOSES, OPEN, INCOMPLETE = 1, 2, 0                  # pntbudget's BudgetVerdict, in its order (incomplete, closes, open)
NT = 8                                              # pntbudget's PB_NT, the most terms a combination takes
HAVE_ENGINE = B.ENGINE.is_file() and os.access(B.ENGINE, os.X_OK)


def node_source(node):
    with sqlite3.connect(f"file:{DB}?mode=ro", uri=True) as c:
        content = json.loads(c.execute("SELECT content FROM design_node WHERE id = ?", (node,)).fetchone()[0])
    return [v for s, f, v, _o in content["body"]["content"] if (s, f) == ("code", "pseudocode")][-1]


class Design(unittest.TestCase):
    """The relations of pnt as the regression copy states them, run in the interpreter."""
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        cls.budget = pathlib.Path(cls.dir.name) / "pntbudget.pc"
        cls.budget.write_text(node_source("l3_pnt_row_09"))
        cls.total = pathlib.Path(cls.dir.name) / "gp5.pc"
        cls.total.write_text(node_source("gp_5"))

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def combine(self, terms):
        e = [v for v, _ in terms] + [0.0] * (NT - len(terms))
        k = [c for _, c in terms] + [BIAS] * (NT - len(terms))
        return pcode.cli("run", self.budget, "--fn", "pointing_combine", "--args", json.dumps([len(terms), e, k]))[0]


class A4Classes(Design):
    def test_biases_add_linearly_and_the_random_term_in_quadrature(self):
        # the inventory's referent: biases 0.004 and 0.003 deg with a random 0.002 deg total 0.004 + 0.003 + 0.002 = 0.009 deg;
        # every term in quadrature would give sqrt(16 + 9 + 4) e-3 = 0.00539 deg
        self.assertAlmostEqual(self.combine([(0.004, BIAS), (0.003, BIAS), (0.002, RANDOM)]), 0.009, places=15)

    def test_random_terms_alone_add_in_quadrature(self):
        # 3-4-5
        self.assertAlmostEqual(self.combine([(0.003, RANDOM), (0.004, RANDOM)]), 0.005, places=15)

    def test_periodic_terms_add_at_their_peak_beside_the_root_sum_square_of_the_random(self):
        # 0.001 + 0.002 (peaks, linear) + sqrt(0.003^2 + 0.004^2) = 0.003 + 0.005 = 0.008
        got = self.combine([(0.001, PERIODIC), (0.003, RANDOM), (0.002, PERIODIC), (0.004, RANDOM)])
        self.assertAlmostEqual(got, 0.008, places=15)

    def test_no_term_is_zero(self):
        self.assertEqual(self.combine([]), 0.0)

    def test_the_budget_adds_the_alignment_and_thermal_linearly_to_the_flown_term(self):
        # flown APE 0.002 (random), alignment 0.004 (bias), thermal 0.003 (periodic), jitter 0.0005 (periodic):
        # 0.002 + 0.004 + 0.003 + 0.0005 = 0.0095 deg; the room req.ape 0.01 leaves for alignment and thermal together is
        # 0.01 - 0.002 - 0.0005 = 0.0075 deg (the two add linearly, so the room is a difference, not a quadrature)
        total, room, verdict = pcode.cli("run", self.budget, "--fn", "pointing_budget", "--args", json.dumps([0.002, 0.004, 0.003, 0.0005, 0.01]))
        self.assertAlmostEqual(total, 0.0095, places=15)
        self.assertAlmostEqual(room, 0.0075, places=15)
        self.assertEqual(verdict, CLOSES)

    def test_a_budget_that_closed_only_by_root_sum_squaring_its_biases_does_not_close(self):
        # the same terms against 0.009 deg: linear 0.0095 > 0.009 (in quadrature they were 0.00541 and closed)
        total, room, verdict = pcode.cli("run", self.budget, "--fn", "pointing_budget", "--args", json.dumps([0.002, 0.004, 0.003, 0.0005, 0.009]))
        self.assertEqual(verdict, OPEN)
        self.assertAlmostEqual(room, 0.0065, places=15)

    def test_no_room_is_negative(self):
        # flown 0.012 against 0.01: no room, 0 (not -0.002)
        _t, room, _v = pcode.cli("run", self.budget, "--fn", "pointing_budget", "--args", json.dumps([0.012, 0.0, 0.0, 0.0, 0.01]))
        self.assertEqual(room, 0.0)

    def test_gp_5_adds_knowledge_and_control_in_quadrature_and_the_rest_linearly(self):
        # gp_0 knowledge 0.003 and gp_1 control 0.004 rad (random: the flown loop, sqrt = 0.005), gp_2 alignment 0.002 (bias),
        # gp_3 thermal 0.0015 and gp_4 jitter 0.0005 (periodic): 0.005 + 0.002 + 0.0015 + 0.0005 = 0.009 rad
        # (the root sum square of all five, 1.0.0's rule, gives sqrt(31.5e-6) = 0.005612)
        got = pcode.cli("run", self.total, "--fn", "gp_5", "--args", json.dumps([[0.003, 0.004, 0.002, 0.0015, 0.0005]]))[0]
        self.assertAlmostEqual(got, 0.009, places=15)


class D2Rpe(Design):
    def rpe(self, rpe, req, window):
        return pcode.cli("run", self.budget, "--fn", "pointing_rpe", "--args", json.dumps([rpe, req, window]))[0]

    def test_a_stated_rpe_and_window_give_a_verdict(self):
        self.assertEqual(self.rpe(0.002, 0.003, 10.0), CLOSES)
        self.assertEqual(self.rpe(0.003, 0.003, 10.0), CLOSES, "at the requirement is within it")
        self.assertEqual(self.rpe(0.004, 0.003, 10.0), OPEN)


# ------------------------------------------------------------------ the engine's budget of a run, and the tool

@unittest.skipUnless(HAVE_ENGINE, "the engine is not built (engine/target/release/adcs)")
class Engine(unittest.TestCase):
    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp(prefix="s13_6_budget_"))
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def row(self, case, product="TRN-P-3U-IMG", alignment=None, metrics=None, extra_rows=(), flown=None):
        """The budget of a run of case ais_img_3u, whose rows req.ape, pointing.et and req.rpe are as `case` states them (None:
        blank) and with `extra_rows` (key, value) added, on a copy of `product` named P that states `alignment` [rad] (None:
        none), with the flown metrics given."""
        root = self.tmp / "root"
        shutil.rmtree(root, ignore_errors=True)
        (root / "cases").mkdir(parents=True)
        (root / "data" / "products").mkdir(parents=True)
        rows = list(csv.reader(io.StringIO((ROOT / "matlab_sils" / "cases" / "ais_img_3u.csv").read_text(encoding="utf-8"))))
        for r in rows:
            if len(r) > 4 and r[1] in ("req.ape", "pointing.et", "req.rpe"):
                r[4] = "" if case.get(r[1]) is None else repr(case[r[1]])
        for k, v in extra_rows:
            rows.append(["meta" if k.startswith("meta.") else "req", k, k, "", v, "", "", "", ""])
        out = io.StringIO()
        csv.writer(out, lineterminator="\n").writerows(rows)
        (root / "cases" / "ais_img_3u.csv").write_text(out.getvalue(), encoding="utf-8")
        p = json.loads((ROOT / "matlab_sils" / "data" / "products" / f"{product}.json").read_text(encoding="utf-8"))
        p["id"] = "P"
        if alignment is not None:
            p["payload_alignment_rad"] = alignment
        (root / "data" / "products" / "P.json").write_text(json.dumps(p), encoding="utf-8")
        # the product's parts and the stated constants, which reading its rotors' imbalances takes
        shutil.copytree(ROOT / "matlab_sils" / "data" / "parts", root / "data" / "parts")
        shutil.copy(ROOT / "matlab_sils" / "data" / "stated.json", root / "data" / "stated.json")
        run = self.tmp / "run"
        shutil.rmtree(run, ignore_errors=True)
        run.mkdir()
        m = metrics if metrics is not None else {"ape_los_p9973": 0.006, "ake_los_p9973": 0.002, "budget_jitter": 3.6}
        (run / "manifest.json").write_text(json.dumps({"scenario": "x", "case": "ais_img_3u", "product": "P",
                                                       "metrics": [{"id": k, "value": v} for k, v in m.items()]}), encoding="utf-8")
        with mock.patch.dict(os.environ, {"ADCS_ROOT": str(root), "TRINETRA_DESIGN": ""}):
            return B.row(run, flown)

    def test_every_term_stated_adds_by_its_class(self):
        # flown APE 0.006 (random), alignment 0.003 deg (bias), thermal 0.002 (periodic), jitter 3.6 arcsec = 0.001 deg
        # (periodic): 0.006 + 0.003 + 0.002 + 0.001 = 0.012 deg > req.ape 0.01 (in quadrature it was 0.00714 and closed)
        r = self.row({"req.ape": 0.01, "pointing.et": 0.002}, alignment=math.radians(0.003))
        self.assertAlmostEqual(r["total_deg"], 0.012, places=12)
        self.assertEqual(r["verdict"], "does not close")
        self.assertEqual(r["classes"], {"flown": "random", "gp_2": "bias", "gp_3": "periodic", "gp_4": "periodic"})
        self.assertAlmostEqual(r["room_gp2_gp3_deg"], 0.01 - 0.006 - 0.001, places=12)
        self.assertEqual(self.row({"req.ape": 0.0125, "pointing.et": 0.002}, alignment=math.radians(0.003))["verdict"], "closes")

    def test_an_unstated_term_is_named_with_what_states_it(self):
        r = self.row({"req.ape": 0.01})
        self.assertEqual(r["verdict"], "incomplete: gp_2, gp_3 not stated (the product P states no payload_alignment_rad; "
                                       "the case ais_img_3u states no pointing.et)")
        self.assertIsNone(r["total_deg"])
        self.assertEqual([u["term"] for u in r["unstated"]], ["gp_2", "gp_3"])

    def test_a_rotor_part_that_states_no_imbalance_is_refused_by_name(self):
        # the CMG product's rotors (part TRN-CMG-1) state no static or dynamic imbalance: the jitter term is not computed and
        # the budget names the part and the two values, never reads them as zero
        r = self.row({"req.ape": 0.01, "pointing.et": 0.002}, product="TRN-P-3U-CMG", alignment=math.radians(0.003),
                     metrics={"ape_los_p9973": 0.006, "ake_los_p9973": 0.002})
        self.assertIsNone(r["terms_deg"]["gp_4"])
        self.assertTrue(r["verdict"].startswith("incomplete: gp_4 not stated ("), r["verdict"])
        what = next(u["what"] for u in r["unstated"] if u["term"] == "gp_4")
        for word in ("TRN-CMG-1", "static_imbalance_kgm", "dynamic_imbalance_kgm2"):
            self.assertIn(word, what)

    def test_the_vscmg_rotors_are_refused_by_name_too(self):
        r = self.row({"req.ape": 0.01, "pointing.et": 0.002}, product="TRN-P-3U-VSCMG", alignment=math.radians(0.003),
                     metrics={"ape_los_p9973": 0.006, "ake_los_p9973": 0.002})
        self.assertIn("TRN-VSCMG-1", next(u["what"] for u in r["unstated"] if u["term"] == "gp_4"))

    def test_a_jitter_not_flown_is_named_as_such(self):
        r = self.row({"req.ape": 0.01, "pointing.et": 0.002}, alignment=math.radians(0.003), metrics={"ape_los_p9973": 0.006})
        self.assertEqual([u["term"] for u in r["unstated"]], ["gp_4"])
        self.assertIn("no jitter metric", r["unstated"][0]["what"])

    def test_no_rpe_stated_is_named(self):
        r = self.row({"req.ape": 0.01})
        self.assertEqual(r["rpe"]["verdict"], "not stated: req.rpe (the case ais_img_3u states no req.rpe); "
                                              "the RPE window (the case ais_img_3u states no meta.window.req.rpe)")
        self.assertIsNone(r["rpe"]["req_rpe_deg"])

    def test_an_rpe_with_no_window_is_refused_by_name(self):
        r = self.row({"req.ape": 0.01, "req.rpe": 0.003}, metrics={"ape_los_p9973": 0.006, "budget_rpe": 0.002})
        self.assertEqual(r["rpe"]["verdict"], "not stated: the RPE window (the case ais_img_3u states no meta.window.req.rpe)")

    def test_a_stated_rpe_and_window_give_an_rpe_row(self):
        r = self.row({"req.ape": 0.01, "req.rpe": 0.003}, extra_rows=[("meta.window.req.rpe", "10")],
                     metrics={"ape_los_p9973": 0.006, "budget_rpe": 0.002})
        self.assertEqual(r["rpe"], {"req_rpe_deg": 0.003, "window_s": 10.0, "flown_rpe_deg": 0.002, "verdict": "closes", "unstated": []})
        r = self.row({"req.ape": 0.01, "req.rpe": 0.003}, extra_rows=[("meta.window.req.rpe", "10")],
                     metrics={"ape_los_p9973": 0.006, "budget_rpe": 0.004})
        self.assertEqual(r["rpe"]["verdict"], "does not close")

    def test_an_rpe_window_that_is_no_number_is_refused_by_name(self):
        with self.assertRaises(SystemExit) as e:
            self.row({"req.ape": 0.01, "req.rpe": 0.003}, extra_rows=[("meta.window.req.rpe", "ten")],
                     metrics={"ape_los_p9973": 0.006, "budget_rpe": 0.002})
        self.assertIn("meta.window.req.rpe", str(e.exception))

    def test_the_flown_term_from_a_campaign_replaces_the_runs(self):
        # the campaign's values are the ones handed over (0.02 APE, 0.012 AKE: numbers of this test), not the run's
        flown = {"campaign": "mc_x", "runs": 1109, "interpretation": "temporal", "ape_deg": 0.02, "ake_deg": 0.012}
        r = self.row({"req.ape": 0.01, "pointing.et": 0.002}, alignment=math.radians(0.003), flown=flown)
        self.assertEqual(r["flown_ape_deg"], 0.02)
        self.assertEqual(r["terms_deg"]["gp_0"], 0.012)
        self.assertAlmostEqual(r["total_deg"], 0.02 + 0.003 + 0.002 + 0.001, places=12)
        self.assertEqual(r["flown_from"], "campaign mc_x (1109 runs, temporal)")
        self.assertEqual(self.row({"req.ape": 0.01})["flown_from"], "one run")


@unittest.skipUnless(HAVE_ENGINE, "the engine is not built: the design's default reading is asked of it (adcs design call)")
class Campaign(unittest.TestCase):
    """Which campaign's value is the flown term (B.campaign_flown): the Monte Carlo campaign of the scenario and case, at the
    interpretation the requirement is read by; an edge campaign flies corners and is not a sample."""
    def summary(self, cid, scen, kind="montecarlo", ape=(0.03, 0.02, 0.01), ake=(0.013, 0.012, 0.011)):
        return {"id": cid, "type": kind, "scenario": scen, "case": "ais_img_3u", "runs": 1109, "per_run": [{}],
                "interpretations": [{"id": "ape_los_p9973", "temporal": ape[0], "ensemble": ape[1], "mixed": ape[2]},
                                    {"id": "ake_los_p9973", "temporal": ake[0], "ensemble": ake[1], "mixed": ake[2]}]}

    SCEN = [{"id": "ape_los_p9973", "kind": "ape_los", "requirement": "req.ape", "statistic": "p99.73"},
            {"id": "ake_los_p9973", "kind": "ake_los", "requirement": "req.ake", "statistic": "p99.73"}]

    def rows(self, interp=None):
        rows = [{"key": "req.ape", "value": "0.01", "level": "99.73"}, {"key": "req.ake", "value": "0.005", "level": "99.73"}]
        if interp:
            rows += [{"key": "meta.interpretation.req.ape", "value": interp, "level": ""},
                     {"key": "meta.interpretation.req.ake", "value": interp, "level": ""}]
        return rows

    def test_the_temporal_value_of_the_scenarios_monte_carlo(self):
        got = B.campaign_flown([self.summary("mc_a", "fine_hold_img"), self.summary("edge_a", "fine_hold_img", kind="edge"),
                                self.summary("mc_b", "other")], "fine_hold_img", "ais_img_3u", self.SCEN, self.rows())
        self.assertEqual(got, {"campaign": "mc_a", "runs": 1109, "interpretation": "temporal", "ape_deg": 0.03, "ake_deg": 0.013})

    def test_the_interpretation_the_case_states(self):
        got = B.campaign_flown([self.summary("mc_a", "fine_hold_img")], "fine_hold_img", "ais_img_3u", self.SCEN, self.rows("ensemble"))
        self.assertEqual((got["interpretation"], got["ape_deg"], got["ake_deg"]), ("ensemble", 0.02, 0.012))

    def test_no_campaign_is_none(self):
        self.assertIsNone(B.campaign_flown([self.summary("edge_a", "fine_hold_img", kind="edge")], "fine_hold_img", "ais_img_3u",
                                           self.SCEN, self.rows()))


if __name__ == "__main__":
    unittest.main()
