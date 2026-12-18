"""The page's closures, health map, range verdicts, tornado and trace to cause (design/js/health.js, run with the
pseudocode interpreter) are held equal to tools/evaluate.py and tools/health.py (docs/S8_INVENTORY.md S8.4, DR-app-001):
the two programs run on the same design database and the same evidence files, and every node's state and class, every
closure's answer, value and range verdict, every tornado's drivers and order, and every trace are compared field by field.
Run on the regression design (both cases), on the example group's built design, and on a design with a broken node.
Nothing is written into results/: both Python tools write into a temporary folder.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import math
import os
import pathlib
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest

import _path  # puts tools/ on the import path
import design_build
import evidence_files

_ = _path  # imported for its effect: tools/ on sys.path
ROOT = pathlib.Path(__file__).resolve().parents[1]
CLI = ROOT / "design" / "js" / "health_cli.mjs"
ADCS = ROOT / "engine" / "target" / "release" / "adcs"
HAVE_ENGINE = ADCS.is_file() and os.access(ADCS, os.X_OK)
REGRESSION = ROOT / "tests" / "regression"


def python_tools(design_dir, cases, out):
    """tools/evaluate.py and tools/health.py on a design folder, writing into `out`; their JSON."""
    out = pathlib.Path(out)
    for tool in ("evaluate.py", "health.py"):
        r = subprocess.run([sys.executable, str(ROOT / "tools" / tool), str(design_dir), *cases, "--out", str(out)], capture_output=True, text=True, cwd=ROOT)
        if r.returncode:
            raise AssertionError(f"{tool} failed:\n{r.stdout}\n{r.stderr}")
    return ({r["case"]: r for r in json.loads((out / "evaluation.json").read_text())},
            {r["case"]: r for r in json.loads((out / "health.json").read_text())})


def page_module(db, cases, evidence=None):
    """The page's module on the database (through node, sql.js reading the same file): {case: {evaluate, health}}."""
    cmd = ["node", str(CLI), str(db)]
    if evidence:
        cmd += ["--evidence", str(evidence)]
    r = subprocess.run(cmd + list(cases), capture_output=True, text=True, cwd=ROOT)
    if r.returncode:
        raise AssertionError(f"health_cli failed:\n{r.stderr[-3000:]}")
    return json.loads(r.stdout)


def same(a, b, where, problems, loose=()):
    """Every field equal, numbers exactly; a key in `loose` is compared as present on both sides only."""
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            if k not in a or k not in b:
                problems.append(f"{where}.{k}: only in {'python' if k in a else 'page'}")
            elif k in loose:
                continue
            else:
                same(a[k], b[k], f"{where}.{k}", problems, loose)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            problems.append(f"{where}: {len(a)} items in python, {len(b)} in the page")
        for i, (x, y) in enumerate(zip(a, b)):
            same(x, y, f"{where}[{i}]", problems, loose)
    elif isinstance(a, float) and isinstance(b, float) and math.isnan(a) and math.isnan(b):
        return
    elif a != b or (type(a) is bool) != (type(b) is bool):
        problems.append(f"{where}: python {a!r} / page {b!r}")


def compare(case, py_eval, py_health, js, problems):
    # the rows: state, value, SI value, group, label, why
    pe, je = py_eval, js["evaluate"]
    prow, jrow = {r["id"]: r for r in pe["rows"]}, {r["id"]: r for r in je["rows"]}
    if sorted(prow) != sorted(jrow):
        problems.append(f"{case}: rows differ: {sorted(set(prow) ^ set(jrow))[:5]}")
    for nid in sorted(set(prow) & set(jrow)):
        a, b = prow[nid], jrow[nid]
        # a method the interpreter stopped on says why in the words of whoever ran it (a file path of the temporary folder in the
        # tool's, none in the page's): the state and the node's name are held, not the interpreter's message
        if a["state"] == "not computed" and a["why"].split(": ")[0] == b["why"].split(": ")[0] and ": " in a["why"] and "interpreter" not in a["why"] \
                and not a["why"].startswith(("needs", "computed during", "supplied", "evidence", "the case", "its ")):
            a, b = dict(a, why=""), dict(b, why="")
        same(a, b, f"{case}.rows.{nid}", problems)
    # the closures
    same(pe["closures"], je["closures"], f"{case}.closures", problems)
    # the health map
    ph, jh = py_health, js["health"]
    jh = {k: v for k, v in jh.items() if k != "evidence"}
    same({k: v for k, v in ph.items() if k != "design"}, jh, f"{case}.health", problems)


@unittest.skipUnless(HAVE_ENGINE, "the engine (tools/engine_fresh.py REBUILD) judges the runs the tool reads")
class Regression(unittest.TestCase):
    """The regression design, both of its cases, with the evidence the repository holds."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        t = pathlib.Path(cls.tmp.name)
        cls.cases = ["ais_3u", "ais_img_3u"]
        cls.py_eval, cls.py_health = python_tools(REGRESSION, cls.cases, t / "py")
        cls.evidence = t / "evidence.json"
        cls.evidence.write_text(json.dumps(evidence_files.bundle(cls.cases)))
        cls.js = page_module(REGRESSION / "design.tndb", cls.cases, cls.evidence)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_every_row_closure_and_node_is_equal(self):
        problems = []
        for case in self.cases:
            compare(case, self.py_eval[case], self.py_health[case], self.js[case], problems)
        self.assertEqual(problems[:12], [], f"{len(problems)} differences")

    def test_what_was_compared_is_the_whole_design_and_every_kind_of_answer(self):
        n = 0
        for case in self.cases:
            h = self.py_health[case]
            n += len(h["nodes"])
            self.assertGreaterEqual(len(h["nodes"]), 650, case)
            self.assertEqual(len(self.js[case]["health"]["nodes"]), len(h["nodes"]), case)
            # at least one failing closure, with its trace and a tornado, so the comparison is not vacuous
            failing = [c for c in h["closures"] if c["verdict"] in ("part", "fails")]
            self.assertTrue(failing, f"{case}: a closure that does not close")
            self.assertTrue(any(c.get("tornado") for c in failing), f"{case}: a tornado")
            self.assertTrue(any(c.get("cause") for c in failing), f"{case}: a trace")
            blocked = [c for c in h["closures"] if c["verdict"] == "blocked"]
            self.assertTrue(blocked and all(c["cause"] for c in blocked), f"{case}: a blocked closure names its causes")
            self.assertIn("computed", {r["state"] for r in self.py_eval[case]["rows"]})
            self.assertIn("evidence", {r["state"] for r in self.py_eval[case]["rows"]})
        self.assertGreaterEqual(n, 1300)

    def test_a_closure_that_answers_has_its_verdict_of_the_runs(self):
        for case in self.cases:
            ver = [c for c in self.js[case]["evaluate"]["closures"] if c["id"].endswith("_verified") and "verdict" in c]
            self.assertTrue(ver, case)
            for c in ver:
                self.assertIn(c["answer"], ("pass", "fail", "not demonstrated"))

    def test_no_evidence_is_said_by_name_and_never_invented(self):
        js = page_module(REGRESSION / "design.tndb", ["ais_3u"])["ais_3u"]
        rows = {r["id"]: r for r in js["evaluate"]["rows"]}
        needs = [r for r in rows.values() if r["why"].startswith("evidence not in the opened design")]
        self.assertTrue(needs)
        self.assertNotIn("evidence", {r["state"] for r in rows.values()})
        for r in needs:
            self.assertIn(r["id"], r["why"])
            self.assertEqual(r["state"], "not computed")
        self.assertFalse([c for c in js["evaluate"]["closures"] if "verdict" in c], "no verdict of runs without runs")
        for c in js["health"]["closures"]:
            self.assertIn(c["verdict"], ("blocked", "whole", "fails"))
        # the other rows are what they are with the evidence: the evidence changes only what the runs give
        full = {r["id"]: r for r in self.js["ais_3u"]["evaluate"]["rows"]}
        for nid, r in rows.items():
            if full[nid]["state"] != "evidence" and not r["why"].startswith("evidence not in"):
                self.assertEqual((r["state"], r["si"], r["value"]), (full[nid]["state"], full[nid]["si"], full[nid]["value"]), nid)


class ExampleGroup(unittest.TestCase):
    """The example group's built design: a small design with no plan of its own, so no closure, and every row said why not."""

    def test_equal_on_the_built_design(self):
        with tempfile.TemporaryDirectory() as t:
            t = pathlib.Path(t)
            (t / "design").mkdir()
            design_build.main([str(ROOT / "tests" / "fixtures" / "example_group"), "--out", str(t / "design" / "design.tndb")])
            with sqlite3.connect(t / "design" / "design.tndb") as c:
                cases = [x for (x,) in c.execute("SELECT DISTINCT case_id FROM design_case ORDER BY case_id") if x != "case_template"]
            self.assertTrue(cases)
            py_eval, py_health = python_tools(t / "design", cases, t / "py")
            js = page_module(t / "design" / "design.tndb", cases)
            problems = []
            for case in cases:
                compare(case, py_eval[case], py_health[case], js[case], problems)
                self.assertEqual(len(js[case]["health"]["nodes"]), 7)
                self.assertEqual(js[case]["evaluate"]["closures"], [], "a design with no KPI plan has no closures to answer")
            self.assertEqual(problems, [])


@unittest.skipUnless(HAVE_ENGINE, "the engine judges the runs the tool reads")
class Broken(unittest.TestCase):
    """tests/test_design_build.py's case: m2_4's method broken, it refuses, and what reads it is blocked and names it."""

    def test_a_broken_node_is_traced_to_by_name_and_equal(self):
        with tempfile.TemporaryDirectory() as t:
            t = pathlib.Path(t)
            (t / "broken").mkdir()
            shutil.copy(REGRESSION / "design.tndb", t / "broken" / "design.tndb")
            with sqlite3.connect(t / "broken" / "design.tndb") as c:
                x = json.loads(c.execute("SELECT content FROM design_node WHERE id = 'm2_4'").fetchone()[0])
                x["body"]["content"] = [r if (r[0], r[1]) != ("code", "pseudocode") else [r[0], r[1], r[2].replace("fn ", "fn (", 1), r[3]]
                                        for r in x["body"]["content"]]
                c.execute("UPDATE design_node SET content = ? WHERE id = 'm2_4'", (json.dumps(x),))
            ev = t / "evidence.json"
            ev.write_text(json.dumps(evidence_files.bundle(["ais_3u"])))
            py_eval, py_health = python_tools(t / "broken", ["ais_3u"], t / "py")
            js = page_module(t / "broken" / "design.tndb", ["ais_3u"], ev)
            problems = []
            compare("ais_3u", py_eval["ais_3u"], py_health["ais_3u"], js["ais_3u"], problems)
            self.assertEqual(problems[:8], [], f"{len(problems)} differences")
            by = {n["id"]: n for n in js["ais_3u"]["health"]["nodes"]}
            self.assertEqual(by["m2_4"]["health"], "refused", by["m2_4"]["why"])
            downstream = {n["id"] for n in js["ais_3u"]["health"]["nodes"] if n["health"] == "blocked" and "m2_4" in n["cause"]}
            self.assertGreaterEqual(downstream, {"m2_5", "m3_0", "m3_1", "m3_4", "gd_0"})
            whole = page_module(REGRESSION / "design.tndb", ["ais_3u"], ev)["ais_3u"]["health"]["nodes"]
            before = {n["id"]: n["health"] for n in whole}
            for n in ("m2_5", "m3_0", "m3_1", "m3_4", "gd_0"):
                self.assertNotEqual(before[n], "blocked", f"{n} computed before m2_4 broke")


class Toml(unittest.TestCase):
    """The page reads the plan files with its own small reader; it reads every one the design holds as tomllib does."""

    def test_the_plan_files_read_alike(self):
        import tomllib
        import from_design
        held = from_design._held(str(REGRESSION / "design.tndb"))
        want = {p: tomllib.loads(held[p]) for p in ("spec/plan/kpis.toml", "spec/plan/case_inputs.toml")}
        r = subprocess.run(["node", "--input-type=module", "-e",
                            "import {parseToml} from './design/js/health.js'; import fs from 'node:fs';"
                            "const t = JSON.parse(fs.readFileSync(0, 'utf8')); const o = {};"
                            "for (const [k, v] of Object.entries(t)) o[k] = parseToml(v); console.log(JSON.stringify(o));"],
                           input=json.dumps({p: held[p] for p in want}), capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        got = json.loads(r.stdout)
        problems = []
        same(want, got, "toml", problems)
        self.assertEqual(problems[:5], [])

    def test_a_line_it_does_not_read_is_refused_by_its_number(self):
        r = subprocess.run(["node", "--input-type=module", "-e",
                            "import {parseToml} from './design/js/health.js';"
                            "try { parseToml('a = 1\\n[x.y]\\n'); } catch (e) { console.log(e.message); }"], capture_output=True, text=True, cwd=ROOT)
        self.assertIn("line 2", r.stdout)


class Toolbox(unittest.TestCase):
    def test_the_page_carries_the_toolbox_as_the_repository_has_it(self):
        self.assertEqual(evidence_files.main(["toolbox", "--check"]), 0)


if __name__ == "__main__":
    unittest.main()
