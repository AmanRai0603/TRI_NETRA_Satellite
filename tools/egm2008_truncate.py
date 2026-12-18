#!/usr/bin/env python3
"""Truncate ICGEM's EGM2008.gfc (degree 2190) to degree and order N, keeping the file's header and its coefficient lines verbatim.

    python3 tools/egm2008_truncate.py SOURCE.gfc OUT.gfc [N]      (N defaults to 20)

The output states what it is: the source's URL, its sha256 and the date it was fetched are passed on the command line
(--url, --fetched), the truncation is stated in header comments, and `max_degree` is rewritten. Every number is the source's text.
Used once, for S12.8 (docs/S12_INVENTORY.md T4/P7); the output is committed as engine/crates/adcs-pop/data/gravity_tides/EGM2008_n20.gfc.
"""
import argparse
import hashlib
import pathlib


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("source")
    ap.add_argument("out")
    ap.add_argument("n", nargs="?", type=int, default=20)
    ap.add_argument("--url", required=True)
    ap.add_argument("--fetched", required=True)
    a = ap.parse_args()
    raw = pathlib.Path(a.source).read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    lines = raw.decode("ascii").splitlines()
    end = next(i for i, ln in enumerate(lines) if ln.startswith("end_of_head"))
    out = [f"# TRUNCATED to degree and order {a.n} from the ICGEM file EGM2008.gfc (max_degree 2190, {len(raw)} bytes) by tools/egm2008_truncate.py;",
           f"# source URL {a.url} , fetched {a.fetched} , sha256 of the source file {sha};",
           "# the header below is the source's with max_degree rewritten; every coefficient line is the source's, verbatim; degree 1 is not in the source (zero, geocentric)."]
    for ln in lines[:end + 1]:
        out.append(f"max_degree                  {a.n}" if ln.startswith("max_degree") else ln)
    for ln in lines[end + 1:]:
        t = ln.split()
        if t and t[0] == "gfc" and int(t[1]) <= a.n:
            out.append(ln)
    pathlib.Path(a.out).write_text("\n".join(out) + "\n", encoding="ascii")
    print(f"{a.out}: {len(out)} lines, source sha256 {sha}")


main()
