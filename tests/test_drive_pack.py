"""The Drive pack (tools/drive_pack.py): the application (apps/TRI-NETRA.html, with the engine in WebAssembly) beside a 2.0
drive converted from the repository's design (tools/convert_2_0.py, laid out as tools/drive.py packs it) and today's design
built from it (tools/design_build.py), so the page opens the drive with nothing installed; no 1.0 page and no 1.0 folder.
And the Drive folder check (--verify, docs/TECHNICAL_ROADMAP.md D0): a folder equal to its manifest passes; a missing file,
a changed app, a conflict copy, a file that must not be there, a stray file and a damaged design file are each named; a
design file changed by people is a note, not a problem, unless the check is of a first upload. On 3.0.0 (docs/PLAN_3_0.md D6)
the pack adds proposals/ with its NOTE.txt and 3.0.0's guides, and a proposal written there is a note.

That the packed page opens the packed drive in a browser is tests/test_pages.py ShellBrowser.
Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import pathlib
import sqlite3
import tempfile
import unittest

import _path  # puts tools/ on the import path
import convert_2_0
import drive
import drive_pack
import engine_wasm
import tndb

_ = _path  # imported for its effect: tools/ on sys.path

# a stand-in for the engine's WebAssembly: the pack is built without cargo here; the page with the real engine is
# held by tests/test_engine_wasm.py, and opened with the packed drive by tests/test_pages.py ShellBrowser
WASM = b"\x00asm\x01\x00\x00\x00 a stand-in for the engine"


class Pack(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out, cls.n = drive_pack.build(pathlib.Path(cls.tmp.name) / "pack", "test", wasm=WASM)
        cls.man = json.loads((cls.out / "MANIFEST.json").read_text())

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_it_holds_the_application_and_a_2_0_drive_and_nothing_of_1_0(self):
        top = sorted(p.name for p in self.out.iterdir())
        self.assertEqual(top, ["MANIFEST.json", "START HERE.txt", "apps", "cases", "daily", "design", "design.tndb", "groups", "guides",
                               "integration", "issues", "proposals", "readable", "results"])
        self.assertEqual(sorted(p.name for p in (self.out / "apps").iterdir()), ["TRI-NETRA.html"])
        for old in ("Apps", "Design", "Guides", "README.txt"):
            self.assertFalse((self.out / old).exists(), old)
        self.assertEqual([p for p in self.out.rglob("*") if p.name in ("TRI-NETRA Files.html", "TRI-NETRA Group.html", "TRI-NETRA Node.html")], [])
        self.assertFalse((self.out / "keys").exists(), "the example group's test keys are not for the shared drive")

    def test_the_application_carries_the_engine(self):
        page = (self.out / "apps" / "TRI-NETRA.html").read_text(encoding="utf-8")
        self.assertIn(f'<script type="text/plain" id="tn-engine-wasm">{engine_wasm.blob(WASM)}</script>', page)
        self.assertIsNone(engine_wasm.pages.OUTSIDE.search(page))

    def test_the_drive_is_the_conversion_and_checks(self):
        groups = sorted(p.name for p in (self.out / "groups").iterdir())
        self.assertEqual(len(groups), 21)
        for g in groups:
            self.assertEqual([p.name for p in (self.out / "groups" / g / "releases").glob("*.tnrel")], [f"{g}-0.1.tnrel"])
        self.assertEqual(convert_2_0.check_folder(self.out), [])
        for d in drive.NOTES:
            self.assertTrue((self.out / d / "NOTE.txt").is_file(), d)
        self.assertTrue(any((self.out / "cases").glob("*.tncase")))

    def test_todays_design_is_built_from_the_drive(self):
        self.assertEqual(tndb.check(self.out / "design.tndb"), [])
        nodes = len(list(self.out.glob("groups/*/nodes/*.node.tndb")))
        self.assertEqual(self.n, nodes)
        with sqlite3.connect(self.out / "design.tndb") as c:
            self.assertEqual(c.execute("SELECT count(*) FROM design_group").fetchone()[0], 21)
            self.assertEqual(c.execute("SELECT count(*) FROM design_node").fetchone()[0], nodes)

    def test_the_manifest_names_every_file_and_the_pack_verifies(self):
        listed = {f["path"] for f in self.man["files"]}
        have = {p.relative_to(self.out).as_posix() for p in self.out.rglob("*") if p.is_file() and p.name != "MANIFEST.json"}
        self.assertEqual(listed, have)
        roles = {f["path"]: f["role"] for f in self.man["files"]}
        self.assertEqual(roles["apps/TRI-NETRA.html"], "app")
        self.assertEqual(roles["design.tndb"], "design")
        self.assertEqual(roles["START HERE.txt"], "readme")
        self.assertTrue(all(r == "design" for p, r in roles.items() if p.startswith(("groups/", "cases/"))))
        self.assertEqual(self.man["built_from"], "test")
        self.assertEqual(drive_pack.verify(self.out, self.man, first_upload=True), ([], []))
        self.assertEqual(drive.verify(self.out, first_upload=True), [])          # the drive's own check reads the same manifest

    def test_it_holds_proposals_and_the_3_0_guides(self):
        self.assertEqual(sorted(p.name for p in (self.out / "proposals").iterdir()), ["NOTE.txt"])
        note = (self.out / "proposals" / "NOTE.txt").read_text()
        for want in ("proposals/<id>/", ".tnproposal", "review_<n>.json", "status.json", "Everyone may write", "ever deleted", "design reviewer"):
            self.assertIn(want, note)
        for name in drive_pack.GUIDES_3_0 + ["OPERATING_2_0.md"]:
            self.assertTrue((self.out / "guides" / name).is_file(), name)
        roles = {f["path"]: f["role"] for f in self.man["files"]}
        self.assertEqual(roles["proposals/NOTE.txt"], "readme")
        self.assertEqual(roles["guides/OPERATING_3_0.md"], "guide")
        t = (self.out / "START HERE.txt").read_text()
        for want in ("proposals/", "Edit screen", "Review screen", "reviewers list", "only reviewers"):
            self.assertIn(want, t)

    def test_start_here_says_how_to_open_it(self):
        t = (self.out / "START HERE.txt").read_text()
        for want in ("apps/TRI-NETRA.html", "Open a drive folder", "design.tndb", "test"):
            self.assertIn(want, t)
        for gone in ("TRI-NETRA Files", "TRI-NETRA Group", "TRI-NETRA Node", "Design folder"):
            self.assertNotIn(gone, t)


class Verify(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.d = pathlib.Path(self.tmp.name) / "Trinetra Database"
        (self.d / "apps").mkdir(parents=True)
        (self.d / "groups" / "g" / "nodes").mkdir(parents=True)
        (self.d / "apps" / "TRI-NETRA.html").write_text("<!doctype html>app")
        (self.d / "START HERE.txt").write_text("readme")
        tndb.create(self.d / "groups" / "g" / "nodes" / "x.node.tndb", "node", "x")
        self.man = drive_pack.manifest(self.d, "test")

    def tearDown(self):
        self.tmp.cleanup()

    def problems(self, first=False):
        return drive_pack.verify(self.d, self.man, first)

    def test_a_folder_equal_to_its_manifest_passes(self):
        self.assertEqual(self.problems(first=True), ([], []))

    def test_each_kind_of_damage_is_named(self):
        (self.d / "START HERE.txt").unlink()
        (self.d / "apps" / "TRI-NETRA.html").write_text("changed")
        (self.d / "groups" / "g" / "x (1).tndb").write_bytes(b"")
        (self.d / "groups" / "g" / "tool.py").write_text("")
        (self.d / "stray.txt").write_text("")
        (self.d / "Apps").mkdir()
        (self.d / "Apps" / "TRI-NETRA Node.html").write_text("a 1.0 page")
        p, _ = self.problems()
        text = "\n".join(p)
        for want in ("missing: START HERE.txt", "changed: apps/TRI-NETRA.html", "conflict copy",
                     "must not be here: groups/g/tool.py", "should not be here: stray.txt", "must not be here: Apps/TRI-NETRA Node.html"):
            self.assertIn(want, text)

    def test_what_the_application_writes_is_a_note(self):
        (self.d / "groups" / "g" / "releases").mkdir()
        (self.d / "groups" / "g" / "releases" / "g-0.2.tnrel").write_bytes(b"")
        (self.d / "daily").mkdir()
        (self.d / "daily" / "design-2026-12-11.daily.tnrel").write_bytes(b"")
        (self.d / "proposals" / "p-202612201200-0a1b2c3d").mkdir(parents=True)
        (self.d / "proposals" / "p-202612201200-0a1b2c3d" / "ada_drag_v1.tnproposal").write_bytes(b"")
        (self.d / "proposals" / "p-202612201200-0a1b2c3d" / "status.json").write_text("{}")
        p, notes = self.problems()
        self.assertEqual(p, [])
        self.assertEqual(len(notes), 4, notes)

    def test_a_design_file_edited_by_people_is_a_note_unless_first_upload(self):
        f = self.d / "groups" / "g" / "nodes" / "x.node.tndb"
        f.unlink()
        tndb.create(f, "node", "x")
        with sqlite3.connect(f) as c:
            c.execute("insert or replace into meta(key, value) values ('edited', 'yes')")
        p, notes = self.problems()
        self.assertEqual(p, [])
        self.assertTrue(any("people's edits" in n for n in notes))
        p, _ = self.problems(first=True)
        self.assertTrue(any(x.startswith("changed: groups/g/nodes/x.node.tndb") for x in p))

    def test_a_damaged_design_file_is_a_problem(self):
        (self.d / "groups" / "g" / "nodes" / "x.node.tndb").write_bytes(b"not a database")
        p, _ = self.problems()
        self.assertTrue(any("x.node.tndb:" in x for x in p))


if __name__ == "__main__":
    unittest.main()
