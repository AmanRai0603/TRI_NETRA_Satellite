"""The scenario editor's logic (docs/PLAN_3_0.md B2, design/js/scenario_edit.js), under Node, on the regression design's own
scenarios and schema (read here with sqlite, never by the module under test):

- a dotted path reads and writes a scenario; writing nothing removes the key and any section it leaves empty, so the engine's
  default applies;
- a field's text is read as the schema's type says, and a value the type does not take is refused by name;
- the same flight from the command line: what was changed becomes `--set k=v` lines, and what --set cannot say (a list, the case,
  the product, a key taken away) is named, never dropped; an unchanged scenario has none; every key it gives is one the engine
  takes (the schema's keys, or fsw.algorithms.<slot>).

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
NODE = shutil.which("node")

SCRIPT = r"""
import { pathToFileURL } from "node:url";
const [root, asks] = process.argv.slice(2);
const M = await import(pathToFileURL(root + "/design/js/scenario_edit.js").href);
const out = [];
for (const a of JSON.parse(asks)) {
  try {
    if (a.op === "get") out.push({ ok: M.getPath(a.s, a.path) ?? null });
    else if (a.op === "set") out.push({ ok: M.setPath(a.s, a.path, a.value === null ? undefined : a.value) });
    else if (a.op === "parse") { const v = M.parseField(a.type, a.text, a.name, a.values || []); out.push({ ok: v === undefined ? "<none>" : v }); }
    else if (a.op === "lines") out.push({ ok: M.setLines(a.base, a.edited) });
  } catch (e) { out.push({ error: e.message }); }
}
process.stdout.write(JSON.stringify(out));
"""


def scenario(sid):
    with contextlib.closing(sqlite3.connect(REGRESSION)) as c:
        return json.loads(c.execute("SELECT body FROM engine_input WHERE path = ?", (f"data/scenarios/{sid}.json",)).fetchone()[0])


def schema():
    with contextlib.closing(sqlite3.connect(REGRESSION)) as c:
        return json.loads(c.execute("SELECT body FROM engine_input WHERE path = 'data/scenario_schema.json'").fetchone()[0])


@unittest.skipUnless(NODE, "Node.js is needed")
class ScenarioEdit(unittest.TestCase):
    def ask(self, *asks):
        r = subprocess.run([NODE, "--input-type=module", "-", str(ROOT), json.dumps(list(asks))], input=SCRIPT,
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def test_paths_read_write_and_remove(self):
        s = scenario("detumble_ais")
        got = self.ask({"op": "get", "s": s, "path": "initial.rate.magnitude_deg_s"},
                       {"op": "get", "s": s, "path": "fsw.algorithms.detumble"},
                       {"op": "set", "s": s, "path": "fsw.algorithms.detumble", "value": "bdot_mag"},
                       {"op": "set", "s": {"fsw": {"algorithms": {"detumble": "bdot_mag"}, "start_mode": "detumble"}}, "path": "fsw.algorithms.detumble", "value": None},
                       {"op": "set", "s": {"time": {"dt_s": 0.2}}, "path": "time.dt_s", "value": None})
        self.assertEqual(got[0]["ok"], s["initial"]["rate"]["magnitude_deg_s"])
        self.assertIsNone(got[1]["ok"], "detumble_ais names no algorithm: the product's default flies")
        self.assertEqual(got[2]["ok"]["fsw"]["algorithms"], {"detumble": "bdot_mag"})
        self.assertEqual(got[2]["ok"]["fsw"]["start_mode"], s["fsw"]["start_mode"], "the rest of the section is kept")
        self.assertEqual(got[3]["ok"], {"fsw": {"start_mode": "detumble"}}, "a section left empty goes")
        self.assertEqual(got[4]["ok"], {})

    def test_fields_are_read_as_the_schema_says_and_refused_by_name(self):
        modes = next(k for k in schema()["keys"] if k["path"] == "fsw.start_mode")["values"]
        got = self.ask({"op": "parse", "type": "num", "text": " 1e3 ", "name": "time.duration_s"},
                       {"op": "parse", "type": "num", "text": "", "name": "time.duration_s"},
                       {"op": "parse", "type": "num", "text": "soon", "name": "time.dt_s"},
                       {"op": "parse", "type": "num", "text": "Infinity", "name": "time.dt_s"},
                       {"op": "parse", "type": "numorcase", "text": "case:mission.w0", "name": "r"},
                       {"op": "parse", "type": "numorcase", "text": "case:../x", "name": "r"},
                       {"op": "parse", "type": "vec3", "text": "1, 0 ,-2.5", "name": "a"},
                       {"op": "parse", "type": "vec3", "text": "1, 0", "name": "a"},
                       {"op": "parse", "type": "one_of", "text": "detumble", "name": "fsw.start_mode", "values": modes},
                       {"op": "parse", "type": "one_of", "text": "tumble", "name": "fsw.start_mode", "values": modes})
        self.assertEqual(got[0]["ok"], 1000)
        self.assertEqual(got[1]["ok"], "<none>", "blank is not given")
        self.assertEqual(got[2]["error"], 'time.dt_s: "soon" is not a number')
        self.assertIn("is not a number", got[3]["error"], "only finite numbers")
        self.assertEqual(got[4]["ok"], "case:mission.w0")
        self.assertIn("is not a case key", got[5]["error"])
        self.assertEqual(got[6]["ok"], [1, 0, -2.5])
        self.assertEqual(got[7]["error"], 'a: three numbers, x, y, z ("1, 0" has 2)')
        self.assertEqual(got[8]["ok"], "detumble")
        self.assertTrue(got[9]["error"].startswith('fsw.start_mode: "tumble" is not one of detumble, '), got[9])

    def test_the_same_flight_as_set_lines_and_what_set_cannot_say(self):
        base = scenario("detumble_ais")
        variant = json.loads(json.dumps(base))
        variant.update(id="detumble_ais_gui", label="mine")
        variant["fsw"]["algorithms"] = {"detumble": "bdot_bangbang"}
        variant["time"]["duration_s"] = 300
        variant["initial"]["rate"]["magnitude_deg_s"] = 5
        lists = json.loads(json.dumps(variant))
        lists["faults"] = [{"t_s": 10, "kind": "stuck", "device": "mag"}]
        lists["case"] = "ais_img_3u"
        del lists["time"]["record_dt_s"]
        got = self.ask({"op": "lines", "base": base, "edited": base},
                       {"op": "lines", "base": base, "edited": variant},
                       {"op": "lines", "base": base, "edited": lists})
        self.assertEqual(got[0]["ok"], {"sets": [], "not": []}, "unchanged: none")
        self.assertEqual(got[1]["ok"]["sets"], [["fsw.algorithms.detumble", "bdot_bangbang"], ["initial.rate.magnitude_deg_s", "5"], ["time.duration_s", "300"]])
        self.assertEqual(got[1]["ok"]["not"], [], "the id and the label are not flown")
        nots = got[2]["ok"]["not"]
        self.assertTrue(any(n.startswith("the case: ais_3u -> ais_img_3u") for n in nots), nots)
        self.assertTrue(any(n.startswith("faults: a list") for n in nots), nots)
        self.assertTrue(any(n.startswith("time.record_dt_s: removed") for n in nots), nots)
        settable = {k["path"] for k in schema()["keys"] if k["type"] != "list"}
        slots = set(schema()["algorithm_slots"])
        for k, _ in got[1]["ok"]["sets"]:
            self.assertTrue(k in settable or (k.startswith("fsw.algorithms.") and k.split(".")[-1] in slots), f"{k}: a key the engine takes")


if __name__ == "__main__":
    unittest.main()
