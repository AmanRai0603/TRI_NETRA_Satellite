"""A method's module compiled with only the modules its code.uses names (and theirs, in turn) resolves every call
and checks clean (release 3.0 C4.1: fsw_allocation, fsw_steplaws and nav_onboard_orbit called functions of modules
they did not name; lib_spec_physics_env's dipole.pc read a constant of one, and act/coilaxes.pc and act/coildisp.pc
sized arrays by ACT_NS of act/coilset.pc); the checker refuses a call no module given
defines, so compile() hands no program on to the interpreter or a translator; and the MATLAB translator translates
lib_spec_physics_env's dipole.pc with its uses, as the C and Rust translators do.
Runs design/js/pcode.js under Node on the regression design; skipped where Node is not installed.
Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import pathlib
import shutil
import subprocess
import tempfile
import unittest

import _path  # puts tools/ on the import path
import evaluate
import pcode

_ = _path  # imported for its effect: tools/ on sys.path

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / "tests" / "regression"
NODE = shutil.which("node")
JS = (ROOT / "design" / "js").as_uri()

# compiles each node's files ({node: {path: text}} on stdin): {node: [problem, ...]} of every check problem, and
# whether compile() handed a program on despite one
COMPILE_ALL = """
import { compile } from "%s/pcode.js";
let s = ""; process.stdin.on("data", (d) => { s += d; }).on("end", () => {
  const out = {};
  for (const [nid, files] of Object.entries(JSON.parse(s))) {
    const c = compile(Object.entries(files).map(([file, text]) => ({ file, text })));
    out[nid] = { problems: c.errors.map((e) => `${e.where()}: ${e.message}`), program: !!c.program };
  }
  process.stdout.write(JSON.stringify(out));
});
""" % JS


def node_files():
    """{node: {path: text}} of every node with a method: its module and the modules its code.uses names, in turn,
    resolved as tools/evaluate.py (and design/js/health.js) resolve them."""
    nodes, _src = evaluate.load_design(D)
    by_path = {(n["origin"].get("code.pseudocode") or "").split(" ")[0]: n for n in nodes.values() if n["content"].get("code.pseudocode")}
    return {nid: evaluate._files(n, by_path, D) for nid, n in sorted(nodes.items()) if n["content"].get("code.pseudocode")}


def compile_all(files):
    with tempfile.TemporaryDirectory() as t:
        script = pathlib.Path(t) / "compile_all.mjs"
        script.write_text(COMPILE_ALL)
        r = subprocess.run([NODE, str(script)], input=json.dumps(files), capture_output=True, text=True, timeout=600)
    if r.returncode:
        raise AssertionError(r.stderr)
    return json.loads(r.stdout)


@unittest.skipUnless(NODE, "Node.js is not installed")
class DeclaredUses(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = node_files()
        cls.got = compile_all(cls.files)

    def test_every_call_resolves_with_the_declared_uses(self):
        bad = {nid: [p for p in r["problems"] if " no function " in f" {p.split(': ', 1)[1]}" or ": no module " in p]
               for nid, r in self.got.items()}
        bad = {k: v for k, v in bad.items() if v}
        self.assertEqual(bad, {}, "a node's code calls a function no module its code.uses names defines")

    def test_every_node_checks_clean_with_the_declared_uses(self):
        # a constant of a module not named is refused as a call is (C4.1: ACT_NS of act/coilset.pc)
        bad = {nid: r["problems"][:3] for nid, r in self.got.items() if r["problems"]}
        self.assertEqual(bad, {}, "a node's code needs a module its code.uses does not name")

    def test_the_nodes_found_in_c4_compile_clean(self):
        for nid in ("fsw_allocation", "fsw_steplaws", "nav_onboard_orbit", "lib_spec_physics_env",
                    "l3_mtq_row_05", "l3_mtq_row_12", "act_rotor_set", "sens_fine_sun"):
            with self.subTest(nid):
                self.assertEqual(self.got[nid]["problems"], [])
                self.assertTrue(self.got[nid]["program"])

    def test_no_program_is_handed_on_with_a_problem(self):
        self.assertEqual([nid for nid, r in self.got.items() if r["problems"] and r["program"]], [])

    def test_matlab_translates_the_dipole_with_its_uses(self):
        files = self.files["lib_spec_physics_env"]
        self.assertEqual(sorted(files), ["spec/physics/dipole.pc", "spec/physics/igrf14dipole.pc"])
        with tempfile.TemporaryDirectory() as t:
            paths = []
            for p, text in files.items():
                f = pathlib.Path(t) / p
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text(text, encoding="utf-8")
                paths.append(str(f))
            for lang, extra in (("matlab", ["--pkg", "tc"]), ("rust", ["--title", "dipole"]), ("c", ["--lib", "pcode", "--title", "dipole"])):
                with self.subTest(lang):
                    r = subprocess.run([NODE, str(pcode.CLI), lang, *paths, *extra], capture_output=True, text=True, timeout=120)
                    self.assertEqual(r.returncode, 0, r.stderr)
                    out = json.loads(r.stdout)
                    self.assertTrue(out)
            r = subprocess.run([NODE, str(pcode.CLI), "matlab", *paths, "--pkg", "tc"], capture_output=True, text=True, timeout=120)
            m = json.loads(r.stdout)
            self.assertIn("+env/dipole_field_equator.m", m)
            self.assertIn("6371200 / r", m["+env/dipole_field_equator.m"])      # IGRF's reference radius (S12.6b), in m
            self.assertIn("tc.igrf14dipole.IGRF14_DEGREE1()", m["+env/dipole.m"])


if __name__ == "__main__":
    unittest.main()
