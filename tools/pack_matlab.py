#!/usr/bin/env python3
"""Build dist/TRINETRA_ADCS_SILS_matlab_<version>.zip — the downloadable MATLAB SILS.

    python3 tools/pack_matlab.py
    python3 tools/pack_matlab.py --bin windows-x86_64=DIR --bin linux-x86_64=DIR ...   (the release's)

Contents: matlab_sils/ (engine, POP, cases, data, examples, tests, tools),
an empty store/, the architecture plan, NOTICE and MANIFEST.sha256; with --bin, each system's
programs the twin runs, bin/<system>/adcs[.exe] and tndb[.exe] (the engine, which builds the
flight software's blob for every run, and the design library's command, trinetra.open), so the
unpacked twin runs without ADCS_BIN (asils.util.program, startup_asils says where it found them).
Deterministic: files sorted, fixed timestamps. Run it from the repository.
Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse, hashlib, pathlib, re, sys, zipfile
from common import atomic_path, ROOT

# the systems the twin's zip can carry programs for (the names asils.util.platform gives, as the Python package's)
SYSTEMS = ("windows-x86_64", "linux-x86_64", "macos-arm64", "macos-x86_64")
PROGRAMS = ("adcs", "tndb")
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--bin", action="append", default=[], metavar="SYSTEM=DIR",
                help=f"a system's programs ({', '.join(PROGRAMS)}) from DIR; SYSTEM is one of {', '.join(SYSTEMS)}")
a = ap.parse_args()
bins = []
for b in a.bin:
    system, _, d = b.partition("=")
    if system not in SYSTEMS or not d:
        sys.exit(f"--bin {b}: SYSTEM=DIR with SYSTEM one of {', '.join(SYSTEMS)}")
    if system in [x for x, _, _ in bins]:
        sys.exit(f"--bin {system}: given twice")
    exe = ".exe" if system.startswith("windows") else ""
    for p in PROGRAMS:
        src = pathlib.Path(d) / f"{p}{exe}"
        if not src.is_file():
            sys.exit(f"--bin {system}={d}: {src.name} is not there")
        bins.append((system, p + exe, src))

SRC = ROOT / "matlab_sils"
ver = re.search(r"'(asils-[0-9.]+)", (SRC / "+asils" / "version.m").read_text()).group(1)
name = f"TRINETRA_ADCS_SILS_matlab_{ver}"
out = ROOT / "dist" / f"{name}.zip"
out.parent.mkdir(exist_ok=True)

skip_dirs = {"store", "bin"}   # bin/: only the programs --bin names, never a local build left in the folder
files = []
for p in sorted(SRC.rglob("*")):
    rel = p.relative_to(SRC)
    if p.is_dir() or rel.parts[0] in skip_dirs or p.name.endswith((".log", ".asv")) or "__pycache__" in rel.parts:
        continue
    files.append((p, pathlib.PurePosixPath(name) / rel.as_posix()))
extra = {
    "docs/ARCHITECTURE_PLAN.md": ROOT / "docs" / "ARCHITECTURE_PLAN.md",
    "docs/RESULTS.md": ROOT / "docs" / "RESULTS.md",
    "docs/SELECTION.md": ROOT / "docs" / "SELECTION.md",
    "docs/OILS_HILS.md": ROOT / "docs" / "OILS_HILS.md",
    "docs/SOLUTION_PIPELINE.md": ROOT / "docs" / "SOLUTION_PIPELINE.md",
    "docs/SOLUTIONS.md": ROOT / "docs" / "SOLUTIONS.md",
    "docs/COMPONENTS.md": ROOT / "docs" / "COMPONENTS.md",
    "store/README.md": None,
}
man = []
FIXED = (2026, 9, 27, 0, 0, 0)
# the zip is written beside its name and renamed into place when whole
with atomic_path(out) as part, zipfile.ZipFile(part, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for src, arc in files:
        data = src.read_bytes()
        zi = zipfile.ZipInfo(str(arc), FIXED); zi.compress_type = zipfile.ZIP_DEFLATED; zi.external_attr = 0o644 << 16
        z.writestr(zi, data); man.append(f"{hashlib.sha256(data).hexdigest()}  {arc}")
    for system, prog, src in bins:
        data = src.read_bytes()
        a_ = f"{name}/bin/{system}/{prog}"
        zi = zipfile.ZipInfo(a_, FIXED); zi.compress_type = zipfile.ZIP_DEFLATED; zi.external_attr = 0o755 << 16
        z.writestr(zi, data); man.append(f"{hashlib.sha256(data).hexdigest()}  {a_}")
    for arc, src in extra.items():
        data = src.read_bytes() if src and src.exists() else (
            b"Your results are filed here: results/<scenario or campaign>/, trades/<trade>/:\n"
            b"channels.csv, manifest.json, rec.mat, case.csv (its figures and report: adcs figures / adcs report); trade.json, trade.png.\n")
        a = f"{name}/{arc}"
        zi = zipfile.ZipInfo(a, FIXED); zi.compress_type = zipfile.ZIP_DEFLATED; zi.external_attr = 0o644 << 16
        z.writestr(zi, data); man.append(f"{hashlib.sha256(data).hexdigest()}  {a}")
    zi = zipfile.ZipInfo(f"{name}/MANIFEST.sha256", FIXED); zi.compress_type = zipfile.ZIP_DEFLATED
    z.writestr(zi, "\n".join(man) + "\n")
print(out, f"{out.stat().st_size/1e6:.1f} MB, {len(man)} files; programs for "
      + (", ".join(sorted({s_ for s_, _, _ in bins})) if bins else "no system (the twin needs ADCS_BIN: pass --bin)"))
