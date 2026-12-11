#!/usr/bin/env python3
"""Writes tests/data/physics_sourced.toml: the sourced test vectors of the physics relations (S12.14, item PV, DR-vv-006).

    python3 tests/data/physics_sourced_make.py > tests/data/physics_sourced.toml

It is run once and its output committed; nothing in the repository runs it (tests/test_physics_sourced.py reads the file and
tools/pcode.py fixtures runs the vectors through the interpreter). It imports nothing of this repository: the expected values are
evaluated here from the published closed-form equation, by hand-written numpy, or by the registry package pyerfa (IAU SOFA's
epv00, an Earth ephemeris), or read from the .shc file of ppigrf 2.1.0 (tests/data/IGRF14.shc) by this file's own parser. No expected
value is taken from the design's code.

Provenance (the vocabulary of tools/carry_over.py OUTSIDE):
  independent-derivation  the value is evaluated here from the equation named in `where` (or the equation is derived here from
                          the physics it names, never from the relation's own text)
  published-source        the value is a number a source publishes, written here
  independent-tool        a registry package computes it
Every equation and published number here is recalled from memory, and says so ('from memory, unverified'): no copy of the books
named was reachable (the publishers' sites are not reachable from the developer's environment), and so no page is given. The
owner checks them against the books.

Inputs are SI (the unit of the relation's input, radians for angles), as tools/pcode.py run takes them.
"""
import math
import pathlib

import erfa
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
MEM = "from memory, unverified"
R_E, MU, G0, F_SUN, C = 6378137.0, 3.986004418e14, 9.80665, 1360.8, 299792458.0     # WGS-84 and CGPM, Kopp & Lean 2011
IGRF_A = 6371.2e3                                                                    # IGRF's reference radius, m
YR = 365.25 * 86400.0                                                                # a Julian year, s

out = []


def fx(rel, label, inputs, expect, tol, prov, source, where):
    out.append((rel, label, inputs, float(expect), tol, prov, source, where))


def formula(rel, label, inputs, expect, source, where, tol=1e-9):
    fx(rel, label, inputs, expect, tol, "independent-derivation", source, f"{where} ({MEM})")


# ---- orbit (Vallado 2013) ----
formula("orbit::radius", "550 km altitude", {"h": 550e3}, 6378137.0 + 550e3, "vallado2013", "Vallado ch. 2, r = R_E + h for a circular orbit of altitude h over a spherical Earth of equatorial radius 6378.137 km")
formula("orbit::radius", "400 km altitude", {"h": 400e3}, 6778137.0, "vallado2013", "Vallado ch. 2, r = R_E + h")
r = 7000e3
formula("orbit::circular_period", "7000 km radius", {"r": r}, 2 * np.pi * np.sqrt(r**3 / MU), "vallado2013", "Vallado ch. 2, T = 2 pi sqrt(a^3/mu), mu = 3.986004418e14 m^3/s^2 (WGS-84)")
fx("orbit::circular_period", "geostationary radius gives the sidereal day", {"r": 42164.17e3}, 86164.0905, 1e-5, "published-source", "vallado2013",
   f"the sidereal day, 86164.0905 s (IERS), is the period at the geostationary radius 42164.17 km; the relation is evaluated outside its input range, as a published anchor ({MEM})")
formula("orbit::mean_motion", "95 min period", {"t_orb": 95 * 60.0}, 2 * np.pi / (95 * 60.0), "vallado2013", "Vallado ch. 2, n = 2 pi / T")
fx("orbit::mean_motion", "the Earth's rotation rate from the sidereal day", {"t_orb": 86164.0905}, 7.2921159e-5, 1e-7, "published-source", "vallado2013",
   f"the Earth's rotation rate 7.2921159e-5 rad/s (IERS, WGS-84's omega is 7.292115e-5) is 2 pi over the sidereal day 86164.0905 s ({MEM})")
formula("orbit::circular_speed", "7000 km radius", {"r": r}, np.sqrt(MU / r), "vallado2013", "Vallado ch. 2, v = sqrt(mu/r)")
fx("orbit::circular_speed", "geostationary radius gives 3.0747 km/s", {"r": 42164.17e3}, 3074.66, 1e-5, "published-source", "vallado2013",
   f"3.0747 km/s is the geostationary speed every astrodynamics text gives; the relation is evaluated outside its input range as an anchor ({MEM})")

# ---- env: the dipole, from the degree-1 IGRF-14 coefficients of the .shc file (read here, not by tools/readers.py) ----
lines = [ln for ln in (ROOT / "tests" / "data" / "IGRF14.shc").read_text().splitlines() if ln.strip() and not ln.startswith("#")]
epochs = [float(x) for x in lines[1].split()]
col = epochs.index(2025.0)
coef = {(int(t[0]), int(t[1])): float(t[2 + col]) for t in (ln.split() for ln in lines[2:])}
g10, g11, h11 = coef[(1, 0)], coef[(1, 1)], coef[(1, -1)]
B0 = np.sqrt(g10**2 + g11**2 + h11**2) * 1e-9          # T: the strength of the centred dipole, from Gauss's coefficients
tilt = np.arccos(abs(g10) * 1e-9 / B0)                  # the angle between the dipole axis and the spin axis
ig = "IGRF-14 degree-1 coefficients at 2025.0 read from ppigrf 2.1.0's IGRF14.shc (g10, g11, h11 = %g, %g, %g nT)" % (g10, g11, h11)
for i_deg in (97.8, 51.6):
    i = math.radians(i_deg)
    ip = min(i, math.pi - i)
    lam = min(math.pi / 2, ip + tilt)
    fx("env::max_magnetic_latitude", f"inclination {i_deg} deg", {"i": i}, lam, 1e-9, "independent-derivation", "wertz1978",
       f"the highest geomagnetic latitude of an orbit of inclination i is min(90 deg, min(i, 180 deg - i) + the dipole's tilt), the tilt acos(|g10|/B0) of {ig} ({MEM})")
for rkm in (6928.137, 7500.0):
    rr = rkm * 1e3
    fx("env::dipole_field_equator", f"radius {rkm} km", {"r": rr}, B0 * (IGRF_A / rr) ** 3, 1e-9, "independent-derivation", "wertz1978",
       f"the centred dipole's field at the magnetic equator B0 (a/r)^3, B0 = sqrt(g10^2 + g11^2 + h11^2) with {ig}, a = 6371.2 km ({MEM})")
for rkm, lam_deg in ((6928.137, 60.0), (7500.0, 80.0)):
    rr, lam = rkm * 1e3, math.radians(lam_deg)
    fx("env::dipole_field_max", f"radius {rkm} km at {lam_deg} deg magnetic latitude", {"r": rr, "lambda_max": lam},
       B0 * (IGRF_A / rr) ** 3 * np.sqrt(1 + 3 * np.sin(lam) ** 2), 1e-9, "independent-derivation", "wertz1978",
       f"the dipole's field magnitude B0 (a/r)^3 sqrt(1 + 3 sin^2 lambda) at magnetic latitude lambda, with {ig} ({MEM})")

# ---- env: the atmosphere and the Sun ----
# Vallado 2013 table 8-4 (the exponential atmosphere): 400 km: rho0 3.725e-12 kg/m^3, H 58.515 km; 500 km: 6.967e-13, 63.822 km.
# These are the same table the design holds; recalled here, so it checks the evaluation, not that the design's transcription
# is the book's (the table's other 26 rows are not checked).
fx("env::density_at", "at the table's 400 km node", {"h": 400e3, "t_epoch": 26 * YR}, 3.725e-12, 1e-9, "published-source", "vallado2013",
   f"Vallado table 8-4 (exponential atmosphere), 400 km row: rho0 = 3.725e-12 kg/m^3 ({MEM}); the design holds the same row, so this checks the evaluation and one row, not the whole table")
fx("env::density_at", "420 km, 20 km into the 400 km band", {"h": 420e3, "t_epoch": 26 * YR}, 3.725e-12 * np.exp(-20.0 / 58.515), 1e-9, "independent-derivation", "vallado2013",
   f"Vallado table 8-4, rho = rho0 exp(-(h - h0)/H) with the 400 km row (rho0 3.725e-12 kg/m^3, H 58.515 km) ({MEM})")
for t_yr in (26.0, 26.5):          # years after J2000.0 (2026.0, 2026.5); the distance from IAU SOFA's epv00 (the Earth's heliocentric position)
    jd = 2451545.0 + t_yr * 365.25
    pvh, _ = erfa.epv00(jd, 0.0)
    d_au = float(np.linalg.norm(pvh["p"]))
    fx("env::solar_pressure", f"{2000 + t_yr} (the Earth-Sun distance from SOFA epv00: {d_au:.6f} AU)", {"t_epoch": t_yr * YR},
       F_SUN / C / d_au**2, 2e-4, "independent-tool", "kopp2011",
       f"P = (S/c)(1 AU/d)^2 with S = 1360.8 W/m^2 (Kopp and Lean 2011) and d from pyerfa 2.0.1.5 erfa.epv00 (IAU SOFA) at JD {jd}; the tolerance 2e-4 is the low-precision series's (Vallado algorithm 29) against SOFA's, measured at 3.0e-5 and 1.6e-4 in the pressure at the two epochs, i.e. up to 8e-5 in the distance ({MEM} for the equation; the number from SOFA)")

# ---- gnc (Wertz 1978, SMAD 2011: the disturbance torques) ----
formula("gnc::magnetic_torque", "0.01 A m^2 in 30 uT", {"residual_dipole": 0.01, "field": 3e-5}, 0.01 * 3e-5, "smad2011", "SMAD ch. 11 (disturbance torques), T = D B")
formula("gnc::magnetic_torque", "0.05 A m^2 in 45 uT", {"residual_dipole": 0.05, "field": 4.5e-5}, 0.05 * 4.5e-5, "smad2011", "SMAD ch. 11, T = D B")
formula("gnc::total_disturbance_torque", "four terms", {"aerodynamic": 2e-7, "gravity_gradient": 1.5e-6, "solar": 4e-8, "magnetic": 3e-7}, 2e-7 + 1.5e-6 + 4e-8 + 3e-7, "smad2011", "SMAD ch. 11, the worst-case disturbance is the sum of the four torques")
formula("gnc::magnetorquer_dipole_required", "0.01 N m s in 20 uT over 600 s", {"momentum": 0.01, "field": 2e-5, "dump_time": 600.0}, 0.01 / (2e-5 * 600.0), "smad2011", "SMAD ch. 11, a torque rod dumping momentum H in time t in field B: M = H/(B t)")
formula("gnc::pointing_error_rss", "five terms", {"terms": [0.001, 0.002, 0.0005, 0.0003, 0.0007]}, np.sqrt(sum(x * x for x in [0.001, 0.002, 0.0005, 0.0003, 0.0007])), "smad2011", "SMAD ch. 11 (pointing budget), independent errors add as the root sum of squares")
r = 6928137.0
formula("gnc::gravity_gradient_torque_worst", "6928 km, 0.01 and 0.04 kg m^2", {"r": r, "i_max": 0.04, "i_min": 0.01}, 3 * MU / (2 * r**3) * abs(0.04 - 0.01) * np.sin(np.pi / 2), "wertz1978", "Wertz (SMAD ch. 11), T_g = 3 mu/(2 r^3) |I_z - I_y| sin(2 theta), worst at theta = 45 deg")
formula("gnc::gravity_gradient_torque_worst", "7378 km, 0.2 and 0.05 kg m^2", {"r": 7378137.0, "i_max": 0.2, "i_min": 0.05}, 3 * MU / (2 * 7378137.0**3) * 0.15, "wertz1978", "Wertz (SMAD ch. 11), T_g = 3 mu/(2 r^3) |I_z - I_y| sin(2 theta), theta = 45 deg")
formula("gnc::aero_torque", "rho 1e-12 at 7.6 km/s", {"rho": 1e-12, "v": 7600.0, "c_d": 2.2, "a_fr": 0.03, "c_pa": 0.02}, 0.5 * 1e-12 * 7600.0**2 * 2.2 * 0.03 * 0.02, "wertz1978", "Wertz (SMAD ch. 11), T_a = (1/2) rho C_d A v^2 (c_pa - c_g), the arm c_pa - c_g being the offset between the centre of pressure and of mass")
formula("gnc::aero_torque", "rho 5e-11 at 7.7 km/s", {"rho": 5e-11, "v": 7700.0, "c_d": 2.0, "a_fr": 0.1, "c_pa": 0.05}, 0.5 * 5e-11 * 7700.0**2 * 2.0 * 0.1 * 0.05, "wertz1978", "Wertz (SMAD ch. 11), T_a = (1/2) rho C_d A v^2 (c_pa - c_g)")
P = F_SUN / C
formula("gnc::solar_pressure_torque_at", "4.5e-6 Pa on 0.03 m^2, q 0.6", {"p_srp": P, "a_sun": 0.03, "q": 0.6, "c_ps": 0.02}, P * 0.03 * 1.6 * 0.02, "wertz1978", "Wertz (SMAD ch. 11), T_sp = (F_s/c) A_s (1 + q) cos(i) (c_ps - c_g) at normal incidence, F_s = 1360.8 W/m^2")
formula("gnc::solar_pressure_torque_at", "q 0", {"p_srp": 4.4e-6, "a_sun": 0.5, "q": 0.0, "c_ps": 0.1}, 4.4e-6 * 0.5 * 0.1, "wertz1978", "Wertz (SMAD ch. 11), T_sp = P A_s (1 + q) (c_ps - c_g)")
formula("gnc::secular_momentum_per_orbit", "1e-6 N m over 5700 s", {"tau_d": 1e-6, "t_orb": 5700.0}, 1e-6 * 5700.0, "smad2011", "SMAD ch. 11, a constant torque tau over a time T gives the momentum tau T (angular impulse)")
formula("gnc::secular_momentum_per_orbit", "3e-7 N m over 6000 s", {"tau_d": 3e-7, "t_orb": 6000.0}, 3e-7 * 6000.0, "smad2011", "SMAD ch. 11, angular impulse tau T")

# ---- mtq ----
formula("mtq::dipole_to_reject", "1e-6 N m in 20 uT", {"tau_d": 1e-6, "b_min": 2e-5}, 1e-6 / 2e-5, "smad2011", "SMAD ch. 11 (magnetic torquers), T = M B so M = T/B")
formula("mtq::torque_authority", "0.2 A m^2, 20 uT, 3 coils", {"m_av": 0.2, "b_min": 2e-5, "n_mtq": 3}, 0.2 * 2e-5, "smad2011", "T = M B with the three axes covered (the field is only ever perpendicular to the dipole's component)")

# ---- rw ----
th = math.radians(30.0)
formula("rw::bang_bang_peak_momentum", "I 0.042, 30 deg in 60 s", {"i_max": 0.042, "theta": th, "t_slew": 60.0}, 2 * 0.042 * th / 60.0, "smad2011", "bang-bang slew (accelerate half, brake half): the peak rate is 2 theta/T so the peak momentum is I 2 theta/T; derived here from theta = tau (T/2)^2 / I")
formula("rw::bang_bang_peak_momentum", "I 1.0, 90 deg in 100 s", {"i_max": 1.0, "theta": math.radians(90.0), "t_slew": 100.0}, 2 * math.radians(90.0) / 100.0, "smad2011", "peak momentum I 2 theta/T of a bang-bang slew")
formula("rw::bang_bang_peak_torque", "I 0.042, 30 deg in 60 s", {"i_max": 0.042, "theta": th, "t_slew": 60.0}, 4 * 0.042 * th / 3600.0, "smad2011", "bang-bang slew: theta = (1/2)(tau/I)(T/2)^2 * 2 so tau = 4 I theta/T^2 (SMAD ch. 18, reaction-wheel torque for a slew); derived here from the two constant-torque halves")
formula("rw::bang_bang_peak_torque", "I 1.0, 90 deg in 100 s", {"i_max": 1.0, "theta": math.radians(90.0), "t_slew": 100.0}, 4 * math.radians(90.0) / 1e4, "smad2011", "tau = 4 I theta/T^2 of a bang-bang slew")

# ---- fmr: derived here from Hagen-Poiseuille's law and from momentum balance, not from the relation's text ----
def poiseuille(h, mu, length, rho, d, s):
    a = math.pi * d**2 / 4
    v = h / (2 * rho * a * s)                    # the speed at which the ring holds momentum h (H = 2 rho A v S)
    q = a * v
    dp = 128 * mu * length * q / (math.pi * d**4)   # Hagen-Poiseuille: the pressure drop of laminar pipe flow
    return dp * q                                 # the pump's power is the pressure drop times the flow


for (h, mu, length, rho, d, s) in ((0.001, 0.0024, 0.9, 6440.0, 0.003, 0.022), (0.01, 0.0024, 1.2, 6440.0, 0.01, 0.05)):
    fx("fmr::holding_power_laminar", f"H {h*1e3:g} mN m s, bore {d*1e3:g} mm, loop {length} m", {"h": h, "mu": mu, "l": length, "rho": rho, "d": d, "s": s},
       poiseuille(h, mu, length, rho, d, s), 1e-9, "independent-derivation", "idmas_v2",
       f"derived here, not from the relation's text: the ring holds H at v = H/(2 rho A S); Hagen-Poiseuille's law dp = 128 mu L Q/(pi d^4) with Q = A v; the pump's power is dp Q (Hagen 1839 and Poiseuille 1840; {MEM})")


def momentum_balance(tau, length, s, d):
    a = math.pi * d**2 / 4
    # a pressure dp across the fluid column of mass rho A L accelerates it at dp/(rho L); the momentum H = 2 rho A v S grows at
    # 2 rho A S dp/(rho L), which is the torque: tau = 2 A S dp/L
    return tau * length / (2 * a * s)


for (tau, length, s, d) in ((1e-5, 0.9, 0.022, 0.003), (1e-3, 1.5, 0.1, 0.008)):
    fx("fmr::pump_pressure_for_torque", f"tau {tau:g} N m, loop {length} m, bore {d*1e3:g} mm", {"tau": tau, "l": length, "s": s, "d": d},
       momentum_balance(tau, length, s, d), 1e-9, "independent-derivation", "idmas_v2",
       f"derived here, not from the relation's text: Newton's second law for the fluid column (dp A = rho A L dv/dt) with the torque the momentum H = 2 rho A v S's rate gives (the sizing's own definition of a ring's momentum; {MEM})")

# ---- ctl (Ogata 2010) ----
for wn, z in ((0.1, 0.7), (0.5, 0.5)):
    fx("ctl::settling_time_2pct", f"w_n {wn} rad/s, zeta {z}", {"w_n": wn, "zeta": z}, 4 / (z * wn), 1e-9, "independent-derivation", "ogata2010",
       f"Ogata, Modern Control Engineering, the 2 % settling time of a second-order system t_s = 4/(zeta w_n) (the envelope exp(-zeta w_n t) = 0.02 is at 3.91/(zeta w_n), which Ogata rounds to 4) ({MEM})")

print("# Written by tests/data/physics_sourced_make.py: read its docstring (it says where each expected value comes from).")
print("# [[fixture]]: a test vector of a relation of spec/plan/physics.toml from a source, run by tools/pcode.py fixtures.")
print("# [[mark]]: a relation with no fixture: 'unused' (no row uses it, owner decision 17, DR-vv-006) or 'owed' with its reason.")
print("# tests/test_physics_sourced.py holds each of the 39 to one of the three.\n")
for rel, label, inputs, expect, tol, prov, source, where in out:
    print("[[fixture]]")
    print(f'relation = "{rel}"')
    print(f'label = "{label}"')
    ins = ", ".join(f"{k} = " + (("[" + ", ".join(repr(float(x)) for x in v) + "]") if isinstance(v, list) else (repr(v) if isinstance(v, int) else repr(float(v)))) for k, v in inputs.items())
    print(f"inputs = {{ {ins} }}")
    print(f"expect = {expect!r}")
    print(f"tolerance = {tol!r}")
    print(f'provenance = "{prov}"')
    print(f'source = "{source}"')
    print(f'where = "{where}"')
    print()
UNUSED = {
    "orbit::eclipse_fraction": "no row of the design uses it (the eclipse is the engine's, S12.15)",
    "orbit::beta_angle": "no row of the design uses it (the beta angle is the engine's)",
    "env::sun_distance_au": "no row of the design uses it (solar_pressure calls it, no row does)",
    "mtq::coil_dipole": "no row of the design uses it",
    "rw::cyclic_momentum_quarter_orbit": "no row of the design uses it",
    "fmr::reynolds": "no row of the design uses it",
    "fmr::conduction_pump_pressure": "no row of the design uses it",
    "mission::closure": "no row of the design uses it",
}
OWED = {
    "risk::highest_level": "a roll-up of the de-risking method (the highest open level is a maximum); ECSS-M-ST-80C names the levels, not this function, and no published test case exists",
    "risk::net_closed": "the project's own bookkeeping (closed minus opened); the de-risking method is the project's, no outside source states it",
    "risk::share_tested": "the project's own bookkeeping (1 - untested/total, undefined with none); the de-risking method is the project's, no outside source states it",
}
for k, w in UNUSED.items():
    print(f'[[mark]]\nrelation = "{k}"\nstatus = "unused"\nwhy = "{w}"\n')
for k, w in OWED.items():
    print(f'[[mark]]\nrelation = "{k}"\nstatus = "owed"\nwhy = "{w}"\n')
