#!/usr/bin/env python3
"""Writes tests/data/orekit_reference.txt: the outside orbit referent of S13.12 (TS12-OREKIT and VAL item 3, DR-vv-009 and
DR-vv-010; docs/references.toml row orbit_orekit), held by engine/crates/adcs-pop/tests/orekit_reference.rs.

The values are Orekit's (orekit-jpype 13.1.9.0 from PyPI, Apache 2.0, carrying orekit-13.1.9.jar and Hipparchus 4.0.3, run on the
machine's Java 21 through JPype 1.8.1). Nothing here is this project's code. Orekit's own data zip (orekit-data) is not on a
registry and gitlab.orekit.org is not reachable, so Orekit is given (DR-vv-009's composition):
 * the IERS files finals2000A.all and Leap_Second.dat as the PyPI package astropy-iers-data ships them (its version is written in
   the fixture's head). Orekit reads finals2000A.all itself; it has no reader for the IERS Leap_Second.dat, so this script hands its
   rows (MJD, TAI - UTC) to Orekit's UTCTAIOffsetsLoader interface as OffsetModel(date, offset): a transcription of the file's two
   columns, no arithmetic;
 * the repository's EGM2008 file truncated to 20x20 (engine/crates/adcs-pop/data/gravity_tides/EGM2008_n20.gfc, ICGEM's lines
   verbatim), which Orekit's ICGEM reader reads itself.

Rows (all SI, frames named):
 * `F Y M D h m s  M_simple(9)  M_tidal(9)  dUT1 xp yp dX dY  dUT1_t xp_t yp_t`: the matrix taking GCRF coordinates to ITRF (built
   column by column from Orekit's Transform.transformVector of the unit vectors), IERS 2010 conventions, without (`simpleEOP`) and
   with the tidal EOP corrections; then the EOP Orekit interpolated there (s, rad, rad, rad, rad) without tides, and UT1 - UTC and
   the pole with them (Orekit's IERS 2010 tidal corrections);
 * `G x y z ax ay az`: the 20x20 field's acceleration at an ITRF point, Orekit's HolmesFeatherstoneAttractionModel plus its
   NewtonianAttraction (the central term, which the former leaves out), in GCRF at the date of `P g_epoch` and turned to ITRF by
   Orekit's own transform; the points are Earth-fixed so the date only carries the frame;
 * `R x y z vx vy vz ax ay az`: Orekit's Relativity (Schwarzschild, gamma = beta = 1) in GCRF, mu of `P mu`;
 * `D Y M D h m s x y z vx vy vz rho Cd A m ax ay az`: Orekit's DragForce with IsotropicDrag (Cd, A) on its
   SimpleExponentialAtmosphere (stated in `P drag_atmosphere`), GCRF; rho is that atmosphere's density at the point, the shared
   density the engine is handed; the atmosphere turns with Orekit's ITRF (IERS 2010, simple EOP);
 * `W Y M D h m s |Omega|`: the magnitude of the rotation rate of Orekit's GCRF to ITRF transform at each drag epoch [rad/s];
 * `O t x y z vx vy vz`: a 7-day orbit, hourly, GCRF, from `P orbit_state0` at `P orbit_epoch_utc`: Orekit's NumericalPropagator,
   cartesian, Dormand-Prince 8(5,3) (absolute tolerances 1e-4 m and 1e-7 m/s, relative 1e-13), the 20x20 field (HolmesFeatherstone on the simple-EOP ITRF) and
   the central attraction, no other force.
What Orekit could not be given is recorded as `X` lines with its own message (the Sun and Moon: no JPL ephemeris in Orekit's
binary DE form is on a registry; the repository's DE440 is an SPK kernel, offered to Orekit under its
own name and under a name of Orekit's JPL pattern).
Run once with orekit-jpype installed, the file committed:  python3 tests/data/orekit_reference_make.py
(tests/test_referents.py runs it again when orekit_jpype imports and holds the committed file to it.)
"""
import importlib.metadata as md
import math
import pathlib
import shutil
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(__file__).with_name("orekit_reference.txt")
GFC = ROOT / "engine" / "crates" / "adcs-pop" / "data" / "gravity_tides" / "EGM2008_n20.gfc"
DE440 = ROOT / "matlab_sils" / "pop" / "03_frames_time" / "ephemeris" / "data" / "de440s.bsp"
FRAME_EPOCHS = [(2025, m, 15, h, mi, s) for m in range(1, 10) for (h, mi, s) in ((0, 0, 0.0), (13, 27, 41.5))]
G_EPOCH = (2025, 3, 1, 0, 0, 0.0)
ORBIT_EPOCH = (2025, 3, 1, 0, 0, 0.0)
DAYS = 7
DRAG_EPOCHS = [(2025, 3, 1, 0, 0, 0.0), (2025, 6, 2, 7, 13, 20.0), (2025, 8, 20, 18, 45, 5.25)]


def fmt(x):
    return repr(float(x))


def data_dir():
    import astropy_iers_data
    src = pathlib.Path(astropy_iers_data.__file__).parent / "data"
    d = pathlib.Path(tempfile.mkdtemp(prefix="orekit-data-"))
    for name in ("finals2000A.all", "Leap_Second.dat"):
        (d / name).write_bytes((src / name).read_bytes())
    (d / GFC.name).write_bytes(GFC.read_bytes())
    return d


def setup(d):
    import orekit_jpype
    orekit_jpype.initVM()
    from java.io import File
    from java.util import ArrayList
    from jpype import JImplements, JOverride
    from org.orekit.data import DataContext, DirectoryCrawler
    from org.orekit.time import DateComponents, OffsetModel, TimeScalesFactory, UTCTAIOffsetsLoader
    DataContext.getDefault().getDataProvidersManager().addProvider(DirectoryCrawler(File(str(d))))
    leap = d / "Leap_Second.dat"

    @JImplements(UTCTAIOffsetsLoader)
    class IersLeapSeconds:
        @JOverride
        def loadOffsets(self):
            out = ArrayList()
            for ln in leap.read_text(encoding="utf-8").splitlines():
                if ln.startswith("#") or not ln.strip():
                    continue
                t = ln.split()
                out.add(OffsetModel(DateComponents(DateComponents.MODIFIED_JULIAN_EPOCH, int(float(t[0]))), int(t[4])))
            return out
    TimeScalesFactory.addUTCTAIOffsetsLoader(IersLeapSeconds())
    return TimeScalesFactory.getUTC()


def circular(mu, re, alt_m, inc_deg, raan_deg, u_deg):
    r = re + alt_m
    v = math.sqrt(mu / r)
    i, o, u = map(math.radians, (inc_deg, raan_deg, u_deg))
    p = (math.cos(o), math.sin(o), 0.0)
    q = (-math.sin(o) * math.cos(i), math.cos(o) * math.cos(i), math.sin(i))
    return ([r * (math.cos(u) * p[k] + math.sin(u) * q[k]) for k in range(3)],
            [v * (-math.sin(u) * p[k] + math.cos(u) * q[k]) for k in range(3)])


def text():
    d = data_dir()
    utc = setup(d)
    from org.hipparchus.geometry.euclidean.threed import Vector3D
    from org.hipparchus.ode.nonstiff import DormandPrince853Integrator
    from org.orekit.bodies import CelestialBodyFactory, OneAxisEllipsoid
    from org.orekit.forces.drag import DragForce, IsotropicDrag
    from org.orekit.forces.gravity import HolmesFeatherstoneAttractionModel, NewtonianAttraction, Relativity
    from org.orekit.forces.gravity.potential import GravityFieldFactory
    from org.orekit.frames import FramesFactory
    from org.orekit.models.earth.atmosphere import SimpleExponentialAtmosphere
    from org.orekit.orbits import CartesianOrbit, OrbitType
    from org.orekit.propagation import SpacecraftState
    from org.orekit.propagation.numerical import NumericalPropagator
    from org.orekit.time import AbsoluteDate
    from org.orekit.utils import Constants, IERSConventions, PVCoordinates

    gcrf = FramesFactory.getGCRF()
    itrf = FramesFactory.getITRF(IERSConventions.IERS_2010, True)
    itrf_tidal = FramesFactory.getITRF(IERSConventions.IERS_2010, False)
    eop = FramesFactory.getEOPHistory(IERSConventions.IERS_2010, True)
    eop_tidal = FramesFactory.getEOPHistory(IERSConventions.IERS_2010, False)

    def date(e):
        return AbsoluteDate(int(e[0]), int(e[1]), int(e[2]), int(e[3]), int(e[4]), float(e[5]), utc)

    def matrix(frm, to, dt):
        t = frm.getTransformTo(to, dt)
        cols = [t.transformVector(Vector3D(*u)) for u in ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0))]
        return [[c.getX(), c.getY(), c.getZ()][i] for i in range(3) for c in cols]

    out = [f"# Orekit referent (S13.12): written by tests/data/orekit_reference_make.py with orekit-jpype {md.version('orekit-jpype')}, "
           f"JPype1 {md.version('JPype1')}, astropy-iers-data {md.version('astropy-iers-data')}; see that file for each row's meaning."]

    # frames
    for e in FRAME_EPOCHS:
        dt = date(e)
        nro = eop.getNonRotatinOriginNutationCorrection(dt)
        pole = eop.getPoleCorrection(dt)
        pole_t = eop_tidal.getPoleCorrection(dt)
        vals = list(e) + matrix(gcrf, itrf, dt) + matrix(gcrf, itrf_tidal, dt) + [
            eop.getUT1MinusUTC(dt), pole.getXp(), pole.getYp(), nro[0], nro[1],
            eop_tidal.getUT1MinusUTC(dt), pole_t.getXp(), pole_t.getYp()]
        out.append("F " + " ".join(fmt(x) for x in vals))

    # gravity: 20x20 plus the central term, at Earth-fixed points
    prov = GravityFieldFactory.getNormalizedProvider(20, 20)
    mu, re = prov.getMu(), prov.getAe()
    out.append(f"P mu {fmt(mu)}")
    out.append(f"P re {fmt(re)}")
    out.append("P g_epoch " + " ".join(fmt(x) for x in G_EPOCH))
    hf = HolmesFeatherstoneAttractionModel(itrf, prov)
    newton = NewtonianAttraction(mu)
    g_date = date(G_EPOCH)
    to_itrf = gcrf.getTransformTo(itrf, g_date)
    to_gcrf = itrf.getTransformTo(gcrf, g_date)
    pts = [(300e3, 0.0, 0.0), (400e3, 51.6, 20.0), (550e3, 97.6 - 90.0, -75.0), (550e3, -45.0, 135.0), (600e3, 89.9, 10.0),
           (700e3, -89.0, -170.0), (800e3, 30.0, 300.0), (1000e3, -12.5, 45.5), (450e3, 65.0, -100.0)]
    for h, lat, lon in pts:
        rr = re + h
        la, lo = math.radians(lat), math.radians(lon)
        p_itrf = Vector3D(rr * math.cos(la) * math.cos(lo), rr * math.cos(la) * math.sin(lo), rr * math.sin(la))
        p_gcrf = to_gcrf.transformPosition(p_itrf)
        st = SpacecraftState(CartesianOrbit(PVCoordinates(p_gcrf, Vector3D.ZERO), gcrf, g_date, mu), 4.0)
        a = hf.acceleration(st, hf.getParameters(g_date)).add(newton.acceleration(st, newton.getParameters(g_date)))
        a_itrf = to_itrf.transformVector(a)
        out.append("G " + " ".join(fmt(x) for x in (p_itrf.getX(), p_itrf.getY(), p_itrf.getZ(),
                                                    a_itrf.getX(), a_itrf.getY(), a_itrf.getZ())))

    # relativity
    relm = Relativity(mu)
    for alt, inc, raan, u in ((400e3, 51.6, 10.0, 20.0), (550e3, 97.6, 200.0, 133.0), (1200e3, 63.4, 300.0, 271.0)):
        r0, v0 = circular(mu, re, alt, inc, raan, u)
        v0 = [v0[0] * 1.01, v0[1] * 1.01, v0[2] * 0.99]    # not circular, so r.v is not zero
        st = SpacecraftState(CartesianOrbit(PVCoordinates(Vector3D(*r0), Vector3D(*v0)), gcrf, g_date, mu), 4.0)
        a = relm.acceleration(st, relm.getParameters(g_date))
        out.append("R " + " ".join(fmt(x) for x in r0 + v0 + [a.getX(), a.getY(), a.getZ()]))

    # drag on a shared density
    earth = OneAxisEllipsoid(Constants.WGS84_EARTH_EQUATORIAL_RADIUS, Constants.WGS84_EARTH_FLATTENING, itrf)
    rho0, h0, hs = 1.0e-12, 500e3, 60e3
    atm = SimpleExponentialAtmosphere(earth, rho0, h0, hs)
    out.append(f"P drag_atmosphere {fmt(rho0)} {fmt(h0)} {fmt(hs)}")   # rho0 [kg/m^3] at h0 [m], scale height [m], WGS-84
    cd, area, mass = 2.2, 0.03, 4.0
    for k, e in enumerate(DRAG_EPOCHS):
        dt = date(e)
        r0, v0 = circular(mu, re, 450e3 + 50e3 * k, 97.6 - 30.0 * k, 40.0 + 100.0 * k, 10.0 + 120.0 * k)
        st = SpacecraftState(CartesianOrbit(PVCoordinates(Vector3D(*r0), Vector3D(*v0)), gcrf, dt, mu), mass)
        df = DragForce(atm, IsotropicDrag(area, cd))
        a = df.acceleration(st, df.getParameters(dt))
        rho = atm.getDensity(dt, Vector3D(*r0), gcrf)
        out.append("D " + " ".join(fmt(x) for x in list(e) + r0 + v0 + [rho, cd, area, mass, a.getX(), a.getY(), a.getZ()]))
        # the Earth's angular velocity the atmosphere turns with: the rate of Orekit's GCRF to ITRF transform, its magnitude
        out.append("W " + " ".join(fmt(x) for x in list(e) + [gcrf.getTransformTo(itrf, dt).getRotationRate().getNorm()]))

    # the 7-day orbit
    r0, v0 = circular(mu, re, 550e3, 97.6, 30.0, 0.0)
    out.append("P orbit_epoch_utc " + " ".join(fmt(x) for x in ORBIT_EPOCH))
    out.append("P orbit_state0 " + " ".join(fmt(x) for x in r0 + v0))
    ep = date(ORBIT_EPOCH)
    orbit = CartesianOrbit(PVCoordinates(Vector3D(*r0), Vector3D(*v0)), gcrf, ep, mu)
    integ = DormandPrince853Integrator(1.0e-3, 300.0, [1.0e-4] * 3 + [1.0e-7] * 3 + [1.0e-9], [1.0e-13] * 7)   # x, v, mass
    prop = NumericalPropagator(integ)
    prop.setOrbitType(OrbitType.CARTESIAN)
    prop.setInitialState(SpacecraftState(orbit, 4.0))
    prop.addForceModel(HolmesFeatherstoneAttractionModel(itrf, prov))
    for hour in range(0, 24 * DAYS + 1):
        s = prop.propagate(ep.shiftedBy(3600.0 * hour))
        pv = s.getPVCoordinates(gcrf)
        p, v = pv.getPosition(), pv.getVelocity()
        out.append("O " + " ".join(fmt(x) for x in (3600.0 * hour, p.getX(), p.getY(), p.getZ(), v.getX(), v.getY(), v.getZ())))

    # what Orekit refuses: the Sun from the data it was given, and from the repository's DE440 SPK kernel
    # (the kernel is offered under its own name and under a name of Orekit's JPL binary pattern, unxp2000.440)
    for label, name in (("sun_from_the_composed_data", None), ("sun_with_the_repositorys_de440s_bsp", DE440.name),
                        ("sun_with_de440s_bsp_named_unxp2000.440", "unxp2000.440")):
        if name is not None:
            (d / name).write_bytes(DE440.read_bytes())
            from org.orekit.data import DataContext
            DataContext.getDefault().getDataProvidersManager().clearLoadedDataNames()
        try:
            CelestialBodyFactory.getSun().getPosition(g_date, gcrf)
            out.append(f"X {label} read")
        except Exception as ex:   # the referent's own refusal, recorded verbatim
            out.append(f"X {label} refused: " + str(ex).splitlines()[0].replace("\n", " "))
    shutil.rmtree(d, ignore_errors=True)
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
