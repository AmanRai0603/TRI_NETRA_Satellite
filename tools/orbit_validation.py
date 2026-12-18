#!/usr/bin/env python3
"""The orbit validation readers (docs/S13_INVENTORY.md P13, decision DR-vv-010: they live in Python in tools/, for the
validation campaign; Rust holds only the OEM export). A port of matlab_sils/pop/06_validation's read_sp3.m,
rtn_project.m and rtn_stats.m, with the refusals the MATLAB did not make: a file that is not SP3, an epoch count the
header does not keep, a file with no EOF, epochs that do not increase, a satellite not in the file or one not chosen
when the file holds several are each refused by name; nothing is guessed. Nothing here is a model or a value.

    python3 tools/orbit_validation.py sp3 FILE [SAT]     print the epochs and states a SP3-c/d file holds

Not ported (stated open in docs/S13_PROGRESS.md): the ITSG gravity metrics and the TLE reader (parseTLE, tle2eci).

Copyright (c) 2026 Agastya. All rights reserved."""
import math
import sys
from pathlib import Path

import numpy as np


class ValidationError(ValueError):
    """A file or a series the readers refuse, with the reason."""


def _mjd(y, mo, d, h, mi, s):
    """Modified Julian Date of a calendar date (proleptic Gregorian, the file's own time system; no leap seconds)."""
    a = (14 - mo) // 12
    yy, mm = y + 4800 - a, mo + 12 * a - 3
    jdn = d + (153 * mm + 2) // 5 + 365 * yy + yy // 4 - yy // 100 + yy // 400 - 32045
    return (jdn - 2400001) + (h * 3600 + mi * 60 + s) / 86400.0


def read_sp3(path, sat=None):
    """Read an SP3-a/b/c/d file. Returns {epochs: [(Y, Mo, D, h, mi, s)], mjd, r_ecef [m] (N x 3), v_ecef [m/s] (N x 3, NaN
    where the file has none or marks it bad), has_vel, sat, version, time_system, coord_system, n_epochs}. A position of
    0.000000 and a velocity of 999999.999999 are the format's bad or absent values and are NaN here."""
    path = Path(path)
    try:
        lines = path.read_text(errors="strict").split("\n")
    except (OSError, UnicodeDecodeError) as e:
        raise ValidationError(f"{path}: cannot be read as text ({e}); a compressed file must be unpacked first")
    lines = [ln.rstrip("\r") for ln in lines]
    while lines and lines[-1].strip() == "":
        lines.pop()
    if not lines:
        raise ValidationError(f"{path}: empty file")
    head = lines[0]
    if len(head) < 51 or head[0] != "#" or head[1] not in "abcd" or head[2] not in "PV":
        raise ValidationError(f"{path}: not an SP3 file: the first line must be '#', the version a to d and the type P or V (unknown SP3 version)")
    version, has_v_flag = head[1], head[2] == "V"
    try:
        n_hdr = int(head[32:39])
    except ValueError:
        raise ValidationError(f"{path}: the epoch count of line 1 (columns 33-39) is not a number")
    coord = head[46:51].strip()
    if lines[-1].strip() != "EOF":
        raise ValidationError(f"{path}: no EOF line at the end (truncated file)")
    time_system = ""
    for ln in lines:
        if ln.startswith("%c"):
            time_system = ln[9:12].strip() if len(ln) >= 12 else ""
            break
    epochs, rows, curr = [], {}, None            # rows: sat -> {"p": {epoch index: xyz}, "v": {...}}
    order = []
    for k, ln in enumerate(lines[1:-1], start=2):
        if not ln:
            continue
        c = ln[0]
        if c == "*":
            f = ln[1:].split()
            if len(f) != 6:
                raise ValidationError(f"{path}:{k}: an epoch line needs year month day hour minute second")
            try:
                ep = (int(f[0]), int(f[1]), int(f[2]), int(f[3]), int(f[4]), float(f[5]))
            except ValueError:
                raise ValidationError(f"{path}:{k}: an epoch line with a field that is not a number")
            if epochs and _mjd(*ep) <= _mjd(*epochs[-1]):
                raise ValidationError(f"{path}:{k}: epochs are not monotonic increasing")
            epochs.append(ep)
            curr = len(epochs) - 1
        elif c in "PV" and curr is not None:
            sid = ln[1:4]
            try:
                x = [float(ln[4 + 14 * i:18 + 14 * i]) for i in range(3)]
            except ValueError:
                raise ValidationError(f"{path}:{k}: a {c} record whose x y z are not numbers")
            if sid not in rows:
                rows[sid] = {"p": {}, "v": {}}
                order.append(sid)
            rows[sid]["p" if c == "P" else "v"][curr] = x
    if not epochs:
        raise ValidationError(f"{path}: no epochs read")
    if len(epochs) != n_hdr:
        raise ValidationError(f"{path}: line 1 states {n_hdr} epochs and the file holds {len(epochs)} epochs")
    if sat is None:
        if len(order) != 1:
            raise ValidationError(f"{path}: the file holds {len(order)} satellites ({', '.join(order)}): say which")
        sat = order[0]
    if sat not in rows:
        raise ValidationError(f"{path}: satellite {sat} is not in the file (it holds {', '.join(order)})")
    n = len(epochs)
    r = np.full((n, 3), np.nan)
    v = np.full((n, 3), np.nan)
    for i, x in rows[sat]["p"].items():
        if any(abs(t) > 0 for t in x):                       # 0.000000 on all three: bad or absent
            r[i] = np.array(x) * 1000.0                      # km -> m
    for i, x in rows[sat]["v"].items():
        if all(abs(t) < 999999.0 for t in x):                # 999999.999999: bad or absent
            v[i] = np.array(x) * 0.1                         # dm/s -> m/s
    return {"epochs": epochs, "mjd": [_mjd(*e) for e in epochs], "r_ecef": r, "v_ecef": v,
            "has_vel": bool(has_v_flag and not np.isnan(v).any()), "sat": sat, "version": version,
            "time_system": time_system, "coord_system": coord, "n_epochs": n}


def rtn_project(d, r, v):
    """Project the vectors d (N x 3) into the radial, along-track, cross-track triad of the orbit (r, v) (N x 3 each):
    R = r/|r|, N = r x v / |r x v|, T = N x R (the right-handed triad). Refuses a zero radius and a velocity along r."""
    d, r, v = (np.asarray(a, dtype=float) for a in (d, r, v))
    if not (d.ndim == 2 and d.shape[1] == 3 and d.shape == r.shape == v.shape):
        raise ValidationError(f"rtn_project: d, r and v must be N x 3 and alike, not {d.shape}, {r.shape}, {v.shape}")
    out = np.empty_like(d)
    for k in range(d.shape[0]):
        nr = np.linalg.norm(r[k])
        if not nr > 0:
            raise ValidationError(f"rtn_project: row {k} has no radius")
        R = r[k] / nr
        c = np.cross(r[k], v[k])
        nc = np.linalg.norm(c)
        if not nc > 1e-12 * nr * np.linalg.norm(v[k]):
            raise ValidationError(f"rtn_project: row {k}'s velocity is along its radius (or zero): no orbit plane")
        N = c / nc
        T = np.cross(N, R)
        out[k] = (d[k] @ R, d[k] @ T, d[k] @ N)
    return out


def rtn_stats(d, r, v):
    """The root-mean-square of the radial, along-track and cross-track components of d and of its length."""
    p = rtn_project(d, r, v)
    if p.shape[0] == 0:
        raise ValidationError("rtn_stats: no samples")
    rms = np.sqrt(np.mean(p ** 2, axis=0))
    return {"rms_r": float(rms[0]), "rms_t": float(rms[1]), "rms_n": float(rms[2]),
            "rms_3d": float(math.sqrt(np.mean(np.sum(p ** 2, axis=1)))), "n": int(p.shape[0])}


def main(argv):
    if len(argv) < 3 or argv[1] != "sp3":
        print("usage: python3 tools/orbit_validation.py sp3 FILE [SAT]", file=sys.stderr)
        return 2
    try:
        e = read_sp3(argv[2], argv[3] if len(argv) > 3 else None)
    except ValidationError as ex:
        print(f"error: {ex}", file=sys.stderr)
        return 2
    print(f"{e['sat']}: {e['n_epochs']} epochs, SP3-{e['version']}, {e['time_system']}, {e['coord_system']}, velocity {'yes' if e['has_vel'] else 'no'}")
    for ep, r in zip(e["epochs"], e["r_ecef"]):
        print(ep, [float(x) for x in r])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
