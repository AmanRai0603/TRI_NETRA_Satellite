#!/usr/bin/env python3
"""Check a Drive pack (tools/drive_pack.py) against its MANIFEST.json, with nothing but Python 3: no repository,
no package to install. It travels with the release's drive pack, so whoever copies the pack to the Drive can check it
first.

    python3 verify_pack.py PACK_FOLDER [--pack MANIFEST.json] [--first-upload]

What it checks, as tools/drive_pack.py --verify does: every file the manifest lists is present, with its size and
SHA-256 (a changed design file is a note, people's edits being expected, unless --first-upload); nothing the manifest
forbids is in the folder, and anything else is either what the application or Drive writes (a note) or a problem; and
every .tndb file is a sound SQLite database (PRAGMA integrity_check). The full checks of a design file against the
design schema are the application's and the repository's (tools/drive_pack.py --verify, tools/drive.py verify).

Exit status 0 when there is no problem, 1 otherwise.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import fnmatch
import hashlib
import json
import pathlib
import sqlite3
import sys


def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sound_sqlite(p):
    """Problems of a .tndb file as an SQLite database: [] when it opens read-only and PRAGMA integrity_check is ok."""
    try:
        con = sqlite3.connect(f"{pathlib.Path(p).resolve().as_uri()}?mode=ro", uri=True)
        try:
            rows = con.execute("PRAGMA integrity_check").fetchall()
        finally:
            con.close()
    except sqlite3.Error as e:
        return [f"not a sound SQLite file: {e}"]
    return [] if rows == [("ok",)] else [f"integrity_check: {'; '.join(r[0] for r in rows[:5])}"]


def verify(folder, man, first_upload=False):
    """(problems, notes) of a pack folder against its manifest (the rules tools/drive_pack.py writes into it)."""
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
        elif p.stat().st_size != f["size"] or sha256(p) != f["sha256"]:
            if f.get("role") == "design" and not first_upload:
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
            problems += [f"{path}: {e}" for e in sound_sqlite(p)]
    return problems, notes


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("folder", help="the pack folder (the one with MANIFEST.json, groups/ and apps/ in it)")
    ap.add_argument("--pack", help="the manifest to check against (default: FOLDER/MANIFEST.json)")
    ap.add_argument("--first-upload", action="store_true", help="design files must equal the pack's (no edits yet)")
    a = ap.parse_args(argv)
    mf = pathlib.Path(a.pack) if a.pack else pathlib.Path(a.folder) / "MANIFEST.json"
    if not mf.is_file():
        print(f"verify_pack: no manifest at {mf} (pass --pack)", file=sys.stderr)
        return 1
    man = json.loads(mf.read_text(encoding="utf-8"))
    if man.get("schema") != "trinetra-drive-manifest/1":
        print(f"verify_pack: {mf} is not a Drive pack manifest (schema {man.get('schema')!r})", file=sys.stderr)
        return 1
    problems, notes = verify(a.folder, man, a.first_upload)
    for n in notes:
        print("  note: " + n)
    for p in problems:
        print("  PROBLEM: " + p)
    print(f"verify_pack: {len(man['files'])} files expected, {len(problems)} problem(s), {len(notes)} note(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
