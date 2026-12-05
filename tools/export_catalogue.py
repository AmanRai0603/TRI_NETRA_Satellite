#!/usr/bin/env python3
"""Export catalogue/{parts,products}/*.toml, families.toml, classes.toml, scenarios/, campaigns/ and trades/ to matlab_sils/data/.

MATLAB has no TOML reader, so the MATLAB SILS reads JSON (SPEC.md 10.8.2).
The export is generated, never edited: run this after changing a TOML file.

    python3 tools/export_catalogue.py            write every JSON from its TOML
    python3 tools/export_catalogue.py --check    say which JSON differs from its TOML (or has
                                                 no TOML), change nothing, exit 1 if any does
Copyright (c) 2026 Agastya. All rights reserved.
"""
import json, pathlib, sys, tomllib
from common import write_text, ROOT, V1

KINDS = [("parts", None), ("products", None), ("algorithms", None), ("scenarios", V1 / "scenarios"),
         ("campaigns", V1 / "campaigns"), ("trades", V1 / "trades"), ("modes", None), ("components", None)]


def outputs():
    """Every generated JSON file and the text its TOML gives it."""
    # a case a revision replaces (`replaces = true`, S11.10) is its file's, not the converted one's
    revs = tomllib.loads((ROOT / "design" / "revisions_2_0.toml").read_text(encoding="utf-8"))["revision"]
    replaced = {(x["kind"] + "s", pathlib.Path(x["file"]).stem) for r in revs for x in r.get("case", []) if x.get("replaces")}
    for kind, src in KINDS:
        out = ROOT / "matlab_sils" / "data" / kind
        for f in sorted((src or V1 / "catalogue" / kind).glob("*.toml")):
            if (kind, f.stem) in replaced:
                continue
            d = tomllib.loads(f.read_text())
            key = d.get("part_number") or d.get("id") or f.stem
            yield f, out / f"{key}.json", json.dumps(d, indent=1, sort_keys=True) + "\n"
    # the cases a developer's revision adds (`[[revision.case]]`, design/revisions_2_0.toml): their files are their source
    folder = {"scenario": "scenarios", "campaign": "campaigns", "trade": "trades"}
    latest = {}             # a later revision's file replaces an earlier one's for the same case (S13.4 replaces S12.12's mc_detumble_ais)
    for r in tomllib.loads((ROOT / "design" / "revisions_2_0.toml").read_text(encoding="utf-8"))["revision"]:
        for x in r.get("case", []):
            if x["kind"] == "case":
                continue        # a case is a CSV (adcs-case/1), flown from the design (tools/from_design.py), not a TOML to export
            f = ROOT / x["file"]
            d = tomllib.loads(f.read_text())
            latest[ROOT / "matlab_sils" / "data" / folder[x["kind"]] / f"{d.get('id') or f.stem}.json"] = (f, json.dumps(d, indent=1, sort_keys=True) + "\n")
    for dst, (f, text) in latest.items():
        yield f, dst, text
    for name in ("families", "classes"):
        f = V1 / "catalogue" / f"{name}.toml"
        yield f, ROOT / "matlab_sils" / "data" / f"{name}.json", json.dumps(tomllib.loads(f.read_text()), indent=1, sort_keys=True) + "\n"


def check():
    """The JSON files that differ from their TOML, and the JSON files no TOML gives."""
    bad, made = [], set()
    for src, dst, text in outputs():
        made.add(dst)
        if not dst.exists() or dst.read_text() != text:
            bad.append(f"{dst.relative_to(ROOT)} differs from {src.relative_to(V1) if src.is_relative_to(V1) else src.relative_to(ROOT)}")
    for kind, _ in KINDS:
        for j in sorted((ROOT / "matlab_sils" / "data" / kind).glob("*.json")):
            if j not in made:
                bad.append(f"{j.relative_to(ROOT)} has no TOML source")
    return bad


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        bad = check()
        for b in bad:
            print(b)
        print(f"export_catalogue --check: {len(bad)} file(s) drifted" if bad else "export_catalogue --check: every JSON is its TOML")
        sys.exit(1 if bad else 0)
    if sys.argv[1:]:
        sys.exit("usage: python3 tools/export_catalogue.py [--check]")
    for src, dst, text in outputs():
        dst.parent.mkdir(parents=True, exist_ok=True)
        write_text(dst, text)
        print("wrote", dst.relative_to(ROOT))
