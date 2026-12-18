"""The open-findings register (docs/OPEN_FINDINGS.toml, tools/open_findings.py): the owner's word, as data, that a named
failure stays open at a release.

A failure is open only when a register entry names it exactly (its check and its text, word for word). Then the check it
fails does not fail, but the verdict is still printed as it is (FAIL, REFUSED, not met) with the entry beside it. The check
still fails on a failure no entry names, and on an entry that names no failure (stale: a fixed finding forces the register
to be updated). Each test was written to fail first.

The registers here are made up in the test; the real register is held to the stored results by check_all (trace,
design-loop) and by tests/test_verify_nodes.py.
Copyright (c) 2026 Agastya. All rights reserved."""
import pathlib
import tempfile
import unittest

import _path  # puts tools/ on the import path
import open_findings as OF
import trace as T
import verify_nodes as V

_ = _path

ENTRY = """
[[finding]]
id = "F9"
title = "a made-up finding"
check = "{check}"
case = "ais_3u"
covers = "{text}"
requirement = "ais_3u req.pavg"
stated = "2.0 W"
measured = "2.01 W"
diagnosis = "made up for the test"
owner = "the owner"
decided = "2026-12-13"
words = "keep it open"
improve = ["something"]
gaps = ["D15"]
"""


def register(*entries):
    d = pathlib.Path(tempfile.mkdtemp())
    p = d / "OPEN_FINDINGS.toml"
    p.write_text("".join(ENTRY.format(check=c, text=t).replace('"F9"', f'"F{9 + i}"') for i, (c, t) in enumerate(entries)))
    return OF.load(p)


class Register(unittest.TestCase):
    def test_an_unregistered_failure_still_fails(self):
        reg = register(("design-loop", "soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS"))
        j = OF.judge("design-loop", ["soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS",
                                     "mc [ais_3u] Monte Carlo ran every run (12)"], reg)
        self.assertEqual(j["failing"], ["mc [ais_3u] Monte Carlo ran every run (12)"])
        self.assertFalse(j["ok"])

    def test_a_registered_failure_is_open_and_the_check_passes(self):
        reg = register(("design-loop", "soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS"))
        j = OF.judge("design-loop", ["soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS"], reg)
        self.assertEqual(j["failing"], [])
        self.assertEqual(j["stale"], [])
        self.assertTrue(j["ok"])
        self.assertEqual(OF.note(j["open"]["soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS"]),
                         "open: F9, the owner's word 13 Dec 2026")

    def test_a_near_match_is_not_a_match(self):
        # exact, word for word: a failure that reads differently is not the one the owner kept open
        reg = register(("trace", "ais_3u req.wmax: not met (1 of 3)"))
        j = OF.judge("trace", [], reg, verdicts=["ais_3u req.wmax: not met (2 of 3)"])
        self.assertEqual([e["id"] for e in j["stale"]], ["F9"])
        self.assertFalse(j["ok"])

    def test_a_stale_entry_fails(self):
        reg = register(("trace", "stated requirement nothing checks: ais_3u req.slew"))
        j = OF.judge("trace", [], reg)
        self.assertEqual([e["id"] for e in j["stale"]], ["F9"])
        self.assertFalse(j["ok"])

    def test_an_entry_of_another_check_or_an_unchecked_case_is_not_judged_here(self):
        reg = register(("trace", "stated requirement nothing checks: ais_3u req.slew"),
                       ("design-loop", "soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS"))
        self.assertTrue(OF.judge("design-loop", ["soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS"], reg)["ok"])
        self.assertTrue(OF.judge("design-loop", [], reg, cases=["ais_img_3u"])["ok"])

    def test_a_registered_verdict_that_is_not_a_failure_is_noted_and_not_stale(self):
        reg = register(("trace", "ais_3u req.wmax: not met (1 of 3)"))
        j = OF.judge("trace", [], reg, verdicts=["ais_3u req.wmax: not met (1 of 3)"])
        self.assertTrue(j["ok"])
        self.assertIn("ais_3u req.wmax: not met (1 of 3)", j["open"])

    def test_an_entry_missing_a_field_is_refused_by_name(self):
        d = pathlib.Path(tempfile.mkdtemp())
        p = d / "r.toml"
        p.write_text(ENTRY.format(check="trace", text="x").replace('owner = "the owner"\n', ""))
        with self.assertRaisesRegex(OF.Refused, "F9.*owner"):
            OF.load(p)

    def test_an_unknown_check_and_a_repeated_id_are_refused_by_name(self):
        d = pathlib.Path(tempfile.mkdtemp())
        p = d / "r.toml"
        p.write_text(ENTRY.format(check="lint", text="x"))
        with self.assertRaisesRegex(OF.Refused, "F9.*lint"):
            OF.load(p)
        p.write_text(ENTRY.format(check="trace", text="x") * 2)
        with self.assertRaisesRegex(OF.Refused, "F9.*more than once"):
            OF.load(p)

    def test_a_date_that_is_not_a_date_is_refused_by_name(self):
        d = pathlib.Path(tempfile.mkdtemp())
        p = d / "r.toml"
        p.write_text(ENTRY.format(check="trace", text="x").replace("2026-12-13", "13 Dec"))
        with self.assertRaisesRegex(OF.Refused, "F9.*decided"):
            OF.load(p)

    def test_the_real_register_loads(self):
        reg = OF.load()
        self.assertTrue(reg)
        for e in reg:
            self.assertIn(e["check"], OF.CHECKS)


class DesignLoop(unittest.TestCase):
    """verify_nodes: a registered failure still reads **FAIL** in NODE_VERIFICATION.md, with the entry beside it."""
    ROWS = [{"node": "soft_oils", "case": "ais_3u", "check": "oils_rs: every requirement verdict equals SILS", "ok": False, "detail": ""},
            {"node": "mc", "case": "ais_3u", "check": "Monte Carlo ran every run (12)", "ok": True, "detail": "12 runs"}]

    def test_a_registered_failure_passes_the_check_and_still_prints_fail(self):
        reg = register(("design-loop", "soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS"))
        md, lines, status = V.report([dict(r) for r in self.ROWS], ["ais_3u"], reg)
        self.assertEqual(status, 0)
        self.assertIn("| `soft_oils` | ais_3u | oils_rs: every requirement verdict equals SILS | **FAIL** (open: F9, the owner's word 13 Dec 2026) |", md)
        self.assertTrue(any(l.startswith("  FAIL soft_oils [ais_3u]") and "(open: F9, the owner's word 13 Dec 2026)" in l for l in lines), lines)
        self.assertIn("1 of 2 checks pass", md.replace("**", ""))

    def test_an_unregistered_failure_fails_the_check(self):
        md, lines, status = V.report([dict(r) for r in self.ROWS], ["ais_3u"], register(("design-loop", "something else [ais_3u] x")))
        self.assertEqual(status, 1)
        self.assertIn("**FAIL** |", md)
        self.assertTrue(any("stale" in l.lower() and "F9" in l for l in lines), lines)

    def test_a_stale_entry_fails_the_check(self):
        rows = [dict(r, ok=True) for r in self.ROWS]
        md, lines, status = V.report(rows, ["ais_3u"], register(("design-loop", "soft_oils [ais_3u] oils_rs: every requirement verdict equals SILS")))
        self.assertEqual(status, 1)
        self.assertTrue(any("stale" in l.lower() and "F9" in l for l in lines), lines)


class Trace(unittest.TestCase):
    """trace --check: a registered refusal still prints REFUSED, a registered verdict still reads not met in TRACEABILITY.md."""

    def table(self):
        row = lambda key, status: {"case": "ais_3u", "key": key, "label": key, "unit": "", "value": 1.0, "unconfirmed": False,
                                   "flight": [], "design": None, "modes": [], "profile": [], "campaigns": [], "status": status}
        return {"rows": [row("req.slew", "owed: nothing checks it"), row("req.wmax", "not met (1 of 3)"), row("req.ake", "met")],
                "undecided": [], "unknown_key": [], "diagnostics": [], "counts": {"metrics": 0, "judged": 0, "diagnostic": 0}}

    def test_a_registered_refusal_passes_the_check_and_still_prints_refused(self):
        reg = register(("trace", "stated requirement nothing checks: ais_3u req.slew"), ("trace", "ais_3u req.wmax: not met (1 of 3)"))
        lines, status = T.check(self.table(), reg)
        self.assertEqual(status, 0, lines)
        self.assertIn("REFUSED stated requirement nothing checks: ais_3u req.slew (open: F9, the owner's word 13 Dec 2026)", lines)

    def test_an_unregistered_refusal_fails_the_check(self):
        lines, status = T.check(self.table(), register(("trace", "ais_3u req.wmax: not met (1 of 3)")))
        self.assertEqual(status, 1)
        self.assertIn("REFUSED stated requirement nothing checks: ais_3u req.slew", lines)

    def test_a_stale_entry_fails_the_check(self):
        reg = register(("trace", "stated requirement nothing checks: ais_3u req.slew"), ("trace", "ais_3u req.wmax: not met (1 of 3)"),
                       ("trace", "stated requirement nothing checks: ais_3u req.dump"))
        lines, status = T.check(self.table(), reg)
        self.assertEqual(status, 1)
        self.assertTrue(any("stale" in l.lower() and "F11" in l for l in lines), lines)

    def test_the_matrix_still_says_not_met_and_owed_with_the_entry_beside_it(self):
        reg = register(("trace", "stated requirement nothing checks: ais_3u req.slew"), ("trace", "ais_3u req.wmax: not met (1 of 3)"))
        md = T.markdown(self.table(), reg)
        self.assertIn("| owed: nothing checks it (open: F9, the owner's word 13 Dec 2026) |", md)
        self.assertIn("| not met (1 of 3) (open: F10, the owner's word 13 Dec 2026) |", md)


if __name__ == "__main__":
    unittest.main()
