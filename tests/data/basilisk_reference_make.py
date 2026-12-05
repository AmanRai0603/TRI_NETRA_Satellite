#!/usr/bin/env python3
"""Writes tests/data/basilisk_reference.txt: the outside attitude referent of S13.12 (TS12-BSK, DR-vv-009; docs/references.toml
row att_basilisk), held by engine/crates/adcs-sim-core/tests/basilisk_reference.rs.

The values are Basilisk's (bsk 2.12.2 from PyPI, ISC licence, the AVS Lab of the University of Colorado Boulder): its spacecraft
hub (`spacecraft.Spacecraft`, MRP attitude, integrated with its own RKF78, `svIntegrators.svIntegratorRKF78`), its point-mass
gravity (`simIncludeGravBody.gravBodyFactory().createEarth()`, mu set to the value stated below), its gravity-gradient effector
(`GravityGradientEffector`), its centred-dipole field (`magneticFieldCenteredDipole`), its torque-rod effector (`MtbEffector`),
its reaction wheels (`reactionWheelStateEffector`, balanced wheels made by `simIncludeRW.rwFactory`) and its MRP-to-matrix
conversion (`RigidBodyKinematics.MRP2C`). Nothing here is this project's code. No scenario uses SPICE or a downloaded field
(Basilisk fetches those through pooch from GitHub, which the network does not reach): the planet sits at the origin and does not
turn.

What is the test's own and stated here (the engine's side flies the same): the two control laws, run as Basilisk Python modules at
0.1 s ahead of the dynamics, each reading the state at the start of the step and holding its command over it:
 * B-dot, m = k (w x B_B), with Basilisk's truth rate and its field rotated into the body by Basilisk's MRP2C;
 * the wheel PD hold, e = (C[1][2] - C[2][1], C[2][0] - C[0][2], C[0][1] - C[1][0]) / 2 of C_BN = MRP2C(sigma_BN) (the target is
   the inertial frame), the body torque -Kp e - Kd w, and each wheel's motor torque its negative on its own axis.
The dipole's Gauss coefficients are IGRF-14's at 2025.0, read here from the IAGA file the repository ships
(matlab_sils/data/igrf14coeffs.txt, columns 'IGRF 2025.0'), not from the engine's table.

Lines: `S <scenario> <name> <values>` (the stated inputs) and `D <scenario> t C_BN (9, row major) w_BN_B (3) [extra]`: the bdot
rows add B_N [T] from the dipole module at that time, the wheel rows each wheel's speed Omega [rad/s] relative to the body.
Run once with Basilisk installed, the file committed:  python3 tests/data/basilisk_reference_make.py
(tests/test_referents.py runs it again when bsk imports and holds the committed file to it.)
"""
import math
import pathlib
import sys

import numpy as np
from Basilisk.architecture import messaging, sysModel
from Basilisk.simulation import (GravityGradientEffector, MtbEffector, magneticFieldCenteredDipole, reactionWheelStateEffector,
                                 spacecraft, svIntegrators)
from Basilisk.utilities import RigidBodyKinematics as rbk
from Basilisk.utilities import SimulationBaseClass, macros, simIncludeGravBody, simIncludeRW

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(__file__).with_name("basilisk_reference.txt")
IGRF = ROOT / "matlab_sils" / "data" / "igrf14coeffs.txt"
DT = 0.1                    # the dynamics task and the control modules [s]
MU = 3.986004418e14         # Earth's mu [m^3/s^2], stated for both sides
RE = 6371200.0              # IGRF's reference radius [m]
I_3U = [[0.035, 0.001, -0.0005], [0.001, 0.045, 0.0008], [-0.0005, 0.0008, 0.020]]


def igrf_dipole_2025():
    """g10, g11, h11 [T] of IGRF-14 at 2025.0 from the IAGA file's own columns."""
    lines = IGRF.read_text(encoding="utf-8").splitlines()
    head = next(ln for ln in lines if ln.startswith("g/h"))
    cols = head.split()
    j = cols.index("2025.0")
    want = {}
    for ln in lines:
        t = ln.split()
        if len(t) > j and t[0] in ("g", "h") and t[1] == "1" and t[2] in ("0", "1"):
            want[t[0] + "1" + t[2]] = float(t[j]) * 1e-9
    return want["g10"], want["g11"], want["h11"]


def circular(alt_m, inc_deg, raan_deg, u_deg):
    """A circular orbit's state [m, m/s] by the textbook rotation R3(-raan) R1(-inc) of (cos u, sin u, 0)."""
    r = RE + alt_m
    v = math.sqrt(MU / r)
    i, o, u = map(math.radians, (inc_deg, raan_deg, u_deg))
    co, so, ci, si = math.cos(o), math.sin(o), math.cos(i), math.sin(i)
    p = np.array([co, so, 0.0])
    q = np.array([-so * ci, co * ci, si])
    return list(r * (math.cos(u) * p + math.sin(u) * q)), list(v * (-math.sin(u) * p + math.cos(u) * q))


def sim_with(sc, extra=()):
    sim = SimulationBaseClass.SimBaseClass()
    proc = sim.CreateNewProcess("p")
    proc.addTask(sim.CreateNewTask("dyn", macros.sec2nano(DT)))
    for m, prio in extra:
        sim.AddModelToTask("dyn", m, prio)
    sc.setIntegrator(svIntegrators.svIntegratorRKF78(sc))
    sim.AddModelToTask("dyn", sc, 10)
    return sim


def hub(sc, inertia, sigma0, w0, r0=None, v0=None):
    sc.hub.mHub = 4.0
    sc.hub.IHubPntBc_B = inertia
    sc.hub.sigma_BNInit = [[x] for x in sigma0]
    sc.hub.omega_BN_BInit = [[x] for x in w0]
    if r0 is not None:
        sc.hub.r_CN_NInit = [[x] for x in r0]
        sc.hub.v_CN_NInit = [[x] for x in v0]


def earth(sc):
    g = simIncludeGravBody.gravBodyFactory()
    e = g.createEarth()
    e.isCentralBody = True
    e.mu = MU
    g.addBodiesTo(sc)
    return g, e


def rows(rec, every, extra=None):
    """D rows every `every` seconds from a state recorder (and a matching extra recorder)."""
    t = rec.times() * 1e-9
    out = []
    for k in range(len(t)):
        tk = t[k]
        if abs(tk / every - round(tk / every)) > 1e-9:
            continue
        c = rbk.MRP2C(rec.sigma_BN[k])
        vals = [tk] + list(np.asarray(c).ravel()) + list(rec.omega_BN_B[k])
        if extra is not None:
            vals += list(extra(k))
        out.append(vals)
    return out


def fmt(x):
    return repr(float(x))


class BDot(sysModel.SysModel):
    """m = k (w x B_B): the test's law, Basilisk's state and field."""

    def __init__(self, k):
        super().__init__()
        self.k = k
        self.scIn = messaging.SCStatesMsgReader()
        self.magIn = messaging.MagneticFieldMsgReader()
        self.cmdOut = messaging.MTBCmdMsg()

    def Reset(self, t):
        self.cmdOut.write(messaging.MTBCmdMsgPayload(), t, self.moduleID)

    def UpdateState(self, t):
        s, b = self.scIn(), self.magIn()
        c = np.asarray(rbk.MRP2C(s.sigma_BN))
        bb = c @ np.asarray(b.magField_N)
        m = self.k * np.cross(np.asarray(s.omega_BN_B), bb)
        p = messaging.MTBCmdMsgPayload()
        p.mtbDipoleCmds = list(m) + [0.0] * (len(p.mtbDipoleCmds) - 3)
        self.cmdOut.write(p, t, self.moduleID)


class WheelPD(sysModel.SysModel):
    """u_wheel = -(-Kp e - Kd w) on each body axis: the test's law, Basilisk's state."""

    def __init__(self, kp, kd):
        super().__init__()
        self.kp, self.kd = kp, kd
        self.scIn = messaging.SCStatesMsgReader()
        self.cmdOut = messaging.ArrayMotorTorqueMsg()

    def Reset(self, t):
        self.cmdOut.write(messaging.ArrayMotorTorqueMsgPayload(), t, self.moduleID)

    def UpdateState(self, t):
        s = self.scIn()
        c = np.asarray(rbk.MRP2C(s.sigma_BN))
        e = 0.5 * np.array([c[1, 2] - c[2, 1], c[2, 0] - c[0, 2], c[0, 1] - c[1, 0]])
        u = self.kp * e + self.kd * np.asarray(s.omega_BN_B)
        p = messaging.ArrayMotorTorqueMsgPayload()
        p.motorTorque = list(u) + [0.0] * (len(p.motorTorque) - 3)
        self.cmdOut.write(p, t, self.moduleID)


def torque_free():
    sigma0, w0 = [0.1, -0.2, 0.3], [0.1, 0.02, -0.05]
    sc = spacecraft.Spacecraft()
    hub(sc, I_3U, sigma0, w0)
    sim = sim_with(sc)
    rec = sc.scStateOutMsg.recorder(macros.sec2nano(DT))
    sim.AddModelToTask("dyn", rec, 1)
    sim.InitializeSimulation()
    sim.ConfigureStopTime(macros.sec2nano(1200.0))
    sim.ExecuteSimulation()
    return {"I": sum(I_3U, []), "w0": w0, "sigma0": sigma0, "C0": list(np.asarray(rbk.MRP2C(sigma0)).ravel())}, rows(rec, 10.0)


def gg_libration():
    r0, v0 = circular(550e3, 97.6, 30.0, 0.0)
    n = math.sqrt(MU / np.linalg.norm(r0) ** 3)
    # body x along the velocity, z to the nadir, y against the orbit normal (LVLH), then tipped by 10 deg about x and 5 about y
    z = -np.asarray(r0) / np.linalg.norm(r0)
    y = -np.cross(r0, v0) / np.linalg.norm(np.cross(r0, v0))
    x = np.cross(y, z)
    c_lvlh = np.vstack([x, y, z])
    tip = np.asarray(rbk.euler1232C([math.radians(10.0), math.radians(5.0), 0.0]))
    c0 = tip @ c_lvlh
    sigma0 = list(rbk.C2MRP(c0))
    w0 = list(c0 @ (-n * y))   # the LVLH frame's rate n about the orbit normal (along -y), in body axes
    inertia = [[0.060, 0.0, 0.0], [0.0, 0.050, 0.0], [0.0, 0.0, 0.020]]
    sc = spacecraft.Spacecraft()
    hub(sc, inertia, sigma0, w0, r0, v0)
    grav, e = earth(sc)
    gg = GravityGradientEffector.GravityGradientEffector()
    gg.ModelTag = "gg"
    gg.addPlanetName(e.planetName)
    sc.addDynamicEffector(gg)
    sim = sim_with(sc, [(gg, 9)])
    rec = sc.scStateOutMsg.recorder(macros.sec2nano(DT))
    sim.AddModelToTask("dyn", rec, 1)
    sim.InitializeSimulation()
    sim.ConfigureStopTime(macros.sec2nano(2.0 * 2.0 * math.pi / n))
    sim.ExecuteSimulation()
    return ({"I": sum(inertia, []), "mu": [MU], "r0": r0, "v0": v0, "w0": w0, "sigma0": sigma0,
             "C0": list(np.asarray(rbk.MRP2C(sigma0)).ravel())}, rows(rec, 60.0))


def bdot_dipole():
    g10, g11, h11 = igrf_dipole_2025()
    r0, v0 = circular(550e3, 97.6, 30.0, 0.0)
    sigma0, w0 = [0.2, 0.1, -0.1], [0.05, -0.04, 0.06]
    k = 2.0e4
    sc = spacecraft.Spacecraft()
    hub(sc, I_3U, sigma0, w0, r0, v0)
    grav, e = earth(sc)
    mag = magneticFieldCenteredDipole.MagneticFieldCenteredDipole()
    mag.ModelTag = "dipole"
    mag.g10, mag.g11, mag.h11, mag.planetRadius = g10, g11, h11, RE
    mag.addSpacecraftToModel(sc.scStateOutMsg)
    law = BDot(k)
    law.ModelTag = "bdot"
    law.scIn.subscribeTo(sc.scStateOutMsg)
    law.magIn.subscribeTo(mag.envOutMsgs[0])
    cfg = messaging.MTBArrayConfigMsgPayload()
    cfg.numMTB = 3
    cfg.GtMatrix_B = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0] + [0.0] * (len(cfg.GtMatrix_B) - 9)
    cfg.maxMtbDipoles = [1.0e3] * 3 + [0.0] * (len(cfg.maxMtbDipoles) - 3)
    cfg_msg = messaging.MTBArrayConfigMsg().write(cfg)
    mtb = MtbEffector.MtbEffector()
    mtb.ModelTag = "mtb"
    mtb.mtbCmdInMsg.subscribeTo(law.cmdOut)
    mtb.mtbParamsInMsg.subscribeTo(cfg_msg)
    mtb.magInMsg.subscribeTo(mag.envOutMsgs[0])
    sc.addDynamicEffector(mtb)
    sim = sim_with(sc, [(mag, 30), (law, 20), (mtb, 15)])
    rec = sc.scStateOutMsg.recorder(macros.sec2nano(DT))
    brec = mag.envOutMsgs[0].recorder(macros.sec2nano(DT))
    sim.AddModelToTask("dyn", rec, 1)
    sim.AddModelToTask("dyn", brec, 1)
    sim.InitializeSimulation()
    sim.ConfigureStopTime(macros.sec2nano(6000.0))
    sim.ExecuteSimulation()
    # the field the dipole module gives at the position of the state recorded at the same time: the module ran at t on the state
    # of t - DT, so the row at t takes the field recorded at t + DT
    bt = brec.magField_N

    def field_at(k):
        return bt[k + 1] if k + 1 < len(bt) else [float("nan")] * 3
    return ({"I": sum(I_3U, []), "mu": [MU], "r0": r0, "v0": v0, "w0": w0, "sigma0": sigma0, "k": [k],
             "g10_g11_h11": [g10, g11, h11], "re": [RE], "igrf_epoch": [2025.0],
             "C0": list(np.asarray(rbk.MRP2C(sigma0)).ravel())}, rows(rec, 30.0, field_at)[:-1])


def wheel_pd():
    js, jt = 2.0e-5, 1.2e-5
    axes = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]
    i_hub = I_3U
    sigma0, w0 = list(rbk.PRV2MRP(np.radians(20.0) * np.array([0.6, -0.48, 0.64]))), [0.01, -0.005, 0.008]
    wn, zeta, jmax = 0.1, 0.7, 0.045
    kp, kd = jmax * wn ** 2, 2.0 * zeta * wn * jmax
    sc = spacecraft.Spacecraft()
    hub(sc, i_hub, sigma0, w0)
    fac = simIncludeRW.rwFactory()
    for a in axes:
        rw = fac.create("custom", a, Js=js, Omega=0.0, u_max=1.0, maxMomentum=1.0, useMaxTorque=False,
                        RWModel=messaging.BalancedWheels)
        rw.Jt = jt
        rw.Jg = jt
        rw.mass = 0.1
        rw.rWB_B = [[0.0], [0.0], [0.0]]
    rws = reactionWheelStateEffector.ReactionWheelStateEffector()
    rws.ModelTag = "rw"
    fac.addToSpacecraft("rw", rws, sc)
    law = WheelPD(kp, kd)
    law.ModelTag = "pd"
    law.scIn.subscribeTo(sc.scStateOutMsg)
    rws.rwMotorCmdInMsg.subscribeTo(law.cmdOut)
    sim = sim_with(sc, [(law, 20), (rws, 11)])
    rec = sc.scStateOutMsg.recorder(macros.sec2nano(DT))
    wrec = rws.rwSpeedOutMsg.recorder(macros.sec2nano(DT))
    hlog = sc.logger(["totRotAngMomPntC_N"], macros.sec2nano(DT))
    for r in (rec, wrec, hlog):
        sim.AddModelToTask("dyn", r, 1)
    sim.InitializeSimulation()
    sim.ConfigureStopTime(macros.sec2nano(300.0))
    sim.ExecuteSimulation()
    h0 = list(np.asarray(hlog.totRotAngMomPntC_N[0]).ravel())
    ws = wrec.wheelSpeeds
    return ({"I_hub": sum(i_hub, []), "Js": [js], "Jt": [jt], "gs": sum(axes, []), "Kp": [kp], "Kd": [kd], "w0": w0,
             "sigma0": sigma0, "H0_N": h0, "C0": list(np.asarray(rbk.MRP2C(sigma0)).ravel())},
            rows(rec, 5.0, lambda k: list(ws[k][:3])))


SCENARIOS = {"torque_free": torque_free, "gg_libration": gg_libration, "bdot_dipole": bdot_dipole, "wheel_pd": wheel_pd}


def text():
    import importlib.metadata as md
    out = ["# Basilisk referent (S13.12, TS12-BSK): written by tests/data/basilisk_reference_make.py with bsk "
           f"{md.version('bsk')}; see that file for what each scenario is.",
           "# S <scenario> <name> <values>  |  D <scenario> t C_BN(9) w_BN_B(3) [extra]"]
    for name, fn in SCENARIOS.items():
        params, data = fn()
        for k, v in params.items():
            out.append(f"S {name} {k} " + " ".join(fmt(x) for x in v))
        for r in data:
            out.append(f"D {name} " + " ".join(fmt(x) for x in r))
    return "\n".join(out) + "\n"


def main():
    t = text()
    if "--check" in sys.argv:
        return 0 if OUT.read_text(encoding="utf-8") == t else 1
    OUT.write_text(t, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} ({t.count(chr(10))} lines)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
