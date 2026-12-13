#!/usr/bin/env python3
"""The release notes' generated part (docs/RELEASE_PLAN.md P14): the findings the owner keeps open at the release, from
docs/OPEN_FINDINGS.toml, and the known gaps, from docs/ADCS_GAPS.md, written into docs/RELEASE_NOTES.md between its
markers, so the notes never say less than the records do.

    python3 tools/release_notes.py                   write the generated part
    python3 tools/release_notes.py --check           exit 1 when the notes are not what the records make

Until S8.16 the generated part also said what shipped, group by group, from the 1.0 shipping record
(tools/delivery.py ship). The delivery path is retired (docs/OPERATING_2_0.md: the integration record inside
each released design takes its place), so that table is no longer made; the 1.0.0 notes as published keep it
until the 2.0.0 notes are written (S17). The 2.0.0 notes (S17) are written by hand above the markers.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import re
import sys

import open_findings
from common import ROOT, write_text

NOTES = ROOT / "docs" / "RELEASE_NOTES.md"
GAPS = ROOT / "docs" / "ADCS_GAPS.md"
START, END = "<!-- tn:generated:start (tools/release_notes.py) -->", "<!-- tn:generated:end -->"


def gaps():
    """[(section title, [(id, gap)])] of the gap register."""
    out, cur = [], None
    for line in GAPS.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^## (.+)$", line)
        if m:
            cur = (m.group(1).strip(), [])
            out.append(cur)
            continue
        m = re.match(r"^\| ([A-Z]\d+) \| ([^|]+) \|", line)
        if m and cur:
            cur[1].append((m.group(1), m.group(2).strip()))
    return [x for x in out if x[1]]


def printed(e):
    """How the entry's check prints the verdict it keeps open: FAIL (design-loop), REFUSED (trace), or the verdict itself."""
    if e["check"] == "design-loop":
        return f"`design-loop` prints **FAIL** `{e['covers']}`"
    if ": not met" in e["covers"]:
        return f"`trace` reads `{e['covers']}` (results/TRACEABILITY.md)"
    return f"`trace --check` prints **REFUSED** `{e['covers']}`"


def findings():
    F = open_findings.load()
    if not F:
        return []
    words = sorted({e["words"] for e in F})
    L = ["", "## Open at this release, by the owner's word", "",
         f"{len(F)} findings a check still finds, kept open by name (`docs/OPEN_FINDINGS.toml`). The owner's word: "
         + "; ".join(f"\"{w}\"" for w in words) + ". Each verdict is printed as computed, with the entry beside it; nothing was "
         "tuned, and no requirement, value, limit or tolerance changed. A failure no entry names still fails its check, and an "
         "entry whose failure is gone fails its check until the register is updated.", ""]
    for e in F:
        L.append(f"- **{e['id']}** {e['title']}. {printed(e)} ({open_findings.note(e)}). {e['requirement']}: stated {e['stated']}; "
                 f"measured {e['measured']}. {' '.join(e['diagnosis'].split())} To improve: {'; '.join(e['improve'])}. "
                 f"Owner: {e['owner']}. In the gaps: {', '.join(e['gaps'])}.")
    return L


def generated():
    L = [START]
    L += findings()
    G = gaps()
    L += ["", "## Known gaps", "", f"{sum(len(x[1]) for x in G)} gaps in the register (`docs/ADCS_GAPS.md`), each with its evidence and what closes it; none gates this release.", ""]
    for title, rows in G:
        L.append(f"- **{title}:** " + "; ".join(f"{i} {g}" for i, g in rows))
    L += ["", END]
    return "\n".join(L)


def apply(text, gen):
    if START in text and END in text:
        return text[:text.index(START)] + gen + text[text.index(END) + len(END):]
    return text.rstrip("\n") + "\n\n" + gen + "\n"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args(argv)
    text = NOTES.read_text(encoding="utf-8")
    new = apply(text, generated())
    if a.check:
        ok = new == text
        print("release_notes: " + ("current" if ok else "not what the records make (python3 tools/release_notes.py)"))
        return 0 if ok else 1
    write_text(NOTES, new)
    print(f"release_notes: wrote the generated part of {NOTES.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
