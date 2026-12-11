#!/usr/bin/env python3
"""Writes tests/data/de440_reference.txt: the outside referent of S12.14 (V1) for env_de440 (the Sun, Earth-Moon barycentre, Earth
and Moon segments of the DE440 kernel the engine reads, and the geocentric Sun and Moon made from them).

The values are jplephem's (PyPI, MIT, Brandon Rhodes; installed as jplephem 2.24), an independent reader and Chebyshev evaluator of
JPL's SPK format, evaluating the kernel the repository ships (matlab_sils/pop/03_frames_time/ephemeris/data/de440s.bsp, NAIF's
DE440 'small' kernel, its comment area names Park et al., AJ 161, 105, 2021). Nothing here is the engine's code. The kernel's
numbers are JPL's, so this holds the engine's reader and its design slice (1 Dec 2026 to 1 Feb 2028 TDB) to what an independent
reader gets from the same file; it does not check DE440 itself against the sky.

Epochs are TDB Julian dates, inside the design's slice and outside it (the engine then reads the kernel). A row: jd_tdb, center,
target, then x y z [km] and vx vy vz [km/s] of the target relative to the centre, ICRF; a 'geo' row: the geocentric Sun (target
10) and Moon (target 301) in km and km/s from the composition  SSB->Sun - SSB->EMB - EMB->Earth  and  EMB->Moon - EMB->Earth.
Run once, the file committed:  python3 tests/data/de440_reference_make.py
"""
import pathlib

from jplephem.spk import SPK

ROOT = pathlib.Path(__file__).resolve().parents[2]
BSP = ROOT / "matlab_sils/pop/03_frames_time/ephemeris/data/de440s.bsp"
OUT = pathlib.Path(__file__).with_name("de440_reference.txt")
EPOCHS = [2451545.0, 2455197.25, 2459580.5, 2460676.75, 2461380.5, 2461640.125, 2461800.9, 2462003.3, 2462502.5, 2464000.0, 2470000.5]
SEG = [(0, 10), (0, 3), (3, 399), (3, 301)]
DAY = 86400.0


def state(k, c, t, jd):
    p, v = k[c, t].compute_and_differentiate(jd)
    return [float(x) for x in p] + [float(x) / DAY for x in v]


def main():
    k = SPK.open(str(BSP))
    rows = ["# jd_tdb center target x y z [km] vx vy vz [km/s]; center -1 marks a geocentric composition (target 10 Sun, 301 Moon)"]
    for jd in EPOCHS:
        for c, t in SEG:
            rows.append(f"{jd!r} {c} {t} " + " ".join(f"{x!r}" for x in state(k, c, t, jd)))
        s, b, e, m = (state(k, c, t, jd) for c, t in SEG)
        sun = [s[i] - b[i] - e[i] for i in range(6)]
        moon = [m[i] - e[i] for i in range(6)]
        rows.append(f"{jd!r} -1 10 " + " ".join(f"{x!r}" for x in sun))
        rows.append(f"{jd!r} -1 301 " + " ".join(f"{x!r}" for x in moon))
    OUT.write_text("\n".join(rows) + "\n")


if __name__ == "__main__":
    main()
