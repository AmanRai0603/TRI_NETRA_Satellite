"""The example group (S8.1, decision D5): tests/fixtures/example_group/, a small drive CI drives W1-W13 on. It is cut from the
converted design by tools/example_group.py, holds a sealed baseline release built by the repository's own tools, and three test
people whose keys were made with the page's key code (design/js/tnkeys.js) and are registered as member keys of its group file.
Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved."""
import json
import pathlib
import shutil
import sqlite3
import subprocess
import tempfile
import unittest

import _path  # puts tools/ on the import path
import design_build
import example_group as EG
import release
import tndb

ROOT = _path.ROOT
FIX = ROOT / "tests" / "fixtures" / "example_group"
KEYS_CLI = ROOT / "design" / "js" / "tnkeys_cli.mjs"
NODE = shutil.which("node")


class TheFixture(unittest.TestCase):
    def test_every_file_is_sound_and_the_baseline_release_checks(self):
        files = [f for f in FIX.rglob("*") if f.suffix in (".tndb", ".tnrel", ".tncase")]
        self.assertTrue(files)
        for f in files:
            self.assertEqual([str(p) for p in tndb.check(f)], [], f.name)
        rels = sorted(FIX.glob("groups/*/releases/*.tnrel"))
        self.assertEqual([r.parent.parent.name for r in rels], ["fdir", "fsw", "programme"])   # 3.0.0: the programme file, for its reviewers list
        for r in rels:
            self.assertEqual(release.check(r, rows={}), [], r.name)

    def test_it_is_small(self):
        self.assertLess(sum(f.stat().st_size for f in FIX.rglob("*") if f.is_file()), 2 * 1024 * 1024)

    def test_design_build_builds_it(self):
        with tempfile.TemporaryDirectory() as d:
            out = pathlib.Path(d) / "design.tndb"
            s = design_build.build(FIX, out)
            self.assertEqual(s["refused"], [])
            self.assertEqual([str(p) for p in tndb.check(out)], [])
            with sqlite3.connect(out) as c:
                self.assertEqual({r[0] for r in c.execute("SELECT id FROM design_group")}, {"fdir", "fsw", "programme"})
                self.assertGreaterEqual(c.execute("SELECT count(*) FROM design_node WHERE group_id = 'fdir'").fetchone()[0], 4)
                self.assertGreaterEqual(c.execute("SELECT count(*) FROM design_case").fetchone()[0], 1)

    def test_the_branch_has_methods_and_a_frame_and_mounts(self):
        with sqlite3.connect(FIX / "groups" / "fdir" / "fdir.group.tndb") as c:
            self.assertTrue(c.execute("SELECT count(*) FROM mount").fetchone()[0] >= 1)
            self.assertEqual(c.execute("SELECT subsystem_engineer, checker_required FROM group_frame").fetchone(), (EG.PEOPLE[0][0], 1))
        n = 0
        for f in (FIX / "groups" / "fdir" / "nodes").glob("*.node.tndb"):
            with sqlite3.connect(f) as c:
                n += c.execute("SELECT count(*) FROM block WHERE behaviour = 'method'").fetchone()[0]
        self.assertGreaterEqual(n, 3)
        for d in ("design", "daily", "integration", "issues", "results"):
            self.assertTrue((FIX / d).is_dir(), d)


@unittest.skipUnless(NODE, "node is not installed")
class TheKeys(unittest.TestCase):
    def test_three_people_their_keys_open_with_the_readme_passphrases_and_are_registered(self):
        readme = (FIX / "README.md").read_text(encoding="utf-8")
        self.assertIn("TEST ONLY", readme)
        with sqlite3.connect(FIX / "groups" / "fdir" / "fdir.group.tndb") as c:
            reg = {r[0]: tuple(r[1:]) for r in c.execute("SELECT name, role, public_key, fingerprint FROM member_key")}
        self.assertEqual(sorted(reg), sorted(n for n, _r, _p in EG.PEOPLE))
        for name, role, passphrase in EG.PEOPLE:
            self.assertIn(passphrase, readme)
            key = json.loads((FIX / "keys" / f"{EG.slug(name)}.tnkey").read_text(encoding="utf-8"))
            o = subprocess.run([NODE, str(KEYS_CLI), "unlock", json.dumps(key), passphrase], capture_output=True, text=True)
            self.assertEqual(o.stdout.strip(), key["fingerprint"], o.stdout)
            self.assertEqual(reg[name], (role, key["public_key"], key["fingerprint"]))
            bad = subprocess.run([NODE, str(KEYS_CLI), "unlock", json.dumps(key), "not the passphrase"], capture_output=True, text=True)
            self.assertTrue(bad.stdout.startswith("refused"), bad.stdout)


class TheGenerator(unittest.TestCase):
    def test_the_committed_fixture_is_what_the_script_makes(self):
        self.assertEqual(EG.check(), [])

    def test_a_database_is_compared_by_its_content_not_by_the_sqlite_library_that_wrote_it(self):
        # CI's Python carries another SQLite than a developer's: the header records the library that last wrote the file
        # (bytes 96-99), so the same rows are other bytes. The fixture is held by content; a changed row still differs.
        with tempfile.TemporaryDirectory() as d:
            a, b = pathlib.Path(d) / "a", pathlib.Path(d) / "b"
            shutil.copytree(FIX / "groups" / "fsw", a)
            shutil.copytree(FIX / "groups" / "fsw", b)
            f = b / "fsw.group.tndb"
            raw = bytearray(f.read_bytes()); raw[96:100] = (3045001).to_bytes(4, "big"); f.write_bytes(bytes(raw))
            problems = []
            EG._same(a, b, problems)
            self.assertEqual(problems, [], "the same rows written by another SQLite")
            with sqlite3.connect(f) as c:
                c.execute("UPDATE meta SET value = value || ' (changed)' WHERE key = 'id'")
            problems = []
            EG._same(a, b, problems)
            self.assertEqual(problems, ["differs: fsw.group.tndb"])


if __name__ == "__main__":
    unittest.main()
