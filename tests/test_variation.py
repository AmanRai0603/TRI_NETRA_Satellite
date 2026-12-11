"""A variation of a case and its impact (docs/S8_INVENTORY.md S8.7, decision D4 / DR-app-004), through the page's own module
(design/js/variation.js, run by design/js/variation_cli.mjs under Node, sql.js reading the same files):

- the .tncase it writes is a case file the schema knows (tools/tndb.py check), names its base case and the design it was made on,
  holds only the lines it changes, and keeps them as --set lines; reading it back gives the same variation;
- what it cannot be is refused by name, never guessed (a key that is none of a case row, a stated node or a run setting; a case's
  meta rows; a word for a number; a range that does not hold its value; a range on a node or a setting; a key given twice; a base
  the design does not hold; a file that is a base case, not a variation);
- its impact on the closures and the nodes equals tools/health.py run on a copy of the design with the variation's rows written in
  (the oracle is the Python tool on a database changed here with sqlite, never the page's code); the closures it says moved are
  exactly those health.py answers differently on the two designs; a run setting moves no closure and says it acts on the run only;
- its impact on the budgets equals tests/system_expect.py on that copy: the limits the variation changes, the verdicts that follow.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import pathlib
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest

import _path  # puts tools/ on the import path
import evidence_files
import tndb

_ = _path  # imported for its effect: tools/ on sys.path
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
import system_expect  # noqa: E402

CLI = ROOT / "design" / "js" / "variation_cli.mjs"
REGRESSION = ROOT / "tests" / "regression" / "design.tndb"
NODE = shutil.which("node")
CASE = "ais_3u"


def cli(*args):
    return subprocess.run([NODE, str(CLI), *map(str, args)], capture_output=True, text=True, cwd=ROOT, timeout=300)


def make(out, lines, vid="ape_tight", base=CASE, scenario="nadir_hold_ais", design=REGRESSION):
    return cli("make", design, out, "--id", vid, "--base", base, "--scenario", scenario, "--label", "a tighter pointing",
               "--by", "Test Person", "--at", "2026-12-07T10:00:00Z", "--lines", json.dumps(lines))


def fingerprint(db):
    with sqlite3.connect(db) as c:
        return dict(c.execute("SELECT key, value FROM meta"))["inputs_fingerprint"]


def applied_copy(src, dst, base, lines):
    """The design with the variation's case rows and stated nodes written in, by sqlite here: the oracle's input."""
    shutil.copy(src, dst)
    with sqlite3.connect(dst) as c:
        for ln in lines:
            hit = c.execute("SELECT count(*) FROM design_case WHERE case_id = ? AND key = ?", (base, ln["key"])).fetchone()[0]
            if hit:
                for col in ("value", "lo", "hi"):
                    if ln.get(col, "") != "":
                        c.execute(f'UPDATE design_case SET "{col}" = ? WHERE case_id = ? AND key = ?', (ln[col], base, ln["key"]))
                continue
            row = c.execute("SELECT content FROM design_node WHERE id = ?", (ln["key"],)).fetchone()
            if row:
                doc = json.loads(row[0])
                for r in doc["body"]["content"]:
                    if r[0] == "value" and r[1] == "number":
                        r[2] = ln["value"]
                c.execute("UPDATE design_node SET content = ? WHERE id = ?", (json.dumps(doc), ln["key"]))
    return dst


def health_py(design_dir, out):
    r = subprocess.run([sys.executable, str(ROOT / "tools" / "health.py"), str(design_dir), CASE, "--out", str(out)], capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0, r.stdout + r.stderr
    return {h["case"]: h for h in json.loads((pathlib.Path(out) / "health.json").read_text())}[CASE]


@unittest.skipUnless(NODE, "Node.js runs the page's module")
class VariationFile(unittest.TestCase):
    LINES = [{"key": "req.ape", "value": "0.3"}, {"key": "orbit.alt", "value": "520", "lo": "500", "hi": "560"},
             {"key": "fsw_tune_mtq_wn", "value": "0.01"}, {"key": "fsw.bdot_gain_scale", "value": "2"}]

    def test_the_file_names_its_base_and_design_and_holds_only_its_changes_as_set_lines(self):
        with tempfile.TemporaryDirectory() as d:
            out = pathlib.Path(d) / "ape_tight.tncase"
            r = make(out, self.LINES)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(tndb.check(out), [], "a case file the schema knows")
            with sqlite3.connect(out) as c:
                meta = dict(c.execute("SELECT key, value FROM meta"))
                info = c.execute("SELECT id, base, label, scenario FROM case_info").fetchall()
                lines = c.execute('SELECT section, "key", value, lo, hi, node, line FROM case_line ORDER BY ord').fetchall()
                src = c.execute("SELECT name, format, text FROM case_source").fetchall()
                rev = c.execute("SELECT n, at, by FROM revision").fetchall()
            self.assertEqual(meta["format"], "case")
            self.assertEqual(meta["id"], "ape_tight")
            self.assertEqual(meta["made_on_design"], fingerprint(REGRESSION), "the design it was made on")
            self.assertEqual(info, [("ape_tight", CASE, "a tighter pointing", "nadir_hold_ais")])
            self.assertEqual([x[1] for x in lines], [x["key"] for x in self.LINES], "only the lines it changes, in order")
            with sqlite3.connect(REGRESSION) as c:
                row = dict((k, (s, n)) for k, s, n in c.execute("SELECT key, section, node FROM design_case WHERE case_id = ?", (CASE,)))
            self.assertEqual(lines[0][0], row["req.ape"][0])
            self.assertEqual(lines[0][5], row["req.ape"][1], "a case row names the node that declares it")
            self.assertEqual(lines[1][2:5], ("520", "500", "560"), "a value and its range")
            self.assertEqual(lines[2][5], "fsw_tune_mtq_wn")
            self.assertEqual(lines[3][0], "fsw")
            sets = [x[6] for x in lines]
            self.assertEqual(sets, ["req.ape=0.3", "orbit.alt=520 [500, 560]", "fsw_tune_mtq_wn=0.01", "fsw.bdot_gain_scale=2"])
            self.assertEqual(src, [("ape_tight.set", "set", "\n".join(sets) + "\n")], "kept whole as --set lines")
            self.assertEqual(rev, [(1, "2026-12-07T10:00:00Z", "Test Person")])
            back = cli("read", out)
            self.assertEqual(back.returncode, 0, back.stderr)
            v = json.loads(back.stdout)
            self.assertEqual((v["id"], v["base"], v["scenario"], v["design"]), ("ape_tight", CASE, "nadir_hold_ais", fingerprint(REGRESSION)))
            self.assertEqual([(x["key"], x["value"], x["lo"], x["hi"]) for x in v["lines"]],
                             [(x["key"], x["value"], x.get("lo", ""), x.get("hi", "")) for x in self.LINES])
            self.assertEqual([x["kind"] for x in v["lines"]], ["case", "case", "node", "setting"])

    def test_what_a_variation_cannot_be_is_refused_by_name(self):
        bad = [([{"key": "no_such_key", "value": "1"}], ["no_such_key", "not a row of the case ais_3u", "stated node", "run setting"]),
               ([{"key": "meta.case_id", "value": "x"}], ["meta.case_id", "what the case is"]),
               ([{"key": "req.ape", "value": "tight"}], ["req.ape", "not a number"]),
               ([{"key": "orbit.alt", "value": "600", "lo": "500", "hi": "560"}], ["orbit.alt", "600", "outside its range"]),
               ([{"key": "orbit.alt", "lo": "560", "hi": "500"}], ["orbit.alt", "low end", "above"]),
               ([{"key": "fsw_tune_mtq_wn", "value": "0.01", "lo": "0.001"}], ["fsw_tune_mtq_wn", "node", "range"]),
               ([{"key": "fsw.bdot_gain_scale", "value": "2", "hi": "3"}], ["fsw.bdot_gain_scale", "setting", "range"]),
               ([{"key": "req.ape", "value": "1"}, {"key": "req.ape", "value": "2"}], ["req.ape", "twice"]),
               ([{"key": "req.ape"}], ["req.ape", "changes nothing"]),
               ([{"key": "p1k_0", "value": "1"}], ["p1k_0", "req.ape"]),
               ([], ["changes nothing"])]
        with tempfile.TemporaryDirectory() as d:
            for i, (lines, words) in enumerate(bad):
                out = pathlib.Path(d) / f"v{i}.tncase"
                r = make(out, lines)
                self.assertNotEqual(r.returncode, 0, lines)
                for w in words:
                    self.assertIn(w, r.stderr, f"{lines}: {r.stderr}")
                self.assertFalse(out.exists(), "nothing is written when it is refused")
            for args, words in [(dict(base="no_such_case"), ["no_such_case", "no case"]), (dict(base="case_template"), ["case_template"]),
                                (dict(vid="ais_3u"), ["ais_3u", "a case of the design"]), (dict(vid="../x"), ["../x", "not an id"])]:
                r = make(pathlib.Path(d) / "x.tncase", [{"key": "req.ape", "value": "1"}], **args)
                self.assertNotEqual(r.returncode, 0, args)
                for w in words:
                    self.assertIn(w, r.stderr, f"{args}: {r.stderr}")
            # a base case's own file is not a variation
            r = cli("read", ROOT / "tests" / "fixtures" / "example_group" / "cases" / "ais_3u.tncase")
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("a base case", r.stderr)
            # a file that is not a case file
            r = cli("read", REGRESSION)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("not a case file", r.stderr)


@unittest.skipUnless(NODE, "Node.js runs the page's module")
class VariationImpact(unittest.TestCase):

    def test_the_closures_and_nodes_that_move_equal_health_py_on_the_design_with_the_variation_in(self):
        lines = [{"key": "req.ape", "value": "0.3"}, {"key": "req.pavg", "value": "1.5"}, {"key": "fsw_tune_mtq_wn", "value": "0.01"},
                 {"key": "fsw.bdot_gain_scale", "value": "2"}]
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / "evidence.json").write_text(json.dumps(evidence_files.bundle([CASE])))
            f = d / "v.tncase"
            r = make(f, lines)
            self.assertEqual(r.returncode, 0, r.stderr)
            r = cli("impact", REGRESSION, f, "--evidence", d / "evidence.json")
            self.assertEqual(r.returncode, 0, r.stderr)
            got = json.loads(r.stdout)
            (d / "base").mkdir()
            shutil.copy(REGRESSION, d / "base" / "design.tndb")
            (d / "var").mkdir()
            applied_copy(REGRESSION, d / "var" / "design.tndb", CASE, lines)
            before, after = health_py(d / "base", d / "out_base"), health_py(d / "var", d / "out_var")
            want_b, want_a = {c["id"]: c for c in before["closures"]}, {c["id"]: c for c in after["closures"]}
            shown = {c["id"]: c for c in got["closures"]}
            self.assertEqual(set(shown), set(want_a), "every closure is listed")
            for cid, c in shown.items():
                for side, want in (("before", want_b[cid]), ("after", want_a[cid])):
                    self.assertEqual((c[side]["answer"], c[side]["verdict"], c[side]["why"]), (want["answer"], want["verdict"], want["why"]), f"{cid} {side}")
            moved = sorted(cid for cid in want_a if (want_a[cid]["answer"], want_a[cid]["verdict"], want_a[cid]["why"]) != (want_b[cid]["answer"], want_b[cid]["verdict"], want_b[cid]["why"]))
            self.assertEqual(sorted(cid for cid, c in shown.items() if c["moved"]), moved, "the closures it says moved are those health.py answers differently")
            self.assertIn("kpi_absolute_pointing_error_ape_verified", moved)
            self.assertEqual(shown["kpi_absolute_pointing_error_ape_verified"]["after"]["answer"], "fail")
            nb, na = {n["id"]: n for n in before["nodes"]}, {n["id"]: n for n in after["nodes"]}
            moved_nodes = sorted(i for i in na if (na[i]["health"], na[i]["value"]) != (nb[i]["health"], nb[i]["value"]))
            self.assertEqual(sorted(n["id"] for n in got["nodes"]), moved_nodes, "the nodes listed are those whose value or health moved")
            for n in got["nodes"]:
                self.assertEqual((n["before"]["health"], n["before"]["value"], n["after"]["health"], n["after"]["value"]),
                                 (nb[n["id"]]["health"], nb[n["id"]]["value"], na[n["id"]]["health"], na[n["id"]]["value"]), n["id"])
            self.assertEqual(got["adcs"], {"before": before["adcs"], "after": after["adcs"]})
            acts = {x["key"]: x["acts"] for x in got["lines"]}
            self.assertEqual(acts["fsw.bdot_gain_scale"], "the run only")
            self.assertIn("closures", acts["req.ape"])
            self.assertIn("the run", acts["req.ape"])
            self.assertIn("not the run", acts["fsw_tune_mtq_wn"], "a stated node is not flown: said by name")

    def test_a_setting_alone_moves_no_closure(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / "evidence.json").write_text(json.dumps(evidence_files.bundle([CASE])))
            f = d / "s.tncase"
            self.assertEqual(make(f, [{"key": "fsw.bdot_gain_scale", "value": "2"}]).returncode, 0)
            got = json.loads(cli("impact", REGRESSION, f, "--evidence", d / "evidence.json").stdout)
            self.assertEqual([c["id"] for c in got["closures"] if c["moved"]], [])
            self.assertEqual(got["nodes"], [])
            self.assertEqual([b["id"] for b in got["budgets"] if b["moved"]], [])

    def test_the_budgets_that_move_equal_system_expect_on_the_design_with_the_variation_in(self):
        lines = [{"key": "req.pavg", "value": "1.5"}, {"key": "req.ake", "value": "0.1"}]
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / "evidence.json").write_text(json.dumps(evidence_files.bundle([CASE])))
            f = d / "b.tncase"
            self.assertEqual(make(f, lines).returncode, 0)
            r = cli("impact", REGRESSION, f, "--evidence", d / "evidence.json")
            self.assertEqual(r.returncode, 0, r.stderr)
            got = json.loads(r.stdout)
            applied = applied_copy(REGRESSION, d / "var.tndb", CASE, lines)
            _, scenario, want_b = system_expect.lines(REGRESSION, CASE, got["scenario"])
            _, _, want_a = system_expect.lines(applied, CASE, scenario)
            wb, wa = {x["id"]: x for x in want_b}, {x["id"]: x for x in want_a}
            shown = {b["id"]: b for b in got["budgets"]}
            self.assertEqual(set(shown), set(wa))
            for i, b in shown.items():
                for side, w in (("before", wb[i]), ("after", wa[i])):
                    self.assertEqual(b[side]["verdict"], w["verdict"], f"{i} {side}")
                    if w["limit"] is not None:
                        self.assertAlmostEqual(b[side]["limit"], w["limit"], places=12, msg=f"{i} {side}")
                    if w["margin"] is not None:
                        self.assertAlmostEqual(b[side]["margin"], w["margin"], places=9, msg=f"{i} {side}")
            moved = sorted(i for i in wa if (wa[i]["limit"], wa[i]["verdict"], wa[i]["margin"]) != (wb[i]["limit"], wb[i]["verdict"], wb[i]["margin"]))
            self.assertEqual(sorted(i for i, b in shown.items() if b["moved"]), moved)
            self.assertIn("power_flown_avg", moved)
            self.assertEqual(shown["power_flown_avg"]["after"]["verdict"], "over the limit")

    def test_a_flown_pair_judges_the_kpis_and_the_flight_software_budget_from_the_runs(self):
        """Given the base run's and the variation's run's manifests (as the app keeps them), the KPI table is each metric of the two
        runs side by side, and the budget's flown lines (power, pointing, CPU, deadline) read the two soft-OILS runs, not the design's."""
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / "evidence.json").write_text(json.dumps(evidence_files.bundle([CASE])))
            f = d / "s.tncase"
            self.assertEqual(make(f, [{"key": "fsw.bdot_gain_scale", "value": "2"}]).returncode, 0)

            def man(cpu, ape, power, ok):
                return {"metrics": [{"id": "ape_los_p9973", "value": ape, "unit": "deg", "req": 10.0, "pass": 1},
                                    {"id": "power_mean", "value": power, "unit": "W", "req": 2.0, "pass": ok},
                                    {"id": "detumble_time", "value": None, "unit": "min", "req": None, "pass": None}],
                        "oils": {"cpu_load_mean": cpu, "cpu_load_max": 2 * cpu, "worst_case_margin_s": 0.02, "overruns": 0, "deadline_s": 0.05, "ticks": 100, "time_base": "qemu"}}
            runs = {"base": {"run": "app/b", "manifest": man(0.03, 0.2, 1.8, 1)}, "variation": {"run": "app/v", "manifest": man(0.05, 0.25, 2.1, 0)}}
            (d / "runs.json").write_text(json.dumps(runs))
            got = json.loads(cli("impact", REGRESSION, f, "--evidence", d / "evidence.json", "--runs", d / "runs.json").stdout)
            k = {x["id"]: x for x in got["kpis"]}
            self.assertEqual(set(k), {"ape_los_p9973", "power_mean", "detumble_time"})
            self.assertEqual((k["power_mean"]["before"]["value"], k["power_mean"]["after"]["value"], k["power_mean"]["before"]["pass"], k["power_mean"]["after"]["pass"]), (1.8, 2.1, 1, 0))
            self.assertAlmostEqual(k["power_mean"]["change"], 0.3, places=12)
            self.assertTrue(k["power_mean"]["moved"] and k["ape_los_p9973"]["moved"])
            self.assertFalse(k["detumble_time"]["moved"], "no value on either side moves nothing")
            b = {x["id"]: x for x in got["budgets"]}
            self.assertAlmostEqual(b["fsw_cpu_mean"]["before"]["value"], 0.03, places=12)
            self.assertAlmostEqual(b["fsw_cpu_mean"]["after"]["value"], 0.05, places=12)
            self.assertEqual(b["power_flown_avg"]["after"]["verdict"], "over the limit")
            self.assertIn("app/v", b["fsw_cpu_mean"]["after"]["source"])


if __name__ == "__main__":
    unittest.main()
