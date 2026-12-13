#!/usr/bin/env python3
"""The open-findings register: the owner's word, as data, that a named failure stays open at a release
(docs/OPEN_FINDINGS.toml).

    python3 tools/open_findings.py            list the register: each entry, the check and the text it covers
    python3 tools/open_findings.py --check    refuse (exit 1) a register entry that is not well formed

A failure is open only when an entry names it exactly: its check (`trace` or `design-loop`) and its text, word for word
as that check prints it. Then that check does not fail on it, but the verdict is printed as it is (FAIL, REFUSED,
not met) with the entry beside it ("open: F1, the owner's word 13 Dec 2026"). The check still fails on:
  - a failure no entry names;
  - an entry that names no failure and no verdict of its check (stale): a finding that is fixed, or whose text moved,
    forces the register to be updated.
Nothing here changes a requirement, a stated value, a limit, a tolerance or how a verdict is computed: the register
only says which failures the owner has decided to release with, and why.

An entry may also name a verdict that is not a check's failure (a requirement trace finds not met): it is then noted
beside the verdict and held against going stale, and changes no exit status.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import datetime
import sys
import tomllib

from common import ROOT

REGISTER = ROOT / "docs" / "OPEN_FINDINGS.toml"
CHECKS = ("trace", "design-loop")
FIELDS = ("id", "title", "check", "case", "covers", "requirement", "stated", "measured", "diagnosis", "owner", "decided",
          "words", "improve", "gaps")


class Refused(ValueError):
    """A register entry that cannot be used, refused by name."""


def load(path=REGISTER):
    """The register's entries, each checked: every field present and not empty, a known check, an ISO date, ids unique."""
    data = tomllib.loads(path.read_text(encoding="utf-8"))
    out, seen = [], set()
    for i, e in enumerate(data.get("finding", [])):
        name = e.get("id") or f"entry {i + 1}"
        missing = [f for f in FIELDS if f not in e or e[f] in ("", [], None)]
        if missing:
            raise Refused(f"open findings ({path.name}): {name} has no {', '.join(missing)}")
        if e["check"] not in CHECKS:
            raise Refused(f"open findings ({path.name}): {name} names the check {e['check']!r}; the register covers {', '.join(CHECKS)}")
        try:
            datetime.date.fromisoformat(str(e["decided"]))
        except ValueError:
            raise Refused(f"open findings ({path.name}): {name}: decided is {e['decided']!r}, not a date (YYYY-MM-DD)") from None
        if name in seen:
            raise Refused(f"open findings ({path.name}): {name} is named more than once")
        seen.add(name)
        out.append(dict(e, decided=str(e["decided"])))
    return out


def note(entry):
    """The words printed beside a verdict the entry keeps open."""
    d = datetime.date.fromisoformat(entry["decided"])
    return f"open: {entry['id']}, the owner's word {d.day} {d.strftime('%b %Y')}"


def judge(check, failures, register=None, verdicts=(), cases=None):
    """A check's failures (and its verdicts that are not failures) against the register.
    {open: {text: entry}, failing: [text no entry names], stale: [entries of this check naming nothing], ok}.
    With cases, an entry of a case not checked is not judged (a run of the check on other cases cannot make it stale)."""
    reg = [e for e in (load() if register is None else register) if e["check"] == check and (cases is None or e["case"] in cases)]
    by = {e["covers"]: e for e in reg}
    failures, verdicts = list(failures), list(verdicts)
    seen = set(failures) | set(verdicts)
    j = {"open": {t: by[t] for t in failures + verdicts if t in by},
         "failing": [t for t in failures if t not in by],
         "stale": [e for e in reg if e["covers"] not in seen]}
    j["ok"] = not j["failing"] and not j["stale"]
    return j


def stale_line(e):
    return (f"STALE open finding {e['id']} ({e['check']}): it names \"{e['covers']}\", which the check no longer finds; "
            f"update docs/OPEN_FINDINGS.toml (a fixed finding leaves the register)")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="refuse a register entry that is not well formed")
    a = ap.parse_args(argv)
    try:
        reg = load()
    except Refused as x:
        print(f"REFUSED {x}")
        return 1
    if not a.check:
        for e in reg:
            print(f"{e['id']}  {e['check']:<11} {e['covers']}\n     {e['requirement']}: stated {e['stated']}, measured {e['measured']}; "
                  f"{note(e)}; owner {e['owner']}")
    print(f"open findings: {len(reg)} entr{'y' if len(reg) == 1 else 'ies'} in {REGISTER.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
