"""3.0.0 D4: the Review screen's flow (design/js/review.js) on a copy of the example drive, under Node: a proposal drafted,
shared, asked for changes, shared again as version 2 and accepted writes exactly the files tests/js/review.test.mjs names; two
overlapping proposals are flagged; a decline keeps its reason; a non-reviewer's answer is refused. Then the release the accept
sealed is held by the library (tndb verify-seal against the programme file's reviewers list) and by tools/release.py.

The drive is prepared as tests/test_pages.py SealBrowser prepares it: fdir's nodes given to Test Engineer and signed by them,
no checker asked, so a group can be sealed.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import hashlib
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
NODES = ["fdir__carried", "fdir_rotor_health", "fdir_safe_mode", "fdir_sensor_health", "gq_2", "gq_3"]
AT = "2026-12-07T00:00:00Z"
# Playwright as CI installs it (PLAYWRIGHT_MODULE) or as this machine has it, as tests/test_pages.py finds it
PLAYWRIGHT = next((pathlib.Path(p) for p in (os.environ.get("PLAYWRIGHT_MODULE"), "/opt/node22/lib/node_modules/playwright/index.mjs")
                   if p and pathlib.Path(p).is_file()), None)


def tndb(*args):
    r = subprocess.run([str(TNDB), *map(str, args)], capture_output=True, text=True, timeout=300)
    return r.returncode, r.stdout + r.stderr


def sign_by_engineer(path):
    key = (EXAMPLE / "keys" / "test_engineer.tnkey").read_text()
    h = tndb("hash", path)[1].strip()
    st = {"role": "node engineer", "signer": "Test Engineer", "revision": 0, "content_hash": h, "at": "2026-12-07T09:00:00Z", "statement": "signed for the test drive"}
    sig = subprocess.run([NODE, str(ROOT / "design" / "js" / "tnkeys_cli.mjs"), "sign", key, "test-only engineer passphrase", json.dumps(st)],
                         capture_output=True, text=True, check=True).stdout.strip()
    with sqlite3.connect(path) as c:
        c.execute("INSERT INTO key_signature VALUES (1, ?, ?, ?, 0, ?, ?, ?, ?)", (st["role"], st["signer"], json.loads(key)["fingerprint"], h, st["at"], st["statement"], sig))


def prepare(drive):
    """A copy of the example drive with fdir's nodes given to Test Engineer and signed by them, no checker asked."""
    shutil.copytree(EXAMPLE, drive)
    fd = drive / "groups" / "fdir"
    with sqlite3.connect(fd / "fdir.group.tndb") as c:
        c.executemany("INSERT INTO member_node VALUES (?, 'Test Engineer', ?)", [(n, AT) for n in NODES])
        c.execute("UPDATE group_frame SET checker_required = 0")
    for n in NODES:
        p = fd / "nodes" / f"{n}.node.tndb"
        with sqlite3.connect(p) as c:
            c.execute("UPDATE node SET author = 'Test Engineer'")
        sign_by_engineer(p)
    return fd


def hashes(d):
    return {str(p.relative_to(d)): hashlib.sha256(p.read_bytes()).hexdigest() for p in d.rglob("*") if p.is_file()}


@unittest.skipUnless(NODE, "Node.js is needed")
@unittest.skipUnless(TNDB.is_file(), "the library's command is not built (cargo build --release -p trinetra-design)")
class ReviewScreen(unittest.TestCase):
    def test_draft_shared_changes_asked_version_2_accepted(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            drive = d / "drive"
            fd = prepare(drive)
            design_build.build(drive, d / "design.tndb")
            r = subprocess.run([NODE, str(ROOT / "tests" / "js" / "review.test.mjs"), str(drive), str(d / "design.tndb")],
                               capture_output=True, text=True, timeout=900)
            sys.stdout.write(r.stdout[-3000:])
            self.assertEqual(r.returncode, 0, r.stdout[-5000:] + r.stderr[-2000:])
            # the release the accept sealed: a design reviewer's seal on the programme file's list, and tools/release.py's rules
            rel = fd / "releases" / "fdir-0.2.tnrel"
            self.assertTrue(rel.is_file())
            rc, out = tndb("verify-seal", rel, drive / "groups" / "programme" / "programme.group.tndb")
            self.assertEqual((rc, out.strip()), (0, "Test Owner (design reviewer): holds"), out)
            rc, out = tndb("check-release", rel)
            self.assertEqual(rc, 0, out)
            r = subprocess.run([sys.executable, str(ROOT / "tools" / "release.py"), "check", str(fd)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            # today's design rebuilt from the drive holds the accepted value
            design_build.build(drive, d / "after.tndb")
            with sqlite3.connect(d / "after.tndb") as c:
                body = json.loads(c.execute("SELECT content FROM design_node WHERE id = 'gq_3'").fetchone()[0])["body"]
                self.assertIn(["value", "number", "118"], [r[:3] for r in body["content"]])
                self.assertEqual(c.execute("SELECT release FROM design_node WHERE id = 'gq_3'").fetchone()[0], "fdir 0.2")



@unittest.skipUnless(NODE and PLAYWRIGHT, "Node.js and Playwright (with its Chromium) are needed for the browser test")
@unittest.skipUnless(TNDB.is_file(), "the library's command is not built (cargo build --release -p trinetra-design)")
class ReviewBrowser(unittest.TestCase):
    """The plan's done-when for D4, in Chromium from file://: draft -> shared -> changes asked -> version 2 -> accepted through the
    Edit and Review screens (tests/browser/review.test.mjs), writing exactly the files named here; two overlapping proposals flagged."""

    def test_draft_to_accepted_in_the_page(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            drive, out = d / "drive", d / "out"
            prepare(drive)
            design_build.build(drive, drive / "design.tndb")
            page = pages.build(d / "pages")["shell"][0]
            keys = {k: {"name": n, "key": str(EXAMPLE / "keys" / f"{f}.tnkey"), "passphrase": p} for k, n, p, f in (
                ("owner", "Test Owner", "test-only owner passphrase", "test_owner"), ("engineer", "Test Engineer", "test-only engineer passphrase", "test_engineer"),
                ("second", "Test Second", "test-only second passphrase", "test_second"))}
            (d / "expect.json").write_text(json.dumps({"drive": str(drive), "out": str(out), "keys": keys}))
            r = subprocess.run([NODE, str(ROOT / "tests" / "browser" / "review.test.mjs"), str(page), str(d / "expect.json")],
                               capture_output=True, text=True, timeout=1800, env={**os.environ, "PLAYWRIGHT_MODULE": str(PLAYWRIGHT)})
            sys.stdout.write(r.stdout[-3000:])
            self.assertEqual(r.returncode, 0, r.stdout[-5000:] + r.stderr[-2000:])
            before, after = hashes(drive), hashes(out / "accepted")
            added = sorted(k for k in after if k not in before)
            changed = sorted(k for k in after if k in before and after[k] != before[k])
            self.assertEqual(sorted(k for k in before if k not in after), [], "nothing deleted")
            props = sorted({pathlib.Path(k).parts[1] for k in added if k.startswith("proposals/")})
            self.assertEqual(len(props), 2, added)
            first = next(p for p in props if any(k.endswith("_v2.tnproposal") for k in added if f"/{p}/" in k))
            other = next(p for p in props if p != first)
            self.assertEqual(added, sorted([
                "groups/fdir/releases/fdir-0.2.tnrel",
                f"proposals/{first}/review_1.json", f"proposals/{first}/review_2.json", f"proposals/{first}/status.json",
                f"proposals/{first}/test-engineer_recovery-on-the-rig_v1.tnproposal", f"proposals/{first}/test-engineer_recovery-on-the-rig_v2.tnproposal",
                f"proposals/{other}/status.json", f"proposals/{other}/test-second_recovery-from-the-datasheet_v1.tnproposal"]), "exactly these files added")
            self.assertEqual(changed, ["groups/fdir/nodes/gq_3.node.tndb"], "exactly this file changed")
            status = json.loads((out / "accepted" / "proposals" / first / "status.json").read_text())
            self.assertEqual([status["status"], status["version"], status["releases"], [h["status"] for h in status["history"]]],
                             ["accepted", 2, ["fdir-0.2"], ["shared", "changes_asked", "shared", "accepted"]])
            rel = out / "accepted" / "groups" / "fdir" / "releases" / "fdir-0.2.tnrel"
            rc, text = tndb("verify-seal", rel, out / "accepted" / "groups" / "programme" / "programme.group.tndb")
            self.assertEqual((rc, text.strip()), (0, "Test Owner (design reviewer): holds"), text)
            r = subprocess.run([sys.executable, str(ROOT / "tools" / "release.py"), "check", str(out / "accepted" / "groups" / "fdir")], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
