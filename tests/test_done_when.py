"""tools/done_when.py (S8.15): the ledger of S8's done-when holds every line of its sources and names tests that exist, in each
mode; and the checker refuses, by name, a line missing, a line no source holds, a test that does not exist, a mode with no test
and no reason, a line on one data alone without why, and a owed line under --strict. Nothing here runs a browser.
Copyright (c) 2026 Agastya. All rights reserved."""
import contextlib
import copy
import io
import pathlib
import tempfile
import unittest

import _path  # puts tools/ on the import path
import done_when

_ = _path  # imported for its effect: tools/ on sys.path


def problems(lines):
    return done_when.judge(lines, done_when.sources())[0]


class Ledger(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lines = done_when.load()
        cls.src = done_when.sources()

    def by(self, i, lines=None):
        return next(x for x in (lines or self.lines) if x["id"] == i)

    def test_the_ledger_holds_every_source_line_and_every_test_it_names_exists(self):
        self.assertEqual(problems(self.lines), [])
        # the sources: the plan's seven, W1-W16, section 7's ten rows, section 8's eight points, the five workspaces, S8.3-S8.14
        kinds = {k: sum(1 for i in self.src if i.startswith(k)) for k in ("P", "W", "D7.", "E8.", "WS ", "S8.")}
        self.assertEqual(kinds, {"P": 7, "W": 21, "D7.": 10, "E8.": 8, "WS ": 5, "S8.": 12})   # W counts W1-W16 and the five WS

    def test_the_d2_lines_name_the_test_of_the_pages_refusal(self):
        for i in ("P5", "P6", "S8.6"):
            x = self.by(i)
            self.assertFalse(x.get("page"), f"{i}: the page cannot do it (D2)")
            self.assertTrue(x.get("page_refuses") and x.get("page_refuses_why"), i)

    def test_a_source_line_the_ledger_does_not_hold_is_refused_by_name(self):
        lines = [x for x in self.lines if x["id"] != "W9"]
        self.assertIn("W9: docs/OPERATING_2_0.md §11 holds it (Each level reviews the release) and the ledger does not", problems(lines))

    def test_a_line_no_source_holds_or_whose_text_moved_is_refused(self):
        lines = copy.deepcopy(self.lines)
        lines.append({**copy.deepcopy(self.by("W9")), "id": "W99"})
        self.by("W3", lines)["text"] = "A node is written, now and then"
        p = problems(lines)
        self.assertIn("W99: no source document holds it", p)
        self.assertTrue(any(x.startswith("W3: the ledger's text is not docs/OPERATING_2_0.md §11's") for x in p), p)

    def test_a_test_that_does_not_exist_is_refused_by_name(self):
        lines = copy.deepcopy(self.lines)
        x = self.by("W4", lines)
        x["installed"] = x["installed"] + ["tests/test_pages.py::SealBrowser::test_no_such_test", "tests/test_nowhere.py::A::test_b",
                                           "tests/browser/w4w5.test.mjs: W4: a step nobody wrote"]
        p = problems(lines)
        self.assertIn("W4: tests/test_pages.py::SealBrowser has no test test_no_such_test", p)
        self.assertIn("W4: tests/test_nowhere.py is not a file", p)
        self.assertIn("W4: tests/browser/w4w5.test.mjs has no test titled 'W4: a step nobody wrote'", p)

    def test_a_mode_without_a_test_or_a_reason_is_refused_by_name(self):
        lines = copy.deepcopy(self.lines)
        self.by("W13", lines)["installed"] = []
        self.by("P6", lines).pop("page_refuses")
        x = self.by("S8.14", lines)
        x.pop("installed_na")
        p = problems(lines)
        self.assertIn("W13: no test drives it installed (through the trinetra-app binary), and the ledger does not say why not", p)
        self.assertIn("P6: no test drives it as a page (apps/TRI-NETRA.html, file://), and the ledger does not say why not", p)
        self.assertIn("S8.14: no test drives it installed (through the trinetra-app binary), and the ledger does not say why not", p)
        # a browser step named without the Python test that runs it is no test
        self.by("W12", lines)["page"] = ["tests/browser/w8w13.test.mjs: released: W12"]
        self.assertIn("W12: page: a browser test's title is named, and not the Python test that runs it", problems(lines))

    def test_one_data_alone_needs_why(self):
        lines = copy.deepcopy(self.lines)
        self.by("W1", lines).pop("data_why")
        self.by("W2", lines)["data"] = []
        p = problems(lines)
        self.assertIn("W1: driven on the example data alone, and the ledger does not say why (data_why)", p)
        self.assertTrue(any(x.startswith("W2: data must name") for x in p), p)

    def test_owed_is_said_by_name_on_every_check_and_strict_fails_on_it(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(done_when.check(), 0)
        said = out.getvalue()
        _, owed, _ = done_when.judge(self.lines, self.src)
        for i, m, _why in owed:
            self.assertIn(f"OWED {i} ({m}): ", said)
        last = said.strip().splitlines()[-1]
        self.assertTrue(last.startswith(f"done_when: {len(self.lines)} lines"), last)
        if owed:
            self.assertIn("OWED ", last)
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(done_when.check(strict=True), 1)
        # an owed line is owed where a line the same as it is: each line made of others (same_as) is owed in a mode exactly through the
        # lines of it owed in that mode, named
        for x in [y for y in self.lines if y.get("same_as")]:
            for m in ("installed", "page"):
                parts = [p for p in x["same_as"] if (p, m) in {(o[0], o[1]) for o in owed}]
                if parts:
                    self.assertIn((x["id"], m, f"through {', '.join(parts)}"), owed)
                else:
                    self.assertNotIn((x["id"], m), {(o[0], o[1]) for o in owed})

    def test_a_ledger_with_a_problem_fails_the_check(self):
        text = done_when.LEDGER.read_text(encoding="utf-8").replace('id = "W11"', 'id = "W11b"', 1)
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / "ledger.toml"
            p.write_text(text, encoding="utf-8")
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(done_when.check(path=p), 1)
        self.assertIn("REFUSED W11: ", out.getvalue())
        self.assertIn("REFUSED W11b: no source document holds it", out.getvalue())

    def test_run_names_every_python_test_once(self):
        named = done_when.tests_named(self.lines)
        self.assertEqual(len(named), len(set(named)))
        self.assertIn(("tests/test_pages.py", "ReleaseBrowser", "test_w2_w13_and_w8_checks_installed"), named)
        self.assertTrue(all(f.startswith("tests/") and m.startswith("test") for f, _, m in named), named)
        # CI's shards: every named test in exactly one, a class never split
        parts = [done_when.shard(named, k, 3) for k in (1, 2, 3)]
        self.assertEqual(sorted(t for p in parts for t in p), sorted(named))
        self.assertTrue(all(not ({(f, c) for f, c, _ in a} & {(f, c) for f, c, _ in b}) for a in parts for b in parts if a is not b))


if __name__ == "__main__":
    unittest.main()
