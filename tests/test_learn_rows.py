"""3.0.0 D5: the Learn rows (design/schema.toml [[learn]]) are fields the node app writes, the page's generated schema carries
them, and a node file gives the same Learn rows and gaps in the page as in the library (tests/content_cross.rs holds that one).

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import shutil
import subprocess
import tomllib
import unittest

import _path  # puts tools/ on the import path

ROOT = _path.ROOT

NODE = shutil.which("node")


class LearnRows(unittest.TestCase):
    def setUp(self):
        self.learn = tomllib.loads((ROOT / "design" / "schema.toml").read_text(encoding="utf-8"))["learn"]

    def test_each_row_is_declared_once_with_a_part_and_a_type(self):
        keys = [r["key"] for r in self.learn]
        self.assertEqual(len(keys), len(set(keys)))
        for r in self.learn:
            self.assertIn(r["part"], ("learn", "algorithm", "validate"), r["key"])
            self.assertTrue(r["label"] and r["about"], r["key"])
        for k in ("explain.simply", "assumptions", "relation.expression", "sources.cited", "code.pseudocode", "fixtures",
                  "explain.worked_example", "validity", "relation.latex"):
            self.assertIn(k, keys)

    @unittest.skipUnless(NODE, "Node.js is needed to read the node app's fields")
    def test_the_node_app_writes_every_row_and_the_page_has_them(self):
        js = ("const m = await import(process.argv[1]); const t = await import(process.argv[2]);"
              "console.log(JSON.stringify({fields: m.STEPS.flatMap((s) => s.fields.map((f) => f.key)), learn: t.TNDB_SCHEMA.learn.map((r) => r.key)}));")
        r = subprocess.run([NODE, "--input-type=module", "-e", js, str(ROOT / "design" / "js" / "node_model.js"), str(ROOT / "design" / "js" / "tndb_schema.js")],
                           capture_output=True, text=True, check=True)
        got = json.loads(r.stdout)
        self.assertEqual(got["learn"], [x["key"] for x in self.learn], "the page's generated schema is the schema's")
        self.assertEqual([k for k in got["learn"] if k not in got["fields"]], [], "a Learn row the node app cannot write")


if __name__ == "__main__":
    unittest.main()
