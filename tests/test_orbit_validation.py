"""S13.11, P13 (docs/S13_INVENTORY.md; DR-vv-010): the orbit validation readers in tools/orbit_validation.py, ported
from matlab_sils/pop/06_validation (read_sp3.m, rtn_project.m, rtn_stats.m). Each test was written to fail first (the
module did not exist). Expected values never come from the code under test:

- the printed digits of an SP3-c file: tests/data/sp3/ajisai_3_epochs.sp3 is the first three epochs of the NSGF Ajisai
  SLR orbit (ILRS, ECF, 2021-12-16) that ships in the test products of the `sp3` 1.1.1 package (PyPI, MIT), its
  epoch count in line 1 set to 3; its positions are km, velocities dm/s, as the SP3 format prints them;
- an independent parser, `sp3` 1.1.1 (sp3.parse.Product), on that fixture and, when the environment variable
  TRINETRA_SP3_PRODUCTS names a folder holding the package's four test products (SP3-c and -d, GNSS and SLR, one to
  many satellites), on each whole file; the test is skipped when the package is not installed;
- the RTN triad of a circular orbit from the textbook rotation R3(-Omega) R1(-i) R3(-u) (Vallado, Fundamentals of
  Astrodynamics and Applications, section 3.7), not from a cross product: a vector 100 m along the track is R 0, T 100 m,
  N 0.

The standard's own text (the SP3-c definition, Hilla 2010) could not be fetched here (only the package registries are
reachable); what was checked is stated in docs/S13_PROGRESS.md.

Copyright (c) 2026 Agastya. All rights reserved."""
import math
import os
import tempfile
import unittest
from pathlib import Path

import numpy as np

import _path  # puts tools/ on the import path
import orbit_validation as ov

_ = _path  # imported for its effect

FIX = Path(__file__).resolve().parent / "data" / "sp3" / "ajisai_3_epochs.sp3"

# the three epochs as the file prints them (km and dm/s), here in m and m/s
R_PRINTED = [(-4586301.149, 2383308.229, 5926669.233), (-4994836.338, 821603.676, 6019735.204),
             (-5225711.575, -767208.611, 5829826.046)]
V_PRINTED = [(-2050.9432, -6356.8161, 976.06481), (-1341.80730, -6610.7051, -203.44845), (-574.54125, -6582.2288, -1372.83)]


def rotz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def rotx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


class Sp3Reader(unittest.TestCase):
    def test_the_printed_digits(self):
        e = ov.read_sp3(FIX)
        self.assertEqual(e["sat"], "L50")
        self.assertEqual(e["version"], "c")
        self.assertEqual(e["time_system"], "UTC")
        self.assertEqual(e["epochs"], [(2021, 12, 16, 0, 0, 0.0), (2021, 12, 16, 0, 4, 0.0), (2021, 12, 16, 0, 8, 0.0)])
        self.assertTrue(e["has_vel"])
        np.testing.assert_allclose(e["r_ecef"], np.array(R_PRINTED), rtol=0, atol=1e-6)
        np.testing.assert_allclose(e["v_ecef"], np.array(V_PRINTED), rtol=0, atol=1e-9)
        # MJD of 2021-12-16 is 59564 (the file's own line 2 says 59564)
        np.testing.assert_allclose(e["mjd"], [59564.0, 59564.0 + 240 / 86400, 59564.0 + 480 / 86400], rtol=0, atol=1e-9)

    def _text(self):
        return FIX.read_text()

    def _refuses(self, text, why):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "x.sp3"
            p.write_text(text)
            with self.assertRaises(ov.ValidationError) as cm:
                ov.read_sp3(p)
            self.assertIn(why, str(cm.exception))

    def test_refusals(self):
        t = self._text()
        self._refuses(t.replace("#cV", "#xV", 1), "version")
        self._refuses(t.replace("       3   SLR", "       4   SLR", 1), "epochs")          # header count against the data
        self._refuses(t.replace("EOF\n", ""), "EOF")                                          # truncated
        self._refuses(t.replace("*  2021 12 16  0  4", "*  2021 12 16  0  9", 1), "monotonic")
        self._refuses(t.replace("*  2021 12 16  0  4", "*  2021 12 16  0  0", 1), "monotonic")
        self._refuses("", "empty")
        with self.assertRaises(ov.ValidationError) as cm:
            ov.read_sp3(FIX, sat="G01")
        self.assertIn("G01", str(cm.exception))

    def test_several_satellites_need_a_choice(self):
        t = self._text().replace("PL50", "PL50", 1)
        lines = t.split("\n")
        # add a second satellite L51 at each epoch: the reader must be told which, not take the first
        out = []
        for ln in lines:
            out.append(ln)
            if ln.startswith("VL50"):
                out.append(ln.replace("VL50", "VL51"))
                out.insert(len(out) - 2 + 1, "PL51" + out[-3][4:])
        text = "\n".join(out)
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "x.sp3"
            p.write_text(text)
            with self.assertRaises(ov.ValidationError) as cm:
                ov.read_sp3(p)
            self.assertIn("L51", str(cm.exception))
            e = ov.read_sp3(p, sat="L51")
            self.assertEqual(e["sat"], "L51")
            self.assertEqual(len(e["epochs"]), 3)

    def test_bad_and_absent_values_are_not_numbers(self):
        # SP3: a bad or absent position is 0.000000, a bad velocity 999999.999999 (the format's own sentinels)
        t = self._text().replace("PL50  -4994.836338    821.603676   6019.735204", "PL50      0.000000      0.000000      0.000000", 1)
        t = t.replace("VL50  -5745.412500 -65822.288000 -13728.300000", "VL50 999999.999999 999999.999999 999999.999999", 1)
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "x.sp3"
            p.write_text(t)
            e = ov.read_sp3(p)
        self.assertTrue(np.isnan(e["r_ecef"][1]).all() and np.isfinite(e["r_ecef"][[0, 2]]).all())
        self.assertTrue(np.isnan(e["v_ecef"][2]).all() and np.isfinite(e["v_ecef"][[0, 1]]).all())
        self.assertFalse(e["has_vel"])

    def _oracle(self):
        try:
            from sp3.parse import Product
        except Exception as ex:                                          # not installed: the referent is absent here
            self.skipTest(f"the sp3 package (1.1.1) is not installed: {ex}")
        return Product

    def _same(self, Product, path):
        prod = Product.from_file(path)
        for sat in prod.satellites:
            sid = sat.id.decode() if isinstance(sat.id, bytes) else str(sat.id)
            e = ov.read_sp3(path, sat=sid)
            recs = [r for r in sat.records if r.position is not None and any(r.position)]
            self.assertEqual(len(e["epochs"]), len(sat.records), sid)
            ok = ~np.isnan(e["r_ecef"][:, 0])
            self.assertEqual(int(ok.sum()), len(recs), sid)
            ref = np.array([r.position for r in recs])
            np.testing.assert_allclose(e["r_ecef"][ok], ref, rtol=0, atol=1e-6, err_msg=sid)
            # the package returns UTC epochs (it converts a GPS-time file); a file in another time system is compared by
            # its epoch spacing, which the conversion keeps
            ts = [r.time for r in sat.records]
            mine = e["mjd"]
            if e["time_system"] == "UTC":
                for k, t in enumerate(ts):
                    got = e["epochs"][k]
                    self.assertEqual(got[:5], (t.year, t.month, t.day, t.hour, t.minute), sid)
                    self.assertAlmostEqual(got[5], t.second + t.microsecond * 1e-6, places=6)
            for k in range(1, len(ts)):
                self.assertAlmostEqual((mine[k] - mine[k - 1]) * 86400, (ts[k] - ts[k - 1]).total_seconds(), places=4, msg=sid)

    def test_against_the_independent_parser_on_the_fixture(self):
        self._same(self._oracle(), FIX)

    def test_against_the_independent_parser_on_whole_products(self):
        Product = self._oracle()
        d = os.environ.get("TRINETRA_SP3_PRODUCTS")
        if not d or not Path(d).is_dir():
            self.skipTest("TRINETRA_SP3_PRODUCTS does not name the sp3 package's test_products folder")
        files = sorted(Path(d).glob("*.[sS][pP]3"))
        self.assertGreaterEqual(len(files), 4)
        for f in files:
            self._same(Product, f)


class Rtn(unittest.TestCase):
    def test_a_100_m_along_track_offset_is_t_100(self):
        r = np.array([[7.0e6, 0, 0]])
        v = np.array([[0, 7500.0, 0]])
        p = ov.rtn_project(np.array([[0, 100.0, 0]]), r, v)
        self.assertEqual(p.tolist(), [[0.0, 100.0, 0.0]])             # exactly, on axes

    def test_any_circular_orbit_from_the_textbook_rotation(self):
        a, mu = 6.9e6, 3.986004418e14
        n = math.sqrt(mu / a ** 3)
        for raan, inc, u in [(0.3, 0.9, 1.1), (4.0, 1.7, 5.5), (2.0, 0.0001, 3.0)]:
            Q = rotz(raan) @ rotx(inc) @ rotz(u)                          # columns: R, T, N in the inertial axes
            Rh, Th, Nh = Q[:, 0], Q[:, 1], Q[:, 2]
            r = a * Rh
            v = a * n * Th
            for comp in [(0, 100.0, 0), (30.0, -20.0, 10.0), (0, 0, 5.0)]:
                d = comp[0] * Rh + comp[1] * Th + comp[2] * Nh
                got = ov.rtn_project(d[None, :], r[None, :], v[None, :])[0]
                np.testing.assert_allclose(got, comp, rtol=0, atol=1e-8)

    def test_refusals(self):
        with self.assertRaises(ov.ValidationError):
            ov.rtn_project(np.ones((2, 3)), np.ones((1, 3)), np.ones((1, 3)))        # shapes differ
        with self.assertRaises(ov.ValidationError):
            ov.rtn_project(np.ones((1, 3)), np.zeros((1, 3)), np.array([[0, 1.0, 0]]))   # no radius
        with self.assertRaises(ov.ValidationError):
            ov.rtn_project(np.ones((1, 3)), np.array([[7e6, 0, 0]]), np.array([[1.0, 0, 0]]))   # v along r: no plane

    def test_stats(self):
        r = np.array([[7.0e6, 0, 0]] * 4)
        v = np.array([[0, 7500.0, 0]] * 4)
        d = np.array([[3.0, 0, 0], [-3.0, 0, 0], [0, 4.0, 0], [0, -4.0, 0]])
        s = ov.rtn_stats(d, r, v)
        self.assertAlmostEqual(s["rms_r"], math.sqrt(18 / 4))
        self.assertAlmostEqual(s["rms_t"], math.sqrt(32 / 4))
        self.assertEqual(s["rms_n"], 0.0)
        self.assertAlmostEqual(s["rms_3d"], math.sqrt(50 / 4))
        self.assertEqual(s["n"], 4)


if __name__ == "__main__":
    unittest.main()
