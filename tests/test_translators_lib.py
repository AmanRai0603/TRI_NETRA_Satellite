"""The translators in the library (docs/PLAN_2_0.md S5): trinetra-pcode's Rust ports of the pseudocode
translators (engine/crates/trinetra-pcode/src/gen/, driven by `tndb translate`) write, for every package
the tools translate and for each of Rust, C and MATLAB, byte for byte the files the JavaScript writes
(design/js/pcode_gen.js, pcode_c.js, driven by design/js/pcode_cli.mjs), with the options the tools use.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest

import _path  # puts tools/ on the import path
import engine_build

_ = _path  # imported for its effect: tools/ on sys.path

ROOT = pathlib.Path(__file__).resolve().parents[1]
NODE = shutil.which("node")
CLI = ROOT / "design" / "js" / "pcode_cli.mjs"
TNDB = ROOT / "engine" / "target" / "release" / "tndb"

# each package of pseudocode: its files, in the order they are given, and each language's options (the tools' own: the
# flight build's and the relations crate's, below)
PACKAGES = {
    "physics": (sorted((ROOT / "archive" / "design-1.0" / "spec" / "physics").glob("*.pc")),
                {"rust": ["--title", "translator check"], "c": ["--lib", "pcode", "--title", "x"], "matlab": ["--pkg", "tc"]}),
    "selftest": (sorted((ROOT / "design" / "pcode_selftest").glob("*.pc")),
                 {"rust": ["--title", "translator check"], "c": ["--lib", "pcode", "--title", "x"], "matlab": ["--pkg", "tc"]}),
    "fsw": (sorted((ROOT / "fsw" / "pseudocode").glob("*.pc")),
            {"rust": ["--title", "translator check"], "c": ["--lib", "pcode", "--title", "x"], "matlab": ["--pkg", "tc"]}),
    "groups": (sorted((ROOT / "design" / "groups").glob("*.pc")),
               {"rust": ["--title", "translator check"], "c": ["--lib", "pcode", "--title", "x"], "matlab": ["--pkg", "tc"]}),
}


def tndb_translates():
    """Is the library's command built, and does it translate?"""
    if not (TNDB.is_file() and os.access(TNDB, os.X_OK)):
        return False
    r = subprocess.run([str(TNDB), "translate", "matlab-rt"], capture_output=True, timeout=120)
    return r.returncode == 0


def first_difference(js, rs):
    """Where two outputs first differ: a file one lacks, or a file's first differing line."""
    a, b = json.loads(js), json.loads(rs)
    if list(a) != list(b):
        return f"the files differ: JavaScript {list(a)}, Rust {list(b)}"
    for path in a:
        if a[path] != b[path]:
            la, lb = a[path].split("\n"), b[path].split("\n")
            n = next((i for i, (x, y) in enumerate(zip(la, lb)) if x != y), min(len(la), len(lb)))
            return (f"{path}, line {n + 1}:\n  JavaScript: {la[n] if n < len(la) else '<end>'!r}\n"
                    f"  Rust:       {lb[n] if n < len(lb) else '<end>'!r}")
    return "the same files and text, but not the same JSON"


@unittest.skipUnless(NODE, "Node.js is needed (the JavaScript translators are the reference)")
@unittest.skipUnless(tndb_translates(), "the library's command is not built with `translate` "
                     "(cd engine && cargo build --release -p trinetra-design)")
class TranslatorsInTheLibrary(unittest.TestCase):
    def same(self, args, what):
        js = subprocess.run(["node", str(CLI), *args], capture_output=True, timeout=600)
        rs = subprocess.run([str(TNDB), "translate", *args], capture_output=True, timeout=600)
        self.assertEqual(js.returncode, 0, f"{what}: the JavaScript fails: {js.stderr.decode()[-2000:]}")
        self.assertEqual(rs.returncode, 0, f"{what}: the Rust fails: {rs.stderr.decode()[-2000:]}")
        if js.stdout != rs.stdout:
            self.fail(f"{what}: {first_difference(js.stdout, rs.stdout)}")

    def test_matlab_names_that_differ_only_in_case(self):
        """A data table named as a function of its module but for the case of its letters (NUT00B beside nut00b) is
        written as NAME_data.m by both translators, and read as such; two tables whose names differ only in case are
        refused by both, by name (Windows and macOS keep one file for the two names: docs/PLAN_3_0.md A1)."""
        with tempfile.TemporaryDirectory() as t:
            ok = pathlib.Path(t) / "clash.pc"
            ok.write_text("module clash\n\ndata TAB: int[3]\n    2, 3, 5\nend\n\n"
                          "fn tab(i: int in 0 .. 2) -> v: int\n    v = TAB[i]\nend\n")
            self.same(["matlab", str(ok), "--pkg", "tc"], "a table beside a function of the same name")
            files = json.loads(subprocess.run(["node", str(CLI), "matlab", str(ok), "--pkg", "tc"], capture_output=True, timeout=120).stdout)
            self.assertIn("+clash/TAB_data.m", files)
            self.assertNotIn("+clash/TAB.m", files)
            self.assertTrue(files["+clash/TAB_data.m"].startswith("function v = TAB_data(varargin)\n"))
            self.assertIn("D__TAB = tc.clash.TAB_data();", files["+clash/tab.m"])
            bad = pathlib.Path(t) / "bad.pc"
            bad.write_text("module clash\n\ndata AB: int[2]\n    1, 2\nend\n\ndata ab: int[2]\n    3, 4\nend\n")
            for cmd in (["node", str(CLI)], [str(TNDB), "translate"]):
                r = subprocess.run([*cmd, "matlab", str(bad), "--pkg", "tc"], capture_output=True, timeout=120)
                self.assertNotEqual(r.returncode, 0, f"{cmd[0]} wrote two files Windows keeps as one")
                self.assertIn("+clash/AB_data.m and +clash/ab_data.m differ only in the case", r.stderr.decode())

    def test_every_package_in_every_language(self):
        for name, (files, opts) in PACKAGES.items():
            self.assertTrue(files, f"{name}: no .pc files")
            for lang in ("rust", "c", "matlab"):
                with self.subTest(package=name, lang=lang):
                    self.same([lang, *map(str, files), *opts[lang]], f"{name} in {lang}")

    def test_the_relations_crate_options(self):
        # the relations crate (tools/engine_build.py, S7.16): the library and the groups' modules, each relation once, as
        # files at their design paths, the Rust a module of the crate with its dispatcher, the MATLAB one package
        srcs, _moved = engine_build.relations_sources()
        with tempfile.TemporaryDirectory() as d:
            files = []
            for rel, text in srcs.items():
                f = pathlib.Path(d) / rel
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text(text, encoding="utf-8")
                files.append(str(f))
            R = engine_build.RELATIONS
            for args in (["rust", *files, "--root", "crate::gen", "--title", R["about"]], ["c", *files, "--lib", "pcode", "--title", "x"],
                         ["matlab", *files, "--pkg", R["pkg"]]):
                with self.subTest(lang=args[0]):
                    self.same(args, f"the relations crate's {args[0]}")

    def test_the_flight_build_options(self):
        # the flight build embeds the Rust as a module of the no_std flight crate and leaves out the dispatchers
        files = list(map(str, sorted((ROOT / "fsw" / "pseudocode").glob("*.pc"))))
        for args in (["rust", *files, "--root", "crate::alg", "--math", "crate::m", "--no-dispatch", "--title", "t"],
                     ["c", *files, "--lib", "adcs_alg", "--no-dispatch", "--title", "t"]):
            with self.subTest(lang=args[0]):
                self.same(args, f"the flight build's {args[0]}")

    def test_the_matlab_runtime(self):
        self.same(["matlab-rt"], "the MATLAB runtime")


if __name__ == "__main__":
    unittest.main()
