"""The release notes' generated part (tools/release_notes.py) says no less than the records: every gap of docs/ADCS_GAPS.md
and every finding the owner keeps open at the release (docs/OPEN_FINDINGS.toml), with its exact check, its values, its
owner and the owner's words; and docs/RELEASE_NOTES.md is what the records make. Written to fail first.
Copyright (c) 2026 Agastya. All rights reserved."""
import unittest

import _path  # puts tools/ on the import path
import open_findings
import release_notes

_ = _path


class Notes(unittest.TestCase):
    def test_every_open_finding_is_in_the_notes_with_its_check_values_owner_and_words(self):
        gen = release_notes.generated()
        for e in open_findings.load():
            with self.subTest(e["id"]):
                for part in (f"**{e['id']}**", e["covers"], e["stated"], e["measured"], e["owner"], open_findings.note(e)):
                    self.assertIn(part, gen)
                self.assertIn(e["words"], gen)

    def test_every_gap_is_in_the_notes(self):
        gen = release_notes.generated()
        for _title, rows in release_notes.gaps():
            for gid, _gap in rows:
                self.assertIn(gid, gen)

    def test_the_notes_are_what_the_records_make(self):
        self.assertEqual(release_notes.main(["--check"]), 0)


if __name__ == "__main__":
    unittest.main()
