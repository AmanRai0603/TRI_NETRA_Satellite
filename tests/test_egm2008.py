"""EGM2008 in the design (docs/S12_INVENTORY.md S12.8, T4 and P7; DR-env-006): the committed degree-20 truncation of ICGEM's
EGM2008.gfc (engine/crates/adcs-pop/data/gravity_tides/EGM2008_n20.gfc) is parsed here by its own parser, not by tools/readers.py;
the reader (readers.gfc), the data node env_egm2008_20x20 of the regression design and the Rust the engine flies
(adcs-pop gen/egm2008.rs, the twin's +egm2008) must give those numbers bit for bit, and the field's own published values
(C22 = 2.43938357e-6, S22 = -1.40027370e-6) are in it. The file's provenance is held to what the revision states: the source's
sha256, its byte count and its header (modelname, GM, radius, norm, tide system).

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import pathlib
import re
import struct
import tempfile
import tomllib
import unittest

import _path  # puts tools/ on the import path
import readers

_ = _path
ROOT = pathlib.Path(__file__).resolve().parents[1]
GFC = ROOT / "engine" / "crates" / "adcs-pop" / "data" / "gravity_tides" / "EGM2008_n20.gfc"
SRC_SHA = "ab5b524da073e63b5bdceb7ca47a0de07a26dd44a1c5798f39fc98dc80af70fd"


def parse(path):
    """(header dict, {(n, m): (C, S)}) of a .gfc, by the file's own lines."""
    hdr, cs, body = {}, {}, False
    for ln in pathlib.Path(path).read_text().splitlines():
        t = ln.split()
        if not t or ln.startswith("#"):
            continue
        if not body:
            hdr[t[0]] = t[1]
            body = t[0] == "end_of_head"
        elif t[0] == "gfc":
            cs[int(t[1]), int(t[2])] = (float(t[3].replace("d", "e")), float(t[4].replace("d", "e")))
    return hdr, cs


class Egm2008(unittest.TestCase):
    def test_the_files_provenance_and_header(self):
        text = GFC.read_text()
        self.assertIn(f"sha256 of the source file {SRC_SHA}", text)
        self.assertIn("https://icgem.gfz.de/getmodel/gfc/", text)
        self.assertIn("252140870 bytes", text)
        hdr, cs = parse(GFC)
        self.assertEqual((hdr["modelname"], hdr["norm"], hdr["tide_system"], hdr["max_degree"]), ("EGM2008", "fully_normalized", "tide_free", "20"))
        self.assertEqual((float(hdr["earth_gravity_constant"]), float(hdr["radius"])), (0.3986004415e15, 0.63781363e7))
        # degrees 2..20 complete, and degree 0 only as C00 = 1; the file lists no degree 1
        self.assertEqual(sorted(cs), [(0, 0)] + [(n, m) for n in range(2, 21) for m in range(n + 1)])
        self.assertEqual(cs[0, 0], (1.0, 0.0))

    def test_c22_and_s22_are_the_published_values(self):
        _hdr, cs = parse(GFC)
        self.assertAlmostEqual(cs[2, 2][0], 2.43938357e-6, delta=5e-15)
        self.assertAlmostEqual(cs[2, 2][1], -1.40027370e-6, delta=5e-15)

    def test_reader_database_and_engine_agree_with_the_file(self):
        hdr, cs = parse(GFC)
        got = readers.read({"reader": "gfc", "file": str(GFC.relative_to(ROOT)), "args": {"tide_system": "tide_free"}})
        self.assertEqual(got["GFC_NMAX"][1], [20.0])
        c = [[0.0] * 21 for _ in range(21)]
        s = [[0.0] * 21 for _ in range(21)]
        for (n, m), (cv, sv) in cs.items():
            c[n][m], s[n][m] = cv, sv
        self.assertEqual(got["GFC_C"][1], [x for r in c for x in r])
        self.assertEqual(got["GFC_S"][1], [x for r in s for x in r])
        self.assertEqual((got["GFC_GM"][1], got["GFC_RE"][1]), ([float(hdr["earth_gravity_constant"])], [float(hdr["radius"])]))
        # the engine's generated Rust and the twin's generated MATLAB hold the same 64 bits (the regression design's node is held to the
        # reader by tests/test_published_data.py)
        rs = (ROOT / "engine/crates/adcs-pop/src/gen/egm2008.rs").read_text()
        for name, want in (("EGM2008_C", got["GFC_C"][1]), ("EGM2008_S", got["GFC_S"][1])):
            m = re.search(rf"static DATA_{name}: \[f64; 441\] = \[(.*?)\];", rs, re.S)
            have = [float(x) for x in re.findall(r"-?[0-9][0-9.eE+-]*", m.group(1))]
            self.assertEqual([struct.pack("<d", x) for x in have], [struct.pack("<d", x) for x in want], name)
            mt = (ROOT / "matlab_sils" / "+asils" / "+models" / "+egm2008" / f"{name}.m").read_text()
            i = mt.index("T = [")
            body = mt[i:mt.index("];", i)]
            have = [float(x) for x in re.findall(r"-?[0-9][0-9.]*(?:e[+-]?[0-9]+)?", body[5:])]
            self.assertEqual([struct.pack("<d", x) for x in have], [struct.pack("<d", x) for x in want], name + " (twin)")

    def test_the_reader_refuses_another_convention(self):
        with tempfile.TemporaryDirectory() as d:
            for key, bad in (("tide_system", "zero_tide"), ("norm", "unnormalized")):
                p = pathlib.Path(d) / f"{key}.gfc"
                p.write_text(re.sub(rf"^{key} .*$", f"{key}  {bad}", GFC.read_text(), flags=re.M))
                with self.assertRaises(SystemExit) as e:
                    readers.gfc(p)
                self.assertIn(key, str(e.exception))

    def test_the_decision_names_the_node(self):
        d = tomllib.loads((ROOT / "design" / "decisions" / "DR-env-006.toml").read_text())
        self.assertIn("env_egm2008_20x20", " ".join(d["sets"]))
        self.assertEqual(d["status"], "proposed")
        self.assertEqual(d["signature"], {})

    def test_the_decision_states_what_s12_8_measured_not_the_audits_12_km(self):
        # S12.9 corrected DR-env-006's consequences and context, which said POP's position moves by about 12 km a day: S12.8 measured
        # 0.695 km at the mission's start and 0.08 to 9.4 km over 24 starts (docs/S12_PROGRESS.md, the S12.8 row)
        d = tomllib.loads((ROOT / "design" / "decisions" / "DR-env-006.toml").read_text())
        for field in ("consequences", "context"):
            self.assertNotIn("by about 12 km a day", d[field], field)
        self.assertIn("0.695 km", d["consequences"])
        self.assertIn("0.08 to 9.4 km", d["consequences"])
        self.assertIn("0.695 km", d["context"])
        self.assertIn("not the audit's 12 km", d["consequences"])

    def test_the_zonal_nodes_question_no_longer_says_egm96_and_egm2008_agree(self):
        # the node env_gravity_default_field is the Octave POP's own defaultField, kept as its referent; S12.8 found it is not EGM2008's
        text = (ROOT / "design" / "revisions_2_0.toml").read_text()
        i = text.index('id = "env_gravity_default_field"')
        q = re.search(r'question = "(.*?)"\n', text[i:], re.S).group(1)
        self.assertNotIn("agree to these digits)", q)
        self.assertIn("they do not", q)
        self.assertIn("4.7e-7", q)


if __name__ == "__main__":
    unittest.main()
