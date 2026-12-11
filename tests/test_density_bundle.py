"""E6 (S11.11): the density row m3_3 answers with the operational DTM2020 at the bundle's low, mean and high solar
activity, its answer the high member, and gd_1's worst aerodynamic torque is taken at it. The relations are the design's
(env's atmosbundle, asked of the engine); this file holds the cases they are held to.
Copyright (c) 2026 Agastya. All rights reserved."""
import json
import math
import pathlib
import sqlite3
import unittest

import _path  # puts tools/ on the import path
from design_call import call

_ = _path
ROOT = pathlib.Path(__file__).resolve().parent.parent
YR = 31557600.0                      # SI: the design's values are metres and seconds
POP = ROOT / "engine" / "crates" / "adcs-pop" / "tests" / "data" / "atmos_drag.json"
H550, T_EPOCH = 550e3, 27.5 * YR
LOW, MEAN, HIGH = 0, 1, 2            # atmosbundle's SolarActivity, in its order


def member(level, h=H550):
    return call("atmosbundle::density_member", h, T_EPOCH, level)[0]


def level(i):
    """The levels of env's one activity table (activity::activity_level, S12.9b): F10.7, its 81-day mean, Ap and the Kp of that Ap."""
    return call("activity::activity_level", i)


def vallado_550():
    # Vallado (2013) table 8-4, the static table m3_3 answered with: 6.967e-13 kg/m^3 at 500 km, scale height 63.822 km
    return 6.967e-13 * math.exp(-50.0 / 63.822)


class Bundle(unittest.TestCase):
    def test_a_member_is_the_dtm2020_value_at_its_drivers(self):
        # m3_3 at 550 km equals the operational DTM2020 at the member's drivers to the evaluation's own precision (the same model, held
        # to the Octave POP's reference vectors at 1e-12, adcs-pop/tests/atmos_drag.rs; 1e-9 is the tolerance here). The drivers are
        # the levels of env's one activity table since S12.9b (P6): F10.7, its mean and the Kp of the table's Ap, not Kp 2 throughout
        place = (0.0, 0.0, 14.0)
        doy = 1.0 + 365.0 * 0.5          # the epoch 27.5 years: half a year
        for lv in (LOW, MEAN, HIGH):
            f107, f107a, ap, kp = level(lv)         # activity's ActivityLevel: low, moderate, high, in the bundle's order
            want = call("atmosbundle::dtm_density", 550.0, *place, doy, f107, f107a, kp)[0]
            self.assertAlmostEqual(member(lv) / want, 1.0, delta=1e-9, msg=f"F10.7 = {f107}, Kp = {kp}")
        # the high member carries the table's Ap (Kp 5), not the Kp 2 it kept before: not the same density as at its F10.7 with Kp 2
        # (at the equator at 14 h, the diurnal bulge, DTM2020's density is 6.7 % higher at Kp 5 than at Kp 2; at 2 h it is far higher)
        f107, _, _, kp = level(HIGH)
        self.assertGreater(kp, 2.0)
        kp2 = call("atmosbundle::dtm_density", 550.0, *place, doy, f107, f107, 2.0)[0]
        self.assertGreater(abs(member(HIGH) / kp2 - 1.0), 0.01)
        self.assertAlmostEqual(member(HIGH) / kp2, 1.067, delta=0.005)
        night = call("atmosbundle::dtm_density", 550.0, 0.0, 0.0, 2.0, doy, f107, f107, kp)[0] / call("atmosbundle::dtm_density", 550.0, 0.0, 0.0, 2.0, doy, f107, f107, 2.0)[0]
        self.assertGreater(night, 1.2)

    def test_the_dtm_wrapper_reproduces_the_pops_reference_rows(self):
        # the Octave POP's published-model reference (the rows adcs-pop's tests hold DTM2020 to): the wrapper the bundle calls gives them
        rows = json.loads(POP.read_text())["dtm_oper"]
        n = 0
        for c in rows:
            alt = float(c["alt"])
            if alt <= 120.5 or len(c["kp"]) != 1:
                continue
            f, fb = float(c["f"]), float(c["fbar"])
            if not (60 <= f <= 250 and 60 <= fb <= 250):
                continue
            got = call("atmosbundle::dtm_density", alt, float(c["lat"]), float(c["lon"]), float(c["lst"]), float(c["doy"]), f, fb, float(c["kp"][0]))[0]
            self.assertAlmostEqual(got / float(c["rho"]), 1.0, delta=1e-9)
            n += 1
        self.assertGreater(n, 10)

    def test_the_bundle_is_ordered_and_its_answer_is_the_high_member(self):
        lo, me, hi = call("atmosbundle::density_bundle", H550, T_EPOCH)
        self.assertLess(lo, me)
        self.assertLess(me, hi)
        self.assertEqual((lo, me, hi), (member(LOW), member(MEAN), member(HIGH)))
        self.assertEqual(call("atmosbundle::density_worst", H550, T_EPOCH)[0], hi)

    def test_the_static_table_was_far_from_both_ends(self):
        # before S11.11: the static table at 550 km was 10 times DTM2020 at F10.7 = 70 and 4.8 times below it at F10.7 = 250 (Kp 2: the
        # bundle's drivers then; the members are the activity table's levels since S12.9b, the high one denser still)
        v = vallado_550()
        place = (0.0, 0.0, 14.0)
        doy = 1.0 + 365.0 * 0.5
        low2 = call("atmosbundle::dtm_density", 550.0, *place, doy, 70.0, 70.0, 2.0)[0]
        high2 = call("atmosbundle::dtm_density", 550.0, *place, doy, 250.0, 250.0, 2.0)[0]
        self.assertAlmostEqual(v / low2, 10.4, delta=0.1)
        self.assertAlmostEqual(high2 / v, 4.75, delta=0.05)

    def test_the_density_falls_with_altitude(self):
        for level in (LOW, MEAN, HIGH):
            self.assertGreater(member(level, 400e3), member(level, 550e3))
            self.assertGreater(member(level, 550e3), member(level, 800e3))


class InTheDesign(unittest.TestCase):
    def body(self, nid):
        from_design = __import__("from_design")
        with sqlite3.connect(f"file:{from_design.design()}?mode=ro", uri=True) as c:
            (x,) = c.execute("SELECT content FROM design_node WHERE id = ?", (nid,)).fetchone()
        b = json.loads(x)["body"]
        return {(s, f): v for s, f, v, _o in b["content"]}, b

    def test_the_spec_text_no_longer_names_nrlmsis(self):
        for nid in ("m3_3", "gd_1"):
            c, _ = self.body(nid)
            for (s, f), v in c.items():
                if s in ("relation", "spec", "sources") and f in ("why", "source", "cited", "steps", "derivation", "expression"):
                    self.assertNotIn("nrlmsis", str(v).lower(), f"{nid} {s}.{f}")

    def test_gd_1_reads_the_density_row_which_answers_with_the_high_member(self):
        c, b = self.body("m3_3")
        self.assertEqual(c[("code", "function")], "density_worst")
        _, g = self.body("gd_1")
        self.assertTrue(any(i[0] == "rho" and i[1] == "m3_3" for i in g["input"]))
        self.assertIn("high member", self.body("gd_1")[0][("relation", "why")])


if __name__ == "__main__":
    unittest.main()
