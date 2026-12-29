"""The MATLAB screen's own logic (design/js/matlab.js, docs/PLAN_3_0.md A6), under Node: the export is the twin's inputs byte
for byte (the case and the scenario as tools/from_design.py exports them for the twin from the same design), its zip opens as
one and holds exactly those files and the .m with the lines; settings become the twin's set struct, and a key MATLAB cannot
name is refused by name; the comparison is the same only when every verdict is the same and every value within 1e-7 relative
(owner decision, 28 Dec 2026), and says which metric differs and why; a manifest the twin did not write is refused by name.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import base64
import io
import json
import shutil
import sqlite3
import subprocess
import unittest
import zipfile

import _path  # puts tools/ on the import path
import from_design
from _path import ROOT

_ = _path  # imported for its effect: tools/ on sys.path
NODE = shutil.which("node")
MODULE = (ROOT / "design" / "js" / "matlab.js").as_uri()


def node(script, data):
    """Run an ES module script with `M` (matlab.js) and `D` (data) in scope; its stdout as JSON."""
    code = (f"const M = await import({json.dumps(MODULE)}); const fs = await import('node:fs');"
            f" const D = JSON.parse(fs.readFileSync(0, 'utf8'));\n{script}")
    r = subprocess.run([NODE, "--input-type=module", "-e", code], input=json.dumps(data), capture_output=True, text=True, timeout=120, cwd=ROOT)
    if r.returncode:
        raise AssertionError(r.stderr[-3000:])
    return json.loads(r.stdout)


def design_rows(db):
    """The open design's rows as designInputs gives them (engine_wasm.js): inputs [[path, fingerprint, base64 body]], cases [[id, line]]."""
    with sqlite3.connect(f"file:{db}?mode=ro", uri=True) as c:
        inputs = [[p, fp or "", base64.b64encode(bytes(b or b"")).decode()] for p, fp, b in
                  c.execute('SELECT "path", "fingerprint", "body" FROM engine_input ORDER BY "path"')]
        cases = [[cid, line or ""] for cid, line in c.execute('SELECT "case_id", "line" FROM design_case ORDER BY "case_id", "ord"')]
    return {"file": "design.tndb", "meta": {}, "inputs": inputs, "cases": cases}


@unittest.skipUnless(NODE, "Node.js runs the page's modules")
class Export(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = from_design.design()
        cls.design = design_rows(cls.db)
        cls.want = from_design.outputs(cls.db)

    def test_the_zip_is_the_twins_inputs_byte_for_byte_and_the_lines(self):
        sel = {"case": "ais_3u", "scenario": "detumble_ais", "seed": 3, "duration_s": "20", "set": {"engine.f107": "180"}}
        out = node("const X = M.twinExport(D.design, D.sel); const z = M.zipStore(X.files);"
                   "console.log(JSON.stringify({ X, zip: Buffer.from(z).toString('base64') }));", {"design": self.design, "sel": sel})
        X = out["X"]
        self.assertEqual(X["name"], "detumble_ais_ais_3u_s3_20s")
        z = zipfile.ZipFile(io.BytesIO(base64.b64decode(out["zip"])))
        self.assertIsNone(z.testzip(), "every entry's CRC checks")
        self.assertEqual(z.namelist(), ["cases/ais_3u.csv", "data/scenarios/detumble_ais.json", "run_detumble_ais_ais_3u_s3_20s.m"])
        self.assertEqual(z.read("cases/ais_3u.csv"), self.want["matlab_sils/cases/ais_3u.csv"][0], "the case as from_design exports it for the twin")
        self.assertEqual(z.read("data/scenarios/detumble_ais.json"), self.want["matlab_sils/data/scenarios/detumble_ais.json"][0])
        self.assertEqual(z.read("cases/ais_3u.csv"), (ROOT / "matlab_sils" / "cases" / "ais_3u.csv").read_bytes(), "and as the twin holds it")
        line = "rec = asils.run('detumble_ais', 'cases/ais_3u.csv', 'seed', 3, 'set', struct('engine__f107', 180, 'engine__duration_s', 20));"
        self.assertIn(line, X["lines"]["asils"])
        self.assertIn(line, z.read("run_detumble_ais_ais_3u_s3_20s.m").decode())
        self.assertIn("asils.result.save(rec, fullfile('store', 'results', 'detumble_ais_ais_3u_s3_20s'));", X["lines"]["asils"])
        self.assertIn("trinetra.run(tn, 'detumble_ais', 'case', 'ais_3u', 'seed', 3, 'set', struct('engine__f107', 180, 'engine__duration_s', 20)", X["lines"]["trinetra"])

    def test_a_variations_case_is_a_file_of_its_own_and_has_no_design_route(self):
        lines = [l for c, l in self.design["cases"] if c == "ais_3u"]
        sel = {"case": "ais_3u", "scenario": "detumble_ais", "seed": 1, "caseLines": lines, "variation": "v1"}
        X = node("console.log(JSON.stringify(M.twinExport(D.design, D.sel)));", {"design": self.design, "sel": sel})
        self.assertEqual(X["caseFile"], "cases/ais_3u__v1.csv")
        self.assertIsNone(X["lines"]["trinetra"])

    def test_refused_by_name(self):
        for sel, why in [({"case": "ais_3u", "scenario": "no_such"}, "holds no scenario no_such"),
                         ({"case": "no_case", "scenario": "detumble_ais"}, "holds no case no_case"),
                         ({"case": "ais_3u", "scenario": "detumble_ais", "set": {"engine.f-107": "1"}}, "setting engine.f-107")]:
            r = node("try { M.twinExport(D.design, D.sel); console.log(JSON.stringify('')); } catch (e) { console.log(JSON.stringify(e.message)); }",
                     {"design": self.design, "sel": sel})
            self.assertIn(why, r)

    def test_values_and_settings_in_one_spelling(self):
        r = node("console.log(JSON.stringify([M.matlabValue('20'), M.matlabValue('true'), M.matlabValue('[1,2]'), M.matlabValue(\"it's\"),"
                 "M.settingsOf({inputs: {overrides: ['engine.duration_s=20', \"fsw.algorithms.pointing='nadir'\", 'engine.v=[1 2 3]']}}),"
                 "M.settingsOf({inputs: {overrides: ['engine.duration_s=20', 'fsw.algorithms.pointing=nadir', 'engine.v=[1,2,3]']}})]));", {})
        self.assertEqual(r[:4], ["20", "true", "[1, 2]", "'it''s'"])
        self.assertEqual(r[4], r[5], "the twin's mat2str and the engine's --set text read the same")


@unittest.skipUnless(NODE, "Node.js runs the page's modules")
class Parity(unittest.TestCase):
    ENGINE = {"engine": "adcs-engine-rs/1.0.0", "scenario": "detumble_ais", "case": "ais_3u", "seed": 1, "duration_s": 20,
              "inputs": {"overrides": ["engine.duration_s=20"]},
              "metrics": [{"id": "power_mean", "unit": "W", "value": 1.5, "pass": 1}, {"id": "power_peak", "unit": "W", "value": 2.05, "pass": 0},
                          {"id": "share", "unit": "", "value": None, "pass": None}]}

    def twin(self, **change):
        t = json.loads(json.dumps(self.ENGINE))
        t["engine"], t["case"] = "asils-1.0.0 (adcs-case/1)", "ais_3u"
        for i, m in enumerate(t["metrics"]):
            m.update(change.get(m["id"], {}))
        return t

    def run_parity(self, twin):
        return node("console.log(JSON.stringify(M.parity(D.t, D.e)));", {"t": twin, "e": self.ENGINE})

    def test_the_same_run_is_the_same(self):
        P = self.run_parity(self.twin(power_mean={"value": 1.5 * (1 + 5e-8)}))
        self.assertTrue(P["all"], P)
        self.assertEqual((P["same"], P["total"]), (3, 3))

    def test_a_value_beyond_the_bound_or_another_verdict_differs_by_name(self):
        P = self.run_parity(self.twin(power_mean={"value": 1.5 * (1 + 2e-7)}))
        self.assertFalse(P["all"])
        r = next(x for x in P["rows"] if x["id"] == "power_mean")
        self.assertFalse(r["same"])
        self.assertIn("relative", r["why"])
        P = self.run_parity(self.twin(power_peak={"pass": 1}))
        self.assertEqual(next(x for x in P["rows"] if x["id"] == "power_peak")["why"], "the verdicts differ")

    def test_another_flight_is_not_the_same(self):
        t = self.twin()
        t["seed"] = 2
        P = self.run_parity(t)
        self.assertFalse(P["all"], "the metrics may agree, but the runs did not fly the same thing")
        self.assertEqual([f["what"] for f in P["flown"] if not f["same"]], ["seed"])

    def test_a_manifest_the_twin_did_not_write_is_refused(self):
        r = node("try { M.checkTwin(D.e, 'x'); console.log(JSON.stringify('')); } catch (e) { console.log(JSON.stringify(e.message)); }", {"e": self.ENGINE})
        self.assertIn("not the MATLAB twin's", r)


if __name__ == "__main__":
    unittest.main()
