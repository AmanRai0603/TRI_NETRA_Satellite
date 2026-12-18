#!/usr/bin/env python3
"""The referents' ledger (S13.12; docs/S13_INVENTORY.md TS12-BSK, TS12-OREKIT, VAL; DR-vv-009, DR-vv-010): runs the tests that
compare the engine with Basilisk and Orekit and writes what they measured, test by test, with the bound each holds and its verdict,
and the referents that could not be run with the reason.

    python3 tools/referents.py          run the comparisons; write results/referents.json and results/REFERENTS.md

The numbers are the tests' own printed lines (cargo test --release ... -- --nocapture, and tests/test_referents.py for the OEM
through Orekit), kept verbatim beside the figures read from them; a verdict is the test's outcome, never recomputed here. A test that
cannot run (a package absent, the engine not built) is reported as not run, with the runner's reason.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved."""
import importlib.metadata as md
import json
import re
import subprocess
import sys

from common import ROOT

OUT_JSON = ROOT / "results" / "referents.json"
OUT_MD = ROOT / "results" / "REFERENTS.md"

# (test, crate, file, item, referent, what, bound, the printed line's prefix)
CARGO = [
    ("a_torque_free_body_follows_basilisk", "adcs-sim-core", "basilisk_reference", "TS12-BSK", "Basilisk",
     "torque-free asymmetric body, 1,200 s", "attitude within 0.1 deg", "basilisk torque_free:"),
    ("a_gravity_gradient_libration_follows_basilisk", "adcs-sim-core", "basilisk_reference", "TS12-BSK", "Basilisk",
     "gravity-gradient libration on a 550 km circle, two orbits", "attitude within 0.1 deg", "basilisk gg_libration:"),
    ("a_bdot_detumble_in_a_centred_dipole_follows_basilisk", "adcs-sim-core", "basilisk_reference", "TS12-BSK", "Basilisk",
     "B-dot detumble in IGRF-14's centred dipole, 6,000 s", "attitude within 0.1 deg; field within 1 nT", "basilisk bdot_dipole:"),
    ("a_wheel_pd_hold_follows_basilisk", "adcs-sim-core", "basilisk_reference", "TS12-BSK", "Basilisk",
     "three-wheel PD hold from 20 deg, 300 s", "attitude within 0.1 deg; initial momentum equal", "basilisk wheel_pd: 61"),
    ("gcrf_to_itrf_is_orekits_within_a_milliarcsecond", "adcs-pop", "orekit_reference", "TS12-OREKIT", "Orekit",
     "GCRF to ITRF, IERS 2010, 18 epochs of 2025 (with and without the tidal EOP)", "under 1 mas", "orekit frame worst"),
    ("the_forces_one_at_a_time_are_orekits_to_1e_12", "adcs-pop", "orekit_reference", "TS12-OREKIT", "Orekit",
     "EGM2008 20x20 at 9 points; Schwarzschild at 3 states", "1e-12 relative", "orekit forces:"),
    ("the_cannonball_drag_on_a_shared_density_is_orekits_to_1e_12", "adcs-pop", "orekit_reference", "TS12-OREKIT", "Orekit",
     "cannonball drag on Orekit's density at 3 states", "1e-12 relative (fails: an expected failure, a finding)", "orekit drag: cannonball"),
    ("a_seven_day_orbit_follows_orekit_within_100_m_along_track", "adcs-pop", "orekit_reference", "TS12-OREKIT, VAL 3", "Orekit",
     "7-day orbit, the 20x20 field alone, hourly states", "along-track within 100 m", "orekit 7-day orbit"),
]
PY = [("test_the_states_are_the_inputs", "test_referents.OemThroughOrekit", "VAL 4", "Orekit",
       "an OEM written by `adcs oem`, read by Orekit's OemParser (header, metadata, 121 epochs and states)",
       "the states equal the written digits", "OEM through Orekit's OemParser")]

BLOCKED = [
    ("TS12-42", "NASA 42", "GitHub only (github.com/nasa/42 answers 403 through the proxy); on no package registry"),
    ("TS12-OREKIT (third body, SRP, solid tides)", "Orekit with the Sun and Moon",
     "Orekit reads JPL ephemerides only in its binary DE form (lnxp/unxp); no registry ships one and gitlab.orekit.org (orekit-data) "
     "is not reachable; the repository's DE440 (de440s.bsp, an SPK kernel) offered under its own name and as unxp2000.440 is refused: "
     "'no JPL ephemerides binary files found' (the fixture's X lines)"),
    ("TS12-BSK (SPICE, the WMM field)", "Basilisk's SPICE kernels and downloaded fields",
     "fetched through pooch from GitHub, not reachable; the four scenarios use none of them"),
    ("VAL 1", "precise orbits of GRACE-FO and Swarm (ITSG kinematic orbits)", "the hosts (ITSG, ESA, GFZ ISDC) are off the registries"),
    ("VAL 2", "TU Delft accelerometer densities", "thermosphere.tudelft.nl is off the registries"),
    ("VAL 5 (SGP4 set)", "the SGP4 verification set (AIAA 2006-6753)",
     "not a network block: POP has no SGP4 to verify (the audit's 'once SGP4 exists'); the set itself ships in the sgp4 package"),
    ("VAL 5 (frame reduction)", "Vallado's chapter 3 worked example", "the book is not reachable; the frames are held to ERFA and now Orekit"),
    ("VAL 6 (DTM2020)", "DTM2020's Fortran test outputs", "the distribution site is off the registries (docs/references.toml env_dtm2020)"),
    ("VAL 6 (DE440 to Horizons)", "JPL Horizons / NAIF", "ssd.jpl.nasa.gov and naif.jpl.nasa.gov are off the registries; DE440 is held to "
     "jplephem on the same kernel (env_de440)"),
]


def versions():
    out = {}
    for p in ("bsk", "orekit-jpype", "JPype1", "astropy-iers-data", "numpy"):
        try:
            out[p] = md.version(p)
        except md.PackageNotFoundError:
            out[p] = None
    return out


def run_cargo(crate, test):
    cmd = ["cargo", "test", "--locked", "--release", "-p", crate, "--test", test, "--", "--nocapture", "--test-threads", "1"]
    p = subprocess.run(cmd, cwd=ROOT / "engine", capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def block(text, name):
    """The lines a test printed, from its `test NAME ... ` line to the next test's (with --nocapture the test's own lines follow
    the dots and its outcome comes last)."""
    out, on = [], False
    for ln in text.splitlines():
        if ln.startswith("test "):
            if on:
                break
            if re.match(rf"test {re.escape(name)}(?: - should panic)? \.\.\. ", ln):
                on = True
                ln = ln.split(" ... ", 1)[1]
        if on:
            out.append(ln.strip())
    return out


def outcome(lines):
    word = next((w for w in reversed(lines) if w in ("ok", "FAILED", "ignored")), None)
    return {"ok": "pass", "FAILED": "fail", "ignored": "not run", None: "not run"}[word]


def line(lines, prefix):
    return next((ln for ln in lines if ln.startswith(prefix)), "")


def main(argv=None):
    rows, logs = [], {}
    for name, crate, test, item, ref, what, bound, prefix in CARGO:
        key = (crate, test)
        if key not in logs:
            logs[key] = run_cargo(crate, test)
        lines = block(logs[key][1], name)
        v = outcome(lines)
        if "expected failure" in bound:
            # a should_panic test passes when the comparison fails the bound
            v = "fails the bound (expected failure, a finding)" if v == "pass" else f"{v} (the expected failure no longer fails: revisit)"
        rows.append({"item": item, "referent": ref, "test": f"engine/crates/{crate}/tests/{test}.rs::{name}", "what": what,
                     "bound": bound, "verdict": v, "measured": line(lines, prefix)})
    for name, cls, item, ref, what, bound, prefix in PY:
        p = subprocess.run([sys.executable, "-m", "unittest", "-v", f"{cls}.{name}"], cwd=ROOT / "tests", capture_output=True, text=True)
        text = p.stdout + p.stderr
        m = re.search(rf"{name} .*?\.\.\. (?:\n.*?\n)?(ok|FAIL|ERROR|skipped.*)$", text, re.M)
        v = "pass" if m and m.group(1) == "ok" else ("not run: " + m.group(1) if m and m.group(1).startswith("skipped") else "fail")
        rows.append({"item": item, "referent": ref, "test": f"tests/test_referents.py::{cls.split('.')[1]}.{name}", "what": what,
                     "bound": bound, "verdict": v, "measured": line([ln.strip() for ln in text.splitlines()], prefix)})
    doc ={"step": "S13.12", "versions": versions(), "comparisons": rows,
           "blocked": [{"item": i, "referent": r, "why": w} for i, r, w in BLOCKED]}
    OUT_JSON.write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8")
    md_lines = ["# Referents: the engine against Basilisk and Orekit (S13.12)", "",
                "Written by `python3 tools/referents.py` from the tests' own printed lines; a verdict is the test's outcome. "
                "The fixtures are the referents' (tests/data/basilisk_reference_make.py, tests/data/orekit_reference_make.py), "
                "and tests/test_referents.py holds each committed fixture to what its package writes today.", "",
                "Packages: " + ", ".join(f"{k} {v}" for k, v in doc["versions"].items() if v) + ".", "",
                "| item | referent | what | bound | verdict | measured (the test's line) |", "|---|---|---|---|---|---|"]
    for r in rows:
        md_lines.append(f"| {r['item']} | {r['referent']} | {r['what']} | {r['bound']} | {r['verdict']} | {r['measured'].replace('|', '/')} |")
    md_lines += ["", "## Not run, and why", "", "| item | referent | why |", "|---|---|---|"]
    md_lines += [f"| {b['item']} | {b['referent']} | {b['why']} |" for b in doc["blocked"]]
    md_lines += ["", "Copyright (c) 2026 Agastya. All rights reserved.", ""]
    OUT_MD.write_text("\n".join(md_lines), encoding="utf-8")
    print(f"wrote {OUT_JSON.relative_to(ROOT)} and {OUT_MD.relative_to(ROOT)}: "
          + ", ".join(f"{r['item']} {r['verdict']}" for r in rows))
    return 1 if any(r["verdict"] == "fail" or "revisit" in r["verdict"] for r in rows) else 0


if __name__ == "__main__":
    sys.exit(main())
