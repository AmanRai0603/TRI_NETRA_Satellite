#!/usr/bin/env python3
"""The Drive pack: what goes into the shared Drive folder of the design, ready to drop in: the application and the
design as a 2.0 drive, laid out for 3.0.0 (docs/OPERATING_3_0.md §15).

    python3 tools/drive_pack.py [--out dist/trinetra-drive-pack] [--rev REV]
    python3 tools/drive_pack.py --verify DIR [--pack MANIFEST.json] [--first-upload]

It holds:
  apps/TRI-NETRA.html     the application as a page (tools/pages.py's shell), with the engine in WebAssembly in it
                          (tools/engine_wasm.py): open it from disk in Chrome or Edge, nothing installed
  groups/ cases/ readable/   the repository's design converted into the 2.0 drive (tools/convert_2_0.py, laid out as
                          tools/drive.py packs it): 21 groups, each with its nodes and its baseline release 0.1
  design.tndb             today's design, built from those releases (tools/design_build.py), so the page opens the drive
                          with nothing installed (a drive with no built design needs the installed application)
  design/ daily/ integration/ issues/ results/   each with its NOTE.txt; the application fills them
  proposals/              with its NOTE.txt: every proposal shared for review, one folder each (3.0.0, docs/PROPOSALS.md);
                          the only design folder everyone may write
  guides/                 the model, the operating model (3.0.0's, and 2.0.0's as its record), the plans, the proposal
                          file, the code's architecture; guides/engineering/
  START HERE.txt          what to do with it
  MANIFEST.json           every file above with its size, SHA-256, MD5 (what Drive reports) and role, and the rules for
                          what may and may not be in the folder (--verify checks a folder against it; so does
                          tools/drive.py verify)

Not in it: the example group (tools/example_group.py): a test fixture whose member keys have their passphrases
published in it, never for the shared drive. No 1.0 page and no 1.0 folder (Apps/, Design/, Guides/): the application
reads only a 2.0 drive (docs/S8_INVENTORY.md D8).

--verify DIR checks a Drive folder (the folder Drive for desktop shows, or a downloaded copy) against the
manifest: every file present; the application and START HERE unchanged; every design file still a valid design file
(people's edits are expected, so a changed design file is reported, not refused, unless --first-upload); what the
application writes (design/, daily/, integration/, issues/, results/, proposals/, new releases and nodes) a note; no file converted
to a Google format; anything that should not be there named. Exit 1 on a problem.

CI builds it on every push (the trinetra-drive-pack artifact of the CI run). Copy its contents into
the Drive folder (with Drive for desktop the folder is on your computer), open apps/TRI-NETRA.html in
Chrome or Edge, choose "Open a drive folder", and pick that folder.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import fnmatch
import json
import pathlib
import shutil
import sys
import tempfile

import design_build
import drive
import engine_wasm
import tndb
from common import ROOT, write_text

APP = "apps/TRI-NETRA.html"
DESIGN = "design.tndb"
# what the application (or a person, through it) writes on the drive after the pack: today's and released designs, snapshots,
# previews, issues, kept results, new releases and nodes of a group, keys; and what Drive or the operating system add
ALLOWED_EXTRA = ["design/*", "daily/*", "integration/*", "issues/*", "results/*", "proposals/*", "groups/*/releases/*", "groups/*/nodes/*",
                 "groups/*", "cases/*", "keys/*", "old-1.0/*", "*.editing", "*.gdoc", "*.gsheet", "desktop.ini", "*/desktop.ini",
                 ".DS_Store", "*/.DS_Store", "Icon\r"]
# what must never be in it: Google conversions of design files, code, build outputs, and 1.0's layout (the application reads a
# 2.0 drive only: Apps/, Design/ and Guides/ were the 1.0 pack's)
FORBIDDEN = ["groups/*.gdoc", "groups/*.gsheet", "apps/*.gdoc", "*.py", "*.rs", "*.c", "*.h", "*.m",
             "*.exe", "*.dll", "*.so", "*.whl", "store/*", "dist/*", "target/*", "Apps/*", "Design/*", "Guides/*"]

# 3.0.0's guides, beside 2.0.0's that tools/drive.py packs (docs/PLAN_3_0.md D6)
GUIDES_3_0 = ["OPERATING_3_0.md", "PLAN_3_0.md", "PROPOSALS.md"]
PROPOSALS_NOTE = ("Every proposal shared for review, one folder each: proposals/<id>/ holds each version "
                  "(<author>_<title>_v<n>.tnproposal, stamped with its author's key), the reviewer's notes (review_<n>.json) and "
                  "status.json, where it stands with its whole history. Everyone may write here; nothing here is ever deleted. "
                  "Only a design reviewer's Accept makes a proposal official (guides/OPERATING_3_0.md §15, W17 and W18; "
                  "guides/PROPOSALS.md).")

START_HERE = """TRI-NETRA · Trinetra Database
==============================

This folder is the design of the ADCS, as a 2.0 drive, with the application beside it.

  apps/TRI-NETRA.html  the application. One file that runs offline from disk: open it in Chrome or Edge.
                       It carries the engine, so it flies a case of the design with nothing installed.
  groups/<group>/      each group's design: <group>.group.tndb, nodes/ (one file per node), releases/
                       (sealed releases; each group starts at its baseline release 0.1, converted from
                       1.0.0 and marked "not yet signed by a person")
  cases/               the shared cases, scenarios, campaigns and trades
  design.tndb          today's design, built from the groups' releases: what the page opens
  readable/            the design as spreadsheets (CSV), to read without the application
  guides/              how the design is modelled, how we work, the plan, the engineering documents
  design/ daily/ integration/ issues/ results/   filled by the application (each has a NOTE.txt)
  proposals/           every proposal shared for review, one folder each (it has a NOTE.txt)

Anyone may change anything, as a proposal: the application's Edit screen saves it with your key and
shares it into proposals/<id>/. Reviewers alone make it official: a design reviewer on the programme
file's reviewers list accepts it in the Review screen, which signs the changed files and seals their
group. Folder rights: proposals/, issues/, cases/ and results/ everyone may write; groups/, design/,
daily/, readable/ and integration/ only reviewers; apps/ and guides/ the code reviewer. The
application refuses a seal by anyone not on the list, whatever the folder rights.

To start: Drive for desktop shows this folder on your computer. Open apps/TRI-NETRA.html, choose
"Open a drive folder", and pick this folder (the one with groups and cases in it). The newest built
design.tndb in it is read. Help, at the top, has the guide for each screen and its tour.

Building today's design again after a group seals a release needs the installed application
(TRI-NETRA); the page reads the design.tndb that was built.

Keep "convert uploads" off on Drive: a converted file is no longer a design file. MANIFEST.json lists
every file with its size and MD5; python3 tools/drive_pack.py --verify "<this folder>" checks the
folder against it.

Built from {rev}. Nothing in it is sent anywhere; the application only reads and writes these files.
"""


def build(out, rev="this checkout", wasm=None):
    """The pack into `out`: (out, the number of node files). `wasm` is the engine's WebAssembly (built now when None)."""
    out = pathlib.Path(out)
    if out.exists():
        shutil.rmtree(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    wasm = engine_wasm.build_wasm() if wasm is None else wasm
    with tempfile.TemporaryDirectory() as t:
        t = pathlib.Path(t)
        db, _ = drive.pack(t / "drive")           # converted by tools/convert_2_0.py and checked; NOTE.txt, guides
        shutil.move(str(db), out)
        page = engine_wasm.page(t / "pages", wasm)
        (out / "apps").mkdir()
        shutil.move(str(page), out / APP)
    (out / "MANIFEST.json").unlink()
    (out / "proposals").mkdir()
    write_text(out / "proposals" / "NOTE.txt", PROPOSALS_NOTE + "\n")
    for name in GUIDES_3_0:
        shutil.copy2(ROOT / "docs" / name, out / "guides" / name)
    s = design_build.build(out, out / DESIGN)
    if s["refused"]:
        raise SystemExit("drive_pack: today's design leaves out: " + "; ".join(s["refused"][:5]))
    problems = tndb.check(out / DESIGN)
    if problems:
        raise SystemExit("drive_pack: today's design does not check: " + "; ".join(problems[:5]))
    nodes = len(list(out.glob("groups/*/nodes/*.node.tndb")))
    write_text(out / "START HERE.txt", START_HERE.format(rev=rev))
    write_text(out / "MANIFEST.json", json.dumps(manifest(out, rev), indent=1) + "\n")
    return out, nodes


def role(rel):
    """What a file of the pack is: the application, the design (what people change through the application), a guide, or
    what to read first."""
    if rel.startswith("apps/"):
        return "app"
    if rel.startswith(("groups/", "cases/", "readable/")) or rel == DESIGN:
        return "design"
    return "guide" if rel.startswith("guides/") else "readme"


def manifest(out, rev):
    """tools/drive.py's manifest (every file's path, size, SHA-256 and MD5, and the folders), with each file's role, what
    it was built from and the rules for what else may be in the folder."""
    m = drive.manifest(pathlib.Path(out), f"the Drive pack, built from {rev}: the application and the design as a 2.0 drive")
    for f in m["files"]:
        f["role"] = role(f["path"])
    return {**m, "built_from": rev, "allowed_extra": ALLOWED_EXTRA, "forbidden": FORBIDDEN}


def verify(folder, man, first_upload=False):
    """(problems, notes) of a Drive folder against a pack manifest."""
    folder = pathlib.Path(folder)
    problems, notes = [], []
    if not folder.is_dir():
        return [f"{folder} is not a folder"], notes
    want = {f["path"]: f for f in man["files"]}
    have = {p.relative_to(folder).as_posix(): p for p in folder.rglob("*") if p.is_file()}
    for path, f in want.items():
        p = have.get(path)
        if p is None:
            problems.append(f"missing: {path}")
        elif p.stat().st_size != f["size"] or drive.digests(p)[0] != f["sha256"]:
            if f["role"] == "design" and not first_upload:
                notes.append(f"changed since the pack (people's edits): {path}")
            else:
                problems.append(f"changed: {path} (expected the pack's file, {f['size']} bytes)")
    match = lambda r, pats: any(fnmatch.fnmatch(r, pat) for pat in pats)
    for path in sorted(set(have) - set(want)):
        if path == "MANIFEST.json":
            continue
        if match(path, man["forbidden"]):
            problems.append(f"must not be here: {path}")
        elif " (1)." in path or "conflict" in path.lower():
            problems.append(f"Drive conflict copy, to be resolved: {path}")
        elif match(path, man["allowed_extra"]):
            notes.append(f"made on Drive or by the application: {path}")
        else:
            problems.append(f"should not be here: {path}")
    for path, p in sorted(have.items()):
        if path.endswith(".tndb"):
            problems += [f"{path}: {e}" for e in tndb.check(p)]
    return problems, notes


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default=str(ROOT / "dist" / "trinetra-drive-pack"))
    ap.add_argument("--rev", default="this checkout", help="what it was built from (CI passes the commit)")
    ap.add_argument("--verify", metavar="DIR", help="check a Drive folder against a pack's manifest")
    ap.add_argument("--pack", help="the manifest to check against (default: DIR/MANIFEST.json)")
    ap.add_argument("--first-upload", action="store_true", help="design files must equal the pack's (no edits yet)")
    a = ap.parse_args(argv)
    if a.verify:
        mf = pathlib.Path(a.pack) if a.pack else pathlib.Path(a.verify) / "MANIFEST.json"
        if not mf.is_file():
            raise SystemExit(f"drive_pack: no manifest at {mf} (upload MANIFEST.json with the pack, or pass --pack)")
        man = json.loads(mf.read_text(encoding="utf-8"))
        problems, notes = verify(a.verify, man, a.first_upload)
        for n in notes:
            print("  note: " + n)
        for p in problems:
            print("  PROBLEM: " + p)
        print(f"drive_pack verify: {len(man['files'])} files expected, {len(problems)} problem(s), {len(notes)} note(s)")
        return 1 if problems else 0
    try:
        out, n = build(a.out, a.rev)
    except (engine_wasm.EngineWasmError, engine_wasm.pages.PageError) as e:
        for line in str(e).splitlines():
            print("drive_pack: " + line, file=sys.stderr)
        return 1
    print(f"drive_pack: {out}: the application ({APP}), {len(list((out / 'groups').iterdir()))} groups, {n} node files, today's design ({DESIGN})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
