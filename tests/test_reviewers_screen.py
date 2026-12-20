"""3.0.0 D7: the reviewers list on the Review screen (design/js/reviewers.js). Under Node (tests/js/reviewers.test.mjs) the programme
manager adds a design reviewer from their key file, that reviewer adds a code reviewer, and the refusals hold; in Chromium
(tests/browser/reviewers.test.mjs) the same is done through the screen. Then the library is held to what the page wrote: tndb
add-reviewer accepts a row signed by the reviewer the page added (so the chain the page wrote holds in keys.rs too), and refuses
it once a row the page wrote is altered.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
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
import pages

ROOT = _path.ROOT
NODE = shutil.which("node")
EXAMPLE = ROOT / "tests" / "fixtures" / "example_group"
TNDB = ROOT / "engine" / "target" / "release" / "tndb"
PROGRAMME = pathlib.Path("groups") / "programme" / "programme.group.tndb"
PLAYWRIGHT = next((pathlib.Path(p) for p in (os.environ.get("PLAYWRIGHT_MODULE"), "/opt/node22/lib/node_modules/playwright/index.mjs")
                   if p and pathlib.Path(p).is_file()), None)
KEYS = {k: {"name": n, "key": str(EXAMPLE / "keys" / f"{f}.tnkey"), "passphrase": p} for k, n, p, f in (
    ("owner", "Test Owner", "test-only owner passphrase", "test_owner"), ("engineer", "Test Engineer", "test-only engineer passphrase", "test_engineer"),
    ("second", "Test Second", "test-only second passphrase", "test_second"))}


def library_add(drive, adder, person, kind):
    """tndb add-reviewer on the drive's programme file: person added as kind, signed with adder's key. (returncode, output)."""
    r = subprocess.run([str(TNDB), "add-reviewer", str(drive / PROGRAMME), "--name", KEYS[person]["name"], "--kind", kind,
                        "--reviewer", KEYS[person]["key"], "--key", KEYS[adder]["key"], "--at", "2026-12-20T11:00:00Z"],
                       capture_output=True, text=True, timeout=120, env={**os.environ, "TNDB_PASSPHRASE": KEYS[adder]["passphrase"]})
    return r.returncode, r.stdout + r.stderr


def rows(drive):
    with sqlite3.connect(drive / PROGRAMME) as c:
        return c.execute("SELECT name, kind, added_by FROM reviewer ORDER BY added_at, name, kind").fetchall()


@unittest.skipUnless(NODE, "Node.js is needed for the page's code")
class ReviewersList(unittest.TestCase):
    def test_added_in_the_page_and_held_by_the_library(self):
        with tempfile.TemporaryDirectory() as d:
            drive = pathlib.Path(d) / "drive"
            shutil.copytree(EXAMPLE, drive)
            r = subprocess.run([NODE, str(ROOT / "tests" / "js" / "reviewers.test.mjs"), str(drive)], capture_output=True, text=True, timeout=600)
            sys.stdout.write(r.stdout[-3000:])
            self.assertEqual(r.returncode, 0, r.stdout[-5000:] + r.stderr[-2000:])
            self.assertEqual(rows(drive), [("Test Owner", "design", "Test Owner"), ("Test Engineer", "design", "Test Owner"), ("Test Second", "code", "Test Engineer")])
            if not TNDB.is_file():
                self.skipTest("the library's command is not built (cargo build --release -p trinetra-design)")
            self.assertEqual(subprocess.run([str(TNDB), "check", str(drive / PROGRAMME)], capture_output=True).returncode, 0)
            # the code reviewer the page added (by a reviewer the page added) adds someone with the library: the chain holds in keys.rs
            rc, out = library_add(drive, "second", "owner", "code")
            self.assertEqual(rc, 0, out)
            self.assertEqual(rows(drive)[-1], ("Test Owner", "code", "Test Second"))

    def test_the_library_refuses_a_chain_the_page_wrote_once_altered(self):
        with tempfile.TemporaryDirectory() as d:
            drive = pathlib.Path(d) / "drive"
            shutil.copytree(EXAMPLE, drive)
            r = subprocess.run([NODE, str(ROOT / "tests" / "js" / "reviewers.test.mjs"), str(drive)], capture_output=True, text=True, timeout=600)
            self.assertEqual(r.returncode, 0, r.stdout[-5000:] + r.stderr[-2000:])
            if not TNDB.is_file():
                self.skipTest("the library's command is not built (cargo build --release -p trinetra-design)")
            with sqlite3.connect(drive / PROGRAMME) as c:     # Test Engineer's row now says code: its signature no longer covers it
                c.execute("UPDATE reviewer SET kind = 'code' WHERE name = 'Test Engineer'")
            rc, out = library_add(drive, "second", "owner", "code")
            self.assertNotEqual(rc, 0, out)
            self.assertIn("not added", out)


@unittest.skipUnless(NODE and PLAYWRIGHT, "Node.js and Playwright (with its Chromium) are needed for the browser test")
@unittest.skipUnless(TNDB.is_file(), "the library's command is not built (cargo build --release -p trinetra-design)")
class ReviewersBrowser(unittest.TestCase):
    """D7 in Chromium from file://: the programme manager adds a design reviewer from their key file on the Review screen."""

    def test_add_a_reviewer_in_the_page(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            drive, out = d / "drive", d / "out"
            shutil.copytree(EXAMPLE, drive)
            design_build.build(drive, drive / "design.tndb")
            page = pages.build(d / "pages")["shell"][0]
            fp = json.loads((EXAMPLE / "keys" / "test_engineer.tnkey").read_text())["fingerprint"]
            readable = " ".join(fp[i:i + 4] for i in range(0, 32, 4))
            (d / "expect.json").write_text(json.dumps({"drive": str(drive), "out": str(out), "keys": KEYS, "engineerFingerprint": readable}))
            r = subprocess.run([NODE, str(ROOT / "tests" / "browser" / "reviewers.test.mjs"), str(page), str(d / "expect.json")],
                               capture_output=True, text=True, timeout=1800, env={**os.environ, "PLAYWRIGHT_MODULE": str(PLAYWRIGHT)})
            sys.stdout.write(r.stdout[-3000:])
            self.assertEqual(r.returncode, 0, r.stdout[-5000:] + r.stderr[-2000:])
            added = out / "added"
            self.assertEqual(rows(added), [("Test Owner", "design", "Test Owner"), ("Test Engineer", "design", "Test Owner")])
            # the reviewer the page added adds another with the library: the row the page signed holds in keys.rs
            rc, text = library_add(added, "engineer", "second", "code")
            self.assertEqual(rc, 0, text)


if __name__ == "__main__":
    unittest.main()
