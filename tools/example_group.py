#!/usr/bin/env python3
"""The example group (docs/S8_INVENTORY.md decision D5; docs/OPERATING_2_0.md §17): a small drive in
tests/fixtures/example_group/ that CI drives W1-W13 on, cut from the converted design and rebuilt the same every time.

    python3 tools/example_group.py gen      write the fixture (the keys are made once, and kept)
    python3 tools/example_group.py check    the committed fixture against what gen would make (exit 1 on a difference)
    python3 tools/example_group.py keys     make the three test keys that are missing (design/js/tnkeys_cli.mjs make-key)
    python3 tools/example_group.py variant DIR [--closure]
                                            the integration variant (S8.12, W6-W13; never committed): the same cut, plus the
                                            programme's group cut to the tree's root and the flight algorithm blocks
                                            --closure: the closure variant instead (S8.15b; never committed): the same cut, plus a
                                            closure that passes, the method that decides it and what it reads, so a node edited
                                            live moves a closure (docs/OPERATING_2_0.md section 8, point 4)

What it holds (a drive as tools/convert_2_0.py writes it, cut small):
  groups/fdir/    one branch: the group FDIR (its frame and mount on gq, three nodes with methods under fdir__carried, and
                  gq_2, gq_3), its baseline release 0.1 sealed by tools/convert_2_0.py's own seal_baseline
  groups/fsw/     the flight software's group cut to its one parameter-table block, which tools/design_build.py needs
  groups/programme/ the programme file, cut to no node: it registers the owner as the programme manager, and its reviewers list
                  names the owner as the first design reviewer (3.0.0: only a design reviewer seals a group or releases a design)
  cases/          the case ais_3u
  keys/           three TEST keys (an owner, a node engineer, a second person), registered as member keys of the fdir group file
  design/ daily/ integration/ issues/ results/   as on the drive, each with its NOTE.txt
  README.md       what it is, and the test passphrases (TEST ONLY: never a real key)

The converted design is made in a temporary folder (about 40 s) and the fixture cut from it; when the design or the conversion
changes, `check` says so and `gen` is run again. Nothing in the fixture is written by hand.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import filecmp
import json
import pathlib
import shutil
import sqlite3
import subprocess
import sys
import tempfile

import convert_2_0 as conv
import drive
import tndb
from common import ROOT

FIX = ROOT / "tests" / "fixtures" / "example_group"
KEYS_CLI = ROOT / "design" / "js" / "tnkeys_cli.mjs"
AT = "2026-12-07T00:00:00Z"
# (name, role in the registry, passphrase): TEST ONLY. The owner leads the group; the second person can check what the engineer writes.
PEOPLE = [("Test Owner", "subsystem engineer", "test-only owner passphrase"),
          ("Test Engineer", "node engineer", "test-only engineer passphrase"),
          ("Test Second", "node engineer", "test-only second passphrase")]
# what is cut: the group, the nodes kept (the group file lists exactly these)
CUT = {"fdir": ["fdir__carried", "fdir_rotor_health", "fdir_safe_mode", "fdir_sensor_health", "gq_2", "gq_3"],
       "fsw": ["lib_fsw_params_params"]}
CASES = ["ais_3u"]
# the integration variant (S8.12; not committed, made on demand by `variant DIR`): the same drive with the programme's group cut to the
# tree's root (mgm, under which its decisions hang) and the flight algorithm blocks (fsw/pseudocode 03-09) of the groups that hold
# them, so a design built from it can be flight-built and released with its images (W8), and the programme can decide (W10)
VARIANT_CUT = {**CUT, "fsw": CUT["fsw"] + ["fsw_clock", "fsw_drivers"], "ctl": ["fsw_allocation", "fsw_control", "fsw_steplaws"],
               "gdn": ["fsw_guidance", "fsw_modes"], "nav": ["fsw_estimation", "nav_onboard_orbit"], "programme": ["mgm"]}
# the closure variant (S8.15b; not committed, made by `variant DIR --closure`): the same drive with the settling-time closure of the
# case ais_img_3u, the only closure the converted design passes by analysis (kpi_settling_time_after_a_slew_analysis: gc_2, the
# settling time 4/(zeta w_n) of the control loop, against the requirement p2k_1 the case states), the nodes it reads (gc_0, gc_1), the
# KPI table that defines it (lib_spec_plan_kpis), and the flight software's magnetorquer loop frequency (fsw_tune_mtq_wn), a second
# natural frequency gc_2 can be bound to; its people are registered in ctl too, so a node engineer can write gc_2
CLOSURE_CUT = {**CUT, "fsw": CUT["fsw"] + ["fsw_tune_mtq_wn"], "ctl": ["gc", "gc_0", "gc_1", "gc_2"],
               "kpi": ["p2", "p2k", "p2k_1", "lib_spec_plan_kpis", "kpi_settling_time_after_a_slew_analysis"]}
CLOSURE_CASES = CASES + ["ais_img_3u"]
CLOSURE_PEOPLE_IN = ("fdir", "ctl")


def slug(name):
    return name.lower().replace(" ", "_")


def make_keys(root=FIX):
    """The test keys that are missing, made with the page's key code (the same scheme keys.rs opens)."""
    kd = pathlib.Path(root) / "keys"
    kd.mkdir(parents=True, exist_ok=True)
    for name, _role, passphrase in PEOPLE:
        f = kd / f"{slug(name)}.tnkey"
        if f.exists():
            continue
        o = subprocess.run(["node", str(KEYS_CLI), "make-key", name, passphrase, "600000"], capture_output=True, text=True, check=True)
        key = json.loads(o.stdout)
        f.write_text(json.dumps(key, indent=1, sort_keys=True) + "\n", encoding="utf-8")


def _cut(gd, gid, keep):
    """Cut a converted group to the nodes kept: its files, its group file's lists, and a new baseline release (each node's
    revision whys carried from the old one)."""
    revised = {}
    old = gd / "releases" / f"{gid}-0.1.tnrel"
    with sqlite3.connect(old) as c:
        for nid, content in c.execute("SELECT id, content FROM release_node"):
            revised[nid] = json.loads(content)["why"][1:]
    revised = {n: w for n, w in revised.items() if n in keep}
    for f in (gd / "nodes").glob("*.node.tndb"):
        if f.name[:-len(".node.tndb")] not in keep:
            f.unlink()
    old.unlink()
    q = ",".join("?" * len(keep))
    with sqlite3.connect(gd / f"{gid}.group.tndb") as c:
        c.execute(f"DELETE FROM group_node WHERE id NOT IN ({q})", keep)
        c.execute(f"DELETE FROM member_node WHERE node NOT IN ({q})", keep)
        c.execute(f"DELETE FROM edge WHERE from_node NOT IN ({q}) AND to_node NOT IN ({q})", keep * 2)
        c.execute(f"DELETE FROM contract WHERE node NOT IN ({q})", keep)
    return revised


def _programme(gd, root):
    """3.0.0 (docs/PLAN_3_0.md D2, D5): the programme file registers the owner as the programme manager, who puts himself first on
    the reviewers list as a design reviewer, so the test drive has a key that may seal a group and release a design."""
    name, _role, passphrase = PEOPLE[0]
    key = json.loads((root / "keys" / f"{slug(name)}.tnkey").read_text(encoding="utf-8"))
    row = {"name": name, "kind": "design", "public_key": key["public_key"], "fingerprint": key["fingerprint"], "added_at": AT, "added_by": name, "signature": ""}
    o = subprocess.run(["node", str(KEYS_CLI), "sign-reviewer", json.dumps(key), passphrase, json.dumps(row)], capture_output=True, text=True, check=True)
    r = json.loads(o.stdout)
    with sqlite3.connect(gd / "programme.group.tndb") as c:
        c.execute("INSERT INTO member_key VALUES (?, 'programme manager', ?, ?, NULL, ?, ?)", (name, key["public_key"], key["fingerprint"], AT, name))
        c.execute("INSERT INTO reviewer VALUES (?, ?, ?, ?, ?, ?, ?)", tuple(r[k] for k in ("name", "kind", "public_key", "fingerprint", "added_at", "added_by", "signature")))


def _register(gd, gid, root):
    """The people: their public keys in the group file's registry, and the first as the group's subsystem engineer."""
    with sqlite3.connect(gd / f"{gid}.group.tndb") as c:
        for name, role, _p in PEOPLE:
            key = json.loads((root / "keys" / f"{slug(name)}.tnkey").read_text(encoding="utf-8"))
            c.execute("INSERT INTO member_key VALUES (?, ?, ?, ?, ?, ?, ?)",
                      (name, role, key["public_key"], key["fingerprint"], None, AT, PEOPLE[0][0]))
        c.execute("UPDATE group_frame SET subsystem_engineer = ?, checker_required = 1", (PEOPLE[0][0],))


README = """# The example group (TEST ONLY)

A small drive for CI to drive the editing workflows W1-W13 on (docs/OPERATING_2_0.md §11; decision DR-app-005). It is cut from the
converted design by `tools/example_group.py` and rebuilt the same every time: `python3 tools/example_group.py check` says whether
this folder is what the script makes. Nothing here is a real design value, and nothing here is signed by a real person.

| path | holds |
|---|---|
| `groups/fdir/` | the group FDIR: its frame, its mount on `gq`, {fdir_nodes} nodes (three with methods) and the baseline release 0.1 |
| `groups/fsw/` | the flight software's group cut to its parameter-table block, which `tools/design_build.py` needs |
| `groups/programme/` | the programme file, cut to no node: {owner} is its programme manager and the first design reviewer on its reviewers list (3.0.0) |
| `cases/` | the case `ais_3u` |
| `keys/` | three test keys, one file each (`<name>.tnkey`: the public half and the private half locked with its passphrase) |
| `design/ daily/ integration/ issues/ results/` | as on the drive, empty but for their NOTE.txt |

Build it: `python3 tools/design_build.py tests/fixtures/example_group --out design.tndb`.

## The people and their passphrases (TEST ONLY: never use these for a real key)

The keys were made with the page's key code (`design/js/tnkeys_cli.mjs make-key`, Ed25519, locked by PBKDF2 600000 and AES-GCM) and
registered in `groups/fdir/fdir.group.tndb` (`member_key`), registered by {owner}.

| name | role | passphrase |
|---|---|---|
{people}

The seal of the baseline release is the conversion's, not a person's: `sealed 0.1, the converted baseline`. Every node is
`unconfirmed`, as converted.
"""


def build(out, cut=CUT, cases=None, people_in=("fdir",)):
    """The fixture, made into the empty folder `out` (with `cut`, another cut of the converted design: VARIANT_CUT, CLOSURE_CUT;
    `cases` the cases it holds, `people_in` the groups the test keys are registered in)."""
    out = pathlib.Path(out)
    cut = {**cut, "programme": cut.get("programme", [])}     # 3.0.0: every test drive has the programme file, with its reviewers list
    with tempfile.TemporaryDirectory() as d:
        c = pathlib.Path(d) / "converted"
        conv.convert(c)
        for gid, keep in cut.items():
            shutil.copytree(c / "groups" / gid, out / "groups" / gid)
        for cid in cases or CASES:
            (out / "cases").mkdir(exist_ok=True)
            shutil.copy2(c / "cases" / f"{cid}.tncase", out / "cases" / f"{cid}.tncase")
    for gid, keep in cut.items():
        gd = out / "groups" / gid
        revised = _cut(gd, gid, keep)
        if gid in people_in:
            _register(gd, gid, FIXED)
        if gid == "programme":
            _programme(gd, FIXED)
            if (gd / "nodes").is_dir() and not any((gd / "nodes").iterdir()):
                # git keeps no empty folder, and every group has its nodes/ folder: a programme file cut to no node says so in it
                (gd / "nodes" / "NOTE.txt").write_text("The programme's nodes. This test drive cuts the programme to no node: its group file is here "
                                                       "for the reviewers list (3.0.0).\n", encoding="utf-8")
        conv.seal_baseline(gd, gid, revised)
    for name, text in drive.NOTES.items():
        (out / name).mkdir(exist_ok=True)
        (out / name / "NOTE.txt").write_text(text + "\n", encoding="utf-8")
    shutil.copytree(FIXED / "keys", out / "keys")
    rows = "\n".join(f"| {n} | {r} | `{p}` |" for n, r, p in PEOPLE)
    (out / "README.md").write_text(README.format(fdir_nodes=len(CUT["fdir"]), owner=PEOPLE[0][0], people=rows), encoding="utf-8")


FIXED = FIX          # where the keys are read from: the committed fixture's own


def gen():
    make_keys(FIX)
    with tempfile.TemporaryDirectory() as d:
        new = pathlib.Path(d) / "example_group"
        new.mkdir()
        build(new)
        shutil.rmtree(FIX)
        shutil.copytree(new, FIX)
        problems = [str(p) for f in sorted(FIX.rglob("*")) if f.suffix in (".tndb", ".tnrel", ".tncase") for p in tndb.check(f)]
    return problems


def _same(a, b, problems, rel=""):
    cmp = filecmp.dircmp(a, b)
    problems += [f"only in the committed fixture: {rel}{n}" for n in cmp.left_only]
    problems += [f"only in what the script makes: {rel}{n}" for n in cmp.right_only]
    for n in cmp.common_files:
        x, y = (a / n).read_bytes(), (b / n).read_bytes()
        if x == y:
            continue
        # a design file is held by its content: SQLite records the library that last wrote it in the header (bytes 96-99),
        # so CI's Python (another SQLite) writes the same rows as other bytes
        if x.startswith(b"SQLite format 3\0") and y.startswith(b"SQLite format 3\0"):
            try:
                if tndb.dump(a / n) == tndb.dump(b / n):
                    continue
            except tndb.FormatError:
                pass
        problems.append(f"differs: {rel}{n}")
    for n in cmp.common_dirs:
        _same(a / n, b / n, problems, f"{rel}{n}/")


def check():
    """The differences between the committed fixture and what the script makes (empty when they are the same)."""
    if not FIX.is_dir():
        return [f"{FIX} does not exist; run `python3 tools/example_group.py gen`"]
    with tempfile.TemporaryDirectory() as d:
        new = pathlib.Path(d) / "example_group"
        new.mkdir()
        build(new)
        problems = []
        _same(FIX, new, problems)
    return problems


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["gen", "check", "keys", "variant"])
    ap.add_argument("dir", nargs="?", help="variant: the empty (or new) folder the integration variant is written into")
    ap.add_argument("--closure", action="store_true", help="variant: the closure variant (a closure that passes and what decides it) instead")
    a = ap.parse_args(argv)
    if a.cmd == "keys":
        make_keys()
        return 0
    if a.cmd == "variant":
        if not a.dir:
            ap.error("variant: say which folder (it must be new or empty)")
        out = pathlib.Path(a.dir)
        if out.exists() and any(out.iterdir()):
            ap.error(f"variant: {out} is not empty")
        out.mkdir(parents=True, exist_ok=True)
        if a.closure:
            build(out, CLOSURE_CUT, CLOSURE_CASES, CLOSURE_PEOPLE_IN)
        else:
            build(out, VARIANT_CUT)
        problems = [str(p) for f in sorted(out.rglob("*")) if f.suffix in (".tndb", ".tnrel", ".tncase") for p in tndb.check(f)]
        for p in problems:
            print(f"example_group: {p}", file=sys.stderr)
        print(f"example_group: variant written to {out}, {len(problems)} problem(s)")
        return 1 if problems else 0
    problems = gen() if a.cmd == "gen" else check()
    for p in problems:
        print(f"example_group: {p}", file=sys.stderr)
    print(f"example_group: {a.cmd}, {len(problems)} problem(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
