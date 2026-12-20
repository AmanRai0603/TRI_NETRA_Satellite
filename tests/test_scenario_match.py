"""Which scenarios fly a case (docs/PLAN_3_0.md D3, stage B1), through the pages' own module (design/js/scenario_match.js, under
Node, reading the regression design with sql.js as the page does):

- a scenario's case is its default, not a lock: a case lists the scenarios naming it first, then the others whose product fits its
  class (the product's catalogue record, its classes); ais_3u lists its own 36 first;
- a case made from the case template, of a class the products fit, lists the scenarios that fit it (the AIS ones among them), and one
  of a class no product fits lists none;
- a scenario that does not fit a case is refused by name, in the engine's words (engine/crates/adcs-sim/src/config.rs check_fits).

The expected lists are worked out here with sqlite from the design's engine inputs and case rows, never by the module under test.
Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import contextlib
import json
import pathlib
import shutil
import sqlite3
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
REGRESSION = ROOT / "tests" / "regression" / "design.tndb"
SQLJS = ROOT / "design" / "vendor" / "sqljs"
NODE = shutil.which("node")

SCRIPT = r"""
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const [root, dbPath, asks] = process.argv.slice(2);
const require = createRequire(pathToFileURL(root + "/design/vendor/sqljs/sql-wasm.js"));
const initSqlJs = require(root + "/design/vendor/sqljs/sql-wasm.js");
const SQL = await initSqlJs({ locateFile: (f) => root + "/design/vendor/sqljs/" + f });
const M = await import(pathToFileURL(root + "/design/js/scenario_match.js").href);
const db = new SQL.Database(readFileSync(dbPath));
const st = db.prepare("SELECT path, body FROM engine_input WHERE path LIKE 'data/scenarios/%.json' ORDER BY path");
const scens = [];
while (st.step()) { const [p, b] = st.get(); const j = JSON.parse(typeof b === "string" ? b : new TextDecoder().decode(b));
  scens.push({ id: p.slice(15, -5), case: j.case || "", product: j.product || "", label: j.label || "" }); }
st.free();
const all = M.withClasses(scens, M.productClasses(db));
const out = JSON.parse(asks).map(([caseId, cls]) => {
  const { own, fits } = M.scenariosFor(all, caseId, cls);
  const opts = M.scenarioOptions(all, caseId, cls).map((o) => o[0]);
  return { own: own.map((s) => s.id), fits: fits.map((s) => s.id), options: opts,
           why: Object.fromEntries(all.map((s) => [s.id, M.fitsWhy(s, caseId, cls)])) };
});
process.stdout.write(JSON.stringify(out));
"""


def expected(case, cls):
    with contextlib.closing(sqlite3.connect(REGRESSION)) as c:
        body = lambda b: json.loads(b if isinstance(b, str) else b.decode())
        scen = {p[len("data/scenarios/"):-len(".json")]: body(b) for p, b in c.execute("SELECT path, body FROM engine_input WHERE path LIKE 'data/scenarios/%.json'")}
        prod = {body(b)["id"]: body(b).get("classes", []) for _, b in c.execute("SELECT path, body FROM engine_input WHERE path LIKE 'data/products/%.json'")}
    own = sorted(i for i, s in scen.items() if s["case"] == case)
    fits = sorted(i for i, s in scen.items() if s["case"] != case and cls in prod.get(s["product"], []))
    return scen, prod, own, fits


def case_class(case):
    with contextlib.closing(sqlite3.connect(REGRESSION)) as c:
        return c.execute("SELECT value FROM design_case WHERE case_id = ? AND key = 'meta.class'", (case,)).fetchone()[0]


@unittest.skipUnless(NODE, "Node.js is needed to run the pages' module")
@unittest.skipUnless((SQLJS / "sql-wasm.js").is_file(), "sql.js is not vendored")
class ScenarioMatch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.asks = [["ais_3u", case_class("ais_3u")], ["my_3u", "cubesat_3u"], ["my_6u", "cubesat_6u"]]
        r = subprocess.run([NODE, "--input-type=module", "-", str(ROOT), str(REGRESSION), json.dumps(cls.asks)], input=SCRIPT,
                           capture_output=True, text=True, timeout=120)
        assert r.returncode == 0, r.stderr
        cls.got = dict(zip([a[0] for a in cls.asks], json.loads(r.stdout)))

    def test_a_case_lists_its_own_scenarios_first_then_those_that_fit(self):
        _, _, own, fits = expected("ais_3u", case_class("ais_3u"))
        g = self.got["ais_3u"]
        self.assertEqual(len(own), 36)
        self.assertEqual(sorted(g["own"]), own)
        self.assertEqual(sorted(g["fits"]), fits)
        self.assertEqual(sorted(g["options"][:36]), own, "the 36 own scenarios come first")
        self.assertEqual(sorted(g["options"][36:]), fits)

    def test_a_case_made_from_the_template_lists_the_scenarios_that_fit_its_class(self):
        scen, _, own, fits = expected("my_3u", "cubesat_3u")
        g = self.got["my_3u"]
        self.assertEqual(own, [])
        self.assertEqual(g["own"], [])
        self.assertEqual(sorted(g["fits"]), fits)
        ais = sorted(i for i, s in scen.items() if s["case"] == "ais_3u")
        self.assertTrue(set(ais) <= set(g["fits"]), "the AIS scenarios fit a 3U case")
        self.assertTrue(all(g["why"][i] is None for i in fits))

    def test_a_scenario_that_does_not_fit_is_refused_by_name(self):
        _, prod, _, fits = expected("my_6u", "cubesat_6u")
        g = self.got["my_6u"]
        self.assertEqual(fits, [])
        self.assertEqual(g["own"] + g["fits"] + g["options"], [])
        self.assertEqual(g["why"]["detumble_ais"], "scenario detumble_ais does not fit case my_6u: its product TRN-P-3U-AIS fits "
                         + ", ".join(prod["TRN-P-3U-AIS"]) + ", and the case is a cubesat_6u (meta.class)")


if __name__ == "__main__":
    unittest.main()
