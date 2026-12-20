"""3.0.0 D3: the Edit screen's paths (design/js/edit.js) on the example group's design, under Node: each path gives the proposal
content tests/js/edit.test.mjs writes by hand; a version is stamped, read back, chained to version 2 and shared to a drive's
proposals/ folder. The installed app's routes for a person's own proposals are engine/crates/trinetra-app/src/routes_proposal.rs
(their test runs with the engine's).

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import pathlib
import shutil
import subprocess
import tempfile
import unittest

import _path  # puts tools/ on the import path
import design_build

ROOT = _path.ROOT
NODE = shutil.which("node")
EXAMPLE = ROOT / "tests" / "fixtures" / "example_group"


@unittest.skipUnless(NODE, "Node.js is needed")
class EditScreen(unittest.TestCase):
    def test_each_path_on_the_example_group(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            design_build.build(EXAMPLE, d / "design.tndb")
            (d / "drive").mkdir()
            r = subprocess.run([NODE, str(ROOT / "tests" / "js" / "edit.test.mjs"), str(d / "design.tndb"), str(d / "drive")],
                               capture_output=True, text=True, timeout=600)
            self.assertEqual(r.returncode, 0, r.stdout[-4000:] + r.stderr[-2000:])
            self.assertIn("edit: 12 passed, 0 failed", r.stdout)


if __name__ == "__main__":
    unittest.main()
