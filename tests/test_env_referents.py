"""Environment models against outside referents (S12.14, V1; docs/references.toml rows env_sun_onboard, env_sun_moon_fast,
env_time_scales, env_earth_frames, env_frames_flown, env_jb2008). Each design relation is run in the pseudocode interpreter (the one
the generated Rust, C and MATLAB are held to, bit for bit) and compared with an independent implementation installed from a registry:

 * pyerfa 2.0.1.5 (ERFA, the BSD release of the IAU SOFA library): epv00 (Earth's position and velocity, so the Sun's direction),
   moon98 (the Moon, Chapront's theory), cal2jd, dat, utctai, taitt, dtdb, gmst82, pom00, rz;
 * pyatmos 1.2.7 (PyPI, MIT): its port of Bowman's JB2008 core, called as a function (its package imports downloaders and a
   scipy-based NRLMSISE-00 we do not use, so the package module is stubbed and the one file JB2008_subfunc.py loaded).

No expected value is taken from the code under test, from memory or from a book. A bound below is the measured worst case over this
test's epochs with its margin, not a published accuracy of the model (the models are low-precision series): what the model costs
against the full theory is the point of the test, and the bound makes it a regression.

Measured (worst over the epochs): onboard Sun direction 0.0112 deg from ERFA's; fast Sun 0.099 deg and 7.3e-5 of its distance; fast
Moon 0.049 deg and 224 km of its distance; the onboard Earth velocity (from the Sun model's derivative) within 0.51 km/s of epv00's;
TT - TAI and TAI - UTC exact; TDB - TT (two terms) within 3.1e-5 s of dtdb; gmst82 within 1.3e-11 rad.

JB2008 (env_jb2008): with the same day of the year the core agrees with pyatmos to 5e-8 relative in density and exactly in the
temperatures (12 random points, 200 to 1500 km). The design takes the day of the year as the Octave POP's tmoutd does, handing
invjday a Julian date where it takes a modified one, so its day of the year is not the calendar's, and the density differs from
pyatmos's by up to 11 per cent at 500 km on the calendar's day (the test below, a known failure kept as such: the node's group
decides, docs/S12_PROGRESS.md S12.14).

Skipped, with its reason, only when the package is not importable. Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import datetime
import json
import math
import pathlib
import sys
import tempfile
import types
import unittest
import warnings

import _path  # puts tools/ on the import path
import from_design
import pcode

_ = _path
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    import erfa
    import numpy as np
    SKIP = None
except ImportError as e:        # pragma: no cover
    erfa = np = None
    SKIP = f"pyerfa is not importable ({e}); pip install pyerfa (tools/requirements-ci.txt)"

AU = 149597870700.0
FSW = [ROOT / "fsw" / "pseudocode" / n for n in ("02_time_frames_models.pc", "01_math.pc", "02_igrf14.pc")]
_DIR = []


def design_files(*names):
    """The design's own .pc files (the regression copy), written once to a temporary folder."""
    if not _DIR:
        _DIR.append(tempfile.TemporaryDirectory())
    d = pathlib.Path(_DIR[0].name)
    out = []
    for n in names:
        p = d / n.replace("/", "_")
        if not p.exists():
            p.write_text(from_design.text(n), encoding="utf-8")
        out.append(p)
    return out


TS = ("env/timescales.pc", "env/leapsec.pc", "env/eopsnapshot.pc")
CAL = ("env/caltime.pc",)
EF = ("env/earthframes.pc", "spec/physics/constants.pc")
SUNMOON = ("env/sunfast.pc", "env/moonfast.pc", "spec/physics/constants.pc")
JB = ("env/jb2008.pc", "env/timescales.pc", "env/jbset.pc", "env/leapsec.pc", "env/eopsnapshot.pc")


def run(files, fn, *args):
    return pcode.cli("run", *files, "--fn", fn, "--args", json.dumps(list(args)))


def angle_deg(a, b):
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    return math.degrees(math.atan2(np.linalg.norm(np.cross(a, b)), a @ b))


# TT Julian dates of 2025-2030, none on a leap-second day
EPOCHS = [2460676.5, 2460900.81, 2461041.75, 2461300.2, 2461584.5, 2461800.65, 2461950.3, 2462100.05, 2462250.9, 2462400.4, 2462502.4, 2462600.6]
TT_UTC = 69.184 / 86400.0


@unittest.skipIf(SKIP, SKIP)
class SunAndMoon(unittest.TestCase):
    def test_the_onboard_sun_is_erfas_within_its_low_precision(self):
        """env_sun_onboard: sun_model (Vallado algorithm 29, precessed to J2000), a UTC Julian date in, against ERFA's Earth heliocentric
        position (epv00, ICRS): the Sun's direction is its negative. The Earth's velocity the flight takes from the model's derivative
        (earth_velocity, E2) against epv00's barycentric velocity."""
        worst = worst_v = 0.0
        for jd in EPOCHS:
            ph = erfa.epv00(jd + TT_UTC, 0.0)[0][0]
            got = run(FSW, "sun_model", jd)[0]
            worst = max(worst, angle_deg(got, -np.array(ph)))
        for jd in EPOCHS[::3]:
            pvb = erfa.epv00(jd + TT_UTC, 0.0)[1]
            v = run(FSW, "earth_velocity", jd)[0]
            worst_v = max(worst_v, float(np.linalg.norm(np.array(v) - np.array(pvb[1]) * AU / 86400.0)))
        self.assertLess(worst, 0.02, f"{worst} deg")
        self.assertLess(worst_v, 1000.0, f"{worst_v} m/s")

    def test_the_fast_sun_and_moon_are_erfas_within_their_low_precision(self):
        """env_sun_moon_fast: sun_position_fast and moon_position_fast (Montenbruck and Gill 3.3.2), a TT Julian date in, against ERFA's
        epv00 (the Sun, the Earth's heliocentric position negated) and moon98 (the Moon, geocentric, GCRS)."""
        sun_a = sun_r = moon_a = moon_r = 0.0
        for jd in EPOCHS:
            ph = erfa.epv00(jd, 0.0)[0][0]
            sun = -np.array(ph) * AU
            got = np.array(run(SUNMOON_FILES(), "sun_position_fast", jd)[0])
            sun_a = max(sun_a, angle_deg(got, sun))
            sun_r = max(sun_r, abs(float(np.linalg.norm(got) / np.linalg.norm(sun)) - 1))
            moon = np.array(erfa.moon98(jd, 0.0)[0]) * AU
            gm = np.array(run(SUNMOON_FILES(), "moon_position_fast", jd)[0])
            moon_a = max(moon_a, angle_deg(gm, moon))
            moon_r = max(moon_r, abs(float(np.linalg.norm(gm) - np.linalg.norm(moon))))
        self.assertLess(sun_a, 0.15, f"Sun {sun_a} deg")
        self.assertLess(sun_r, 1e-4, f"Sun distance {sun_r}")
        self.assertLess(moon_a, 0.07, f"Moon {moon_a} deg")
        self.assertLess(moon_r, 3.5e5, f"Moon distance {moon_r} m")


def SUNMOON_FILES():
    return design_files(*SUNMOON)


@unittest.skipIf(SKIP, SKIP)
class TimeAndFrames(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        warnings.simplefilter("ignore")      # erfa.dat warns of years past its release; the leap table is held to the rows it has
        cls.ts = design_files(*TS)

    def test_tai_minus_utc_is_erfas_dat_at_every_step_of_the_table(self):
        """env_time_scales: tai_minus_utc at the instant of each leap second (0 h UTC of the first of the month) and 12 h of the
        day before, 1972 to 2026, against erfa.dat (the IERS table inside ERFA)."""
        steps, prev = [], None
        for y in range(1972, 2027):
            for m in range(1, 13):
                dat = erfa.dat(y, m, 1, 0.0)
                if dat != prev:
                    steps.append((y, m, dat, prev))
                    prev = dat
        self.assertEqual(len(steps), 28)        # 10 s in 1972 and 27 leap seconds after it (to 2017's 37 s)
        for k, (y, m, dat, before) in enumerate(steps):
            j = erfa.cal2jd(y, m, 1)
            n, st = run(self.ts, "tai_minus_utc", sum(j))
            self.assertEqual((n, st), (dat, 0), f"{y}-{m:02d}-01")
            if k and k % 4 == 0:
                d0, d1 = erfa.cal2jd(y - (m == 1), m - 1 if m > 1 else 12, 15)
                n0, _ = run(self.ts, "tai_minus_utc", d0 + d1 + 0.0)
                self.assertEqual(n0, before, f"the day before {y}-{m:02d}-01")

    def test_the_scales_and_the_calendar_are_erfas(self):
        """env_time_scales: cal2jd, utc2tai, tai2tt, tt2tdb (two terms, against ERFA's dtdb series) and gmst82 at six dates (none on a
        leap-second day); env_frames_flown: the engine's calendar (jd_utc) and its IAU 1982 GMST (gmst_iau82) at the same."""
        cal = design_files(*CAL)
        worst = {"jd": 0.0, "tai": 0.0, "tt": 0.0, "tdb": 0.0, "gmst": 0.0, "gmst_cal": 0.0, "jd_utc": 0.0}
        for (y, mo, d, h, mi, s) in [(1990, 3, 1, 5, 30, 12), (2000, 1, 1, 12, 0, 0), (2017, 1, 1, 0, 0, 1), (2026, 7, 15, 18, 20, 5),
                                      (2027, 6, 1, 3, 4, 5), (2025, 12, 20, 21, 59, 59)]:
            fd = (h + mi / 60 + s / 3600) / 24
            e1, e2 = erfa.cal2jd(y, mo, d)
            jd = e1 + e2 + fd - 0.5 + 0.5      # ERFA's date is 0 h: its fraction is the time of day
            j = run(self.ts, "cal2jd", y, mo, d, h, mi, s)[0]
            worst["jd"] = max(worst["jd"], abs(j - jd) * 86400)
            tai, _ = run(self.ts, "utc2tai", jd)
            t1, t2 = erfa.utctai(e1 + e2, fd)
            worst["tai"] = max(worst["tai"], abs(tai - (t1 + t2)) * 86400)
            tt = run(self.ts, "tai2tt", tai)[0]
            u1, u2 = erfa.taitt(t1, t2)
            worst["tt"] = max(worst["tt"], abs(tt - (u1 + u2)) * 86400)
            tdb = run(self.ts, "tt2tdb", tt)[0]
            dt = erfa.dtdb(u1, u2, fd, 0.0, 0.0, 0.0)
            worst["tdb"] = max(worst["tdb"], abs((tdb - tt) * 86400 - dt))
            g = run(self.ts, "gmst82", jd)[0]
            ge = erfa.gmst82(jd, 0.0)
            worst["gmst"] = max(worst["gmst"], abs(g - ge))
            worst["gmst_cal"] = max(worst["gmst_cal"], abs(run(cal, "gmst_iau82", jd)[0] - ge))
            worst["jd_utc"] = max(worst["jd_utc"], abs(run(cal, "jd_utc", [y, mo, d, h, mi, s])[0] - jd) * 86400)
        self.assertLess(worst["jd"], 1e-4, worst)      # s: the Julian date's own rounding (4e-5 s)
        self.assertLess(worst["jd_utc"], 1e-4, worst)
        self.assertLess(worst["tai"], 1e-4, worst)
        self.assertLess(worst["tt"], 1e-4, worst)
        self.assertLess(worst["tdb"], 5e-5, worst)     # s: two terms of Fairhead and Bretagnon's series against ERFA's 787
        self.assertLess(worst["gmst"], 1e-10, worst)   # rad
        self.assertLess(worst["gmst_cal"], 1e-10, worst)

    def test_the_gmst_build_is_erfas_polar_motion_after_the_sidereal_rotation(self):
        """env_earth_frames: eci2ecef_gmst(gmst, xp, yp) = W R3(gmst), W the first-order polar-motion matrix, against erfa.pom00 (the
        exact one, s' = 0) times erfa.rz: the first-order W differs by xp yp, 1e-12 for the polar motion of 1e-6 rad."""
        ef = design_files(*EF)
        worst = 0.0
        for gmst, xp, yp in [(2.1, 1e-6, 2e-7), (0.3, -3e-7, 1e-6), (5.9, 4e-7, -9e-7), (1.0, 0.0, 0.0)]:
            c = np.array(run(ef, "eci2ecef_gmst", gmst, xp, yp)[0])
            ref = erfa.pom00(xp, yp, 0.0) @ erfa.rz(gmst, np.eye(3))
            worst = max(worst, float(np.abs(c - ref).max()))
        self.assertLess(worst, 2e-12, worst)


def pyatmos_jb2008():
    """pyatmos's JB2008 core without the package's __init__ (downloaders, scipy NRLMSISE-00): a stub package whose path is the real one."""
    import importlib.util
    spec = importlib.util.find_spec("pyatmos")
    if spec is None or not spec.submodule_search_locations:
        raise ImportError("pyatmos is not installed")
    real = list(spec.submodule_search_locations)
    saved = sys.modules.get("pyatmos")
    stub = types.ModuleType("pyatmos")
    stub.__path__ = real
    sys.modules["pyatmos"] = stub
    try:
        from pyatmos.jb2008.JB2008_subfunc import JB2008
    finally:
        if saved is not None:
            sys.modules["pyatmos"] = saved
        else:
            del sys.modules["pyatmos"]
    return JB2008


def jb_cases(n, seed):
    rng = np.random.default_rng(seed)
    for _ in range(n):
        mjd = 51700 + rng.random() * 8000
        sun = [rng.random() * 6.28, rng.uniform(-0.4, 0.4)]
        sat = [rng.random() * 6.28, rng.uniform(-1.4, 1.4), rng.uniform(200, 1500)]
        ind = [float(x) for x in rng.uniform(70, 250, 8)] + [float(rng.uniform(0, 200))]
        yield float(mjd), sun, sat, ind


class Jb2008(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            import numba
            _ = numba
            cls.jb = staticmethod(pyatmos_jb2008())
        except ImportError as e:
            raise unittest.SkipTest(f"pyatmos 1.2.7 (and numba) is not importable ({e}); pip install --no-deps pyatmos numba")
        cls.files = design_files(*JB)

    def test_the_core_is_pyatmos_given_the_same_day_of_the_year(self):
        """env_jb2008: jb2008_core against pyatmos's JB2008 at 12 random states, the day of the year the one the design computes
        (tmoutd), the indices drawn at random: the temperatures equal, the density to 1e-6 (5e-8 measured: the core's constants such
        as pi/2 to seven digits)."""
        worst = 0.0
        for mjd, sun, sat, ind in jb_cases(12, 2):
            day = run(self.files, "tmoutd", mjd)[0]
            t, rho = self.jb(mjd, day, tuple(sun), sat, *ind)
            got = run(self.files, "jb2008_core", mjd, sun, sat, *ind)[0]
            worst = max(worst, abs(got["rho"] / rho - 1))
            self.assertAlmostEqual(got["temp"][1], t[1], delta=1e-9 * t[1])
        self.assertLess(worst, 1e-6, worst)

    @unittest.expectedFailure
    def test_the_core_is_pyatmos_on_the_calendars_day_of_the_year(self):
        """KNOWN FAILURE, sent back to env (docs/S12_PROGRESS.md S12.14, env_jb2008): the design's day of the year for the semiannual
        term is tmoutd(mjd) = finddays(invjday(mjd + 2400000.5)), the Octave POP's, which hands invjday a Julian date where it takes a
        modified one, so it is not the day of the calendar. On the calendar's fractional day of the year (what Bowman's Fortran takes)
        the density differs by 5 to 11 per cent at 500 km (index values at their mid range) and more at high altitude with
        the indices apart. When env fixes it this test passes, and unittest reports an unexpected success: take the decorator off."""
        for mjd, sun, sat, ind in jb_cases(6, 2):
            d = datetime.datetime(1858, 11, 17) + datetime.timedelta(days=mjd)
            yrday = (d - datetime.datetime(d.year, 1, 1)).total_seconds() / 86400 + 1
            _t, rho = self.jb(mjd, yrday, tuple(sun), sat, *ind)
            got = run(self.files, "jb2008_core", mjd, sun, sat, *ind)[0]
            self.assertAlmostEqual(got["rho"] / rho, 1.0, delta=1e-6)


if __name__ == "__main__":
    unittest.main()
