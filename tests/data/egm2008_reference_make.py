#!/usr/bin/env python3
"""Writes tests/data/egm2008_reference.txt: the independent reference of S12.8 (T4, P7, env_egm2008_20x20).

Nothing in it is the repository's code, only the Python standard library (decimal, 60 digits). It reads the committed ICGEM
truncation (engine/crates/adcs-pop/data/gravity_tides/EGM2008_n20.gfc) with its own parser and evaluates, at a few Earth-fixed
positions, the acceleration of the potential
    V = GM/r sum_n (a/r)^n sum_m Pbar_nm(sin phi) (Cbar_nm cos m lambda + Sbar_nm sin m lambda)
with the fully normalised associated Legendre functions made from the exact unnormalised ones (the closed recurrence in n, with
the normalisation factor sqrt((2 - d_m0)(2n + 1)(n - m)!/(n + m)!) from exact factorials), cos m lambda and sin m lambda from the
angle-addition recurrence on x/rho and y/rho, and the acceleration as the gradient of V in Cartesian coordinates by a central
difference of 1e-9 m in 60-digit arithmetic (error about 1e-18 relative): no derivative identity, no Cunningham recursion, no
Pines, nothing the engine's code does. The engine reads the same file and must agree to 1e-12 (engine/crates/adcs-pop/tests/egm2008.rs).
Run once, the file committed; nothing runs this generator. Run:  python3 tests/data/egm2008_reference_make.py
"""
import pathlib
from decimal import Decimal as D, getcontext

getcontext().prec = 60
ROOT = pathlib.Path(__file__).resolve().parents[2]
GFC = ROOT / "engine/crates/adcs-pop/data/gravity_tides/EGM2008_n20.gfc"
OUT = pathlib.Path(__file__).with_name("egm2008_reference.txt")


def read_gfc(path):
    hdr, C, S, body = {}, {}, {}, False
    for ln in path.read_text().splitlines():
        t = ln.split()
        if not t or ln.startswith("#"):
            continue
        if not body:
            hdr[t[0]] = t[1]
            body = t[0] == "end_of_head"
        elif t[0] == "gfc":
            n, m = int(t[1]), int(t[2])
            C[n, m], S[n, m] = D(t[3].replace("d", "e")), D(t[4].replace("d", "e"))
    return D(hdr["earth_gravity_constant"]), D(hdr["radius"]), int(hdr["max_degree"]), C, S


GM, A, NMAX, C, S = read_gfc(GFC)
FACT = [1]
for k in range(1, 2 * NMAX + 2):
    FACT.append(FACT[-1] * k)


def potential(x, y, z):
    r = (x * x + y * y + z * z).sqrt()
    rho = (x * x + y * y).sqrt()
    t, u = z / r, rho / r                      # sin phi, cos phi
    cl, sl = x / rho, y / rho                  # cos lambda, sin lambda
    # unnormalised P_nm(t) = (-1)^m (2m-1)!! u^m for n = m (Condon-Shortley phase left out: the sign cancels in Pbar C and S as the
    # file's coefficients are for the phase-free functions), then P_{m+1,m} = (2m+1) t P_mm, then the n-recurrence
    P = {}
    for m in range(NMAX + 1):
        pmm = D(1)
        for k in range(1, m + 1):
            pmm *= (2 * k - 1) * u
        P[m, m] = pmm
        if m + 1 <= NMAX:
            P[m + 1, m] = (2 * m + 1) * t * pmm
        for n in range(m + 2, NMAX + 1):
            P[n, m] = ((2 * n - 1) * t * P[n - 1, m] - (n + m - 1) * P[n - 2, m]) / (n - m)
    cm, sm = [D(1)], [D(0)]
    for m in range(1, NMAX + 1):
        cm.append(cm[-1] * cl - sm[-1] * sl)
        sm.append(sm[-1] * cl + cm[-2] * sl)
    v = D(0)
    for n in range(0, NMAX + 1):
        s = D(0)
        for m in range(0, n + 1):
            if (n, m) not in C:
                continue
            nf = D((2 - (m == 0)) * (2 * n + 1) * FACT[n - m]) / D(FACT[n + m])
            s += nf.sqrt() * P[n, m] * (C[n, m] * cm[m] + S[n, m] * sm[m])
        v += (A / r) ** n * s
    return GM / r * v


def accel(p, h=D("1e-9")):
    g = []
    for i in range(3):
        a, b = list(p), list(p)
        a[i] += h
        b[i] -= h
        g.append((potential(*a) - potential(*b)) / (2 * h))
    return g


# Earth-fixed positions [m] at 550 km altitude (r = a + 550 km) and other radii: equator, 45 deg, a high latitude, a polar one, off-meridian
POINTS = [(6928136.3, 0, 0), (0, 6928136.3, 0), (4898594.3, 0, 4898594.3), (-3000000, 4500000, 4600000), (1500000, -2200000, 6500000),
          (-5400000, -3300000, -2700000), (6600000, 1900000, -1700000), (7378136.3, 100000, 200000), (30000, 40000, 6928000)]
lines = [f"# egm2008_reference_make.py: the acceleration [m/s^2] of EGM2008 to degree and order {NMAX} (the file's GM, radius and coefficients) at Earth-fixed positions [m]",
         "# (gradient of the potential by a 60-digit central difference of 1e-9 m); a row x y z ax ay az (17 significant digits)"]
for p in POINTS:
    a = accel([D(c) for c in p])
    lines.append(" ".join(str(c) for c in p) + " " + " ".join(f"{float(c):.17g}" for c in a))
OUT.write_text("\n".join(lines) + "\n")
print(OUT, len(POINTS), "points")
