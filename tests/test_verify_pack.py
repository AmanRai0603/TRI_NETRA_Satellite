"""The Drive pack's standalone verifier (tools/verify_pack.py, docs/PLAN_3_0.md A4): copied alone into an empty folder
and run there with an isolated Python (python -I: no repository, nothing on the path), it passes a pack equal to its
manifest and finds, by name, a changed file, a missing one, one the rules forbid, one that should not be there and a
damaged design file; and tools/drive_pack.py --verify adds the design schema's checks to the same checks.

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
import drive
import drive_pack
import tndb
from _path import ROOT

_ = _path  # imported for its effect: tools/ on sys.path


class StandaloneVerifier(unittest.TestCase):
    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp())
        self.pack = self.tmp / "pack"
        (self.pack / "apps").mkdir(parents=True)
        (self.pack / "groups" / "g").mkdir(parents=True)
        (self.pack / "apps" / "TRI-NETRA.html").write_text("<!doctype html>page")
        (self.pack / "START HERE.txt").write_text("read me")
        con = sqlite3.connect(self.pack / "groups" / "g" / "g.group.tndb")
        con.execute("create table t (x integer)")
        con.executemany("insert into t values (?)", [(i,) for i in range(2000)])
        con.commit()
        con.close()
        m = drive.manifest(self.pack, "a test pack")
        for f in m["files"]:
            f["role"] = drive_pack.role(f["path"])
        man = {**m, "built_from": "test", "allowed_extra": drive_pack.ALLOWED_EXTRA, "forbidden": drive_pack.FORBIDDEN}
        (self.pack / "MANIFEST.json").write_text(json.dumps(man, indent=1))
        self.man = man
        self.alone = self.tmp / "alone"
        self.alone.mkdir()
        shutil.copy2(ROOT / "tools" / "verify_pack.py", self.alone / "verify_pack.py")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_alone(self, *args):
        return subprocess.run([sys.executable, "-I", str(self.alone / "verify_pack.py"), str(self.pack), *args],
                              cwd=self.alone, capture_output=True, text=True, timeout=120)

    def test_a_sound_pack_passes_with_nothing_but_python(self):
        r = self.run_alone("--first-upload")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("verify_pack: 3 files expected, 0 problem(s), 0 note(s)", r.stdout)
        # tools/drive_pack.py --verify is the same checks and the design schema's on top (this stand-in database is
        # sound SQLite but no design file): the repository's check finds what only the repository can
        db = self.pack / "groups" / "g" / "g.group.tndb"
        self.assertEqual(drive_pack.verify(self.pack, self.man, first_upload=True),
                         ([f"groups/g/g.group.tndb: {e}" for e in tndb.check(db)], []))
        self.assertTrue(tndb.check(db))

    def test_each_problem_by_name(self):
        (self.pack / "START HERE.txt").write_text("changed")
        (self.pack / "apps" / "TRI-NETRA.html").unlink()
        (self.pack / "groups" / "tool.py").write_text("print(1)")
        (self.pack / "stray.bin").write_bytes(b"x")
        db = self.pack / "groups" / "g" / "g.group.tndb"
        with open(db, "r+b") as fh:
            fh.seek(4096 + 10)
            fh.write(b"\xff" * 64)
        r = self.run_alone()
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        for line in ("PROBLEM: changed: START HERE.txt", "PROBLEM: missing: apps/TRI-NETRA.html",
                     "PROBLEM: must not be here: groups/tool.py", "PROBLEM: should not be here: stray.bin",
                     "PROBLEM: groups/g/g.group.tndb: ", "note: changed since the pack (people's edits): groups/g/g.group.tndb"):
            self.assertIn(line, r.stdout)

    def test_a_manifest_that_is_not_a_packs_is_refused(self):
        (self.pack / "MANIFEST.json").write_text(json.dumps({"schema": "something/1", "files": []}))
        r = self.run_alone()
        self.assertEqual(r.returncode, 1)
        self.assertIn("is not a Drive pack manifest", r.stderr)


if __name__ == "__main__":
    unittest.main()
