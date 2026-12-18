"""S13.12, the referents (docs/S13_INVENTORY.md TS12-BSK, TS12-OREKIT, VAL; DR-vv-009, DR-vv-010; docs/references.toml rows
att_basilisk, orbit_orekit, orbit_oem_orekit).

The engine is compared with Basilisk and Orekit in its own Rust tests (engine/crates/adcs-sim-core/tests/basilisk_reference.rs,
engine/crates/adcs-pop/tests/orekit_reference.rs), on fixtures the referents wrote (tests/data/basilisk_reference_make.py,
tests/data/orekit_reference_make.py). This file holds:

 * that each committed fixture is what its referent gives today: the make script is run again with `--check` and must write the
   same bytes (skipped, with the reason, when the package does not import);
 * VAL item 4, the CCSDS OEM exchange: an arc written by `adcs oem` (S13.11) is read by Orekit's own OemParser (orekit-jpype
   13.1.9.0), and its header, metadata, epochs and states are the input's. Orekit resolves CENTER_NAME = EARTH and REF_FRAME = ICRF
   to celestial bodies it builds from JPL ephemerides, which no registry ships (gitlab.orekit.org is not reachable); the parse is
   therefore given stand-in bodies (the Earth, the solar-system barycentre) that carry a name, the EGM2008 file's GM and frames
   whose every transform raises: the parser needs the objects, never their positions, and if it ever used one the test would
   fail rather than run on an invented value. The states are not transformed: they are read as written.

The numbers each referent gives against the engine are in results/REFERENTS.md (tools/referents.py).

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import importlib.util
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import _path  # puts tools/ on the import path
from design_call import ENGINE
from test_oem import arc

_ = _path
ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "tests" / "data"


def importable(name):
    return importlib.util.find_spec(name) is not None


class TheFixturesAreTheReferentsOwn(unittest.TestCase):
    def check(self, script):
        p = subprocess.run([sys.executable, str(DATA / script), "--check"], capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(p.returncode, 0, f"{script} --check: the committed fixture is not what the referent writes today\n{p.stderr[-2000:]}")

    @unittest.skipUnless(importable("Basilisk"), "bsk (Basilisk 2.12.2, PyPI) is not installed: pip install bsk==2.12.2")
    def test_basilisk(self):
        self.check("basilisk_reference_make.py")

    @unittest.skipUnless(importable("orekit_jpype") and importable("astropy_iers_data"),
                         "orekit-jpype 13.1.9.0 or astropy-iers-data is not installed (and Java 21 is needed)")
    def test_orekit(self):
        self.check("orekit_reference_make.py")


@unittest.skipUnless(importable("orekit_jpype") and importable("astropy_iers_data"),
                     "orekit-jpype 13.1.9.0 or astropy-iers-data is not installed (and Java 21 is needed)")
class OemThroughOrekit(unittest.TestCase):
    """VAL item 4: POP's OEM read by Orekit's OemParser."""

    @classmethod
    def setUpClass(cls):
        if not ENGINE.is_file():
            raise unittest.SkipTest("engine/target/release/adcs is not built")
        cls.tmp = tempfile.TemporaryDirectory()
        d = Path(cls.tmp.name)
        cls.rows = arc()
        csv = d / "s.csv"
        csv.write_text("epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms\n" + "".join(
            f"{e},{r[0]:.9f},{r[1]:.9f},{r[2]:.9f},{v[0]:.12f},{v[1]:.12f},{v[2]:.12f}\n" for e, r, v in cls.rows))
        cls.oem = d / "arc.oem"
        p = subprocess.run([str(ENGINE), "oem", str(csv), "--out", str(cls.oem), "--creation-date", "2026-12-05T00:00:00",
                            "--object-id", "2026-001A", "--time-system", "UTC"], capture_output=True, text=True)
        assert p.returncode == 0, p.stderr
        sys.path.insert(0, str(DATA))
        import orekit_reference_make as orm
        cls.data = orm.data_dir()
        cls.utc = orm.setup(cls.data)
        cls.mu = float(next(ln.split()[2] for ln in (DATA / "orekit_reference.txt").read_text().splitlines() if ln.startswith("P mu ")))
        stand_in_bodies(cls.mu)
        from java.io import File
        from org.orekit.data import DataSource
        from org.orekit.files.ccsds.ndm import ParserBuilder
        cls.msg = ParserBuilder().buildOemParser().parseMessage(DataSource(File(str(cls.oem))))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()
        import shutil
        shutil.rmtree(cls.data, ignore_errors=True)

    def date(self, text):
        from org.orekit.time import AbsoluteDate
        return AbsoluteDate(text, self.utc)

    def test_the_header_and_metadata(self):
        h = self.msg.getHeader()
        self.assertEqual(float(h.getFormatVersion()), 3.0)
        self.assertEqual(str(h.getOriginator()), "TRI-NETRA")
        self.assertEqual(h.getCreationDate().durationFrom(self.date("2026-12-05T00:00:00")), 0.0)
        segs = self.msg.getSegments()
        self.assertEqual(segs.size(), 1)
        md = segs.get(0).getMetadata()
        self.assertEqual(str(md.getReferenceFrame().getName()), "ICRF")
        self.assertEqual(str(md.getReferenceFrame().asCelestialBodyFrame()), "ICRF")
        self.assertEqual(str(md.getTimeSystem()), "UTC")
        self.assertEqual(str(md.getCenter().getName()), "EARTH")
        self.assertEqual(str(md.getObjectID()), "2026-001A")
        self.assertEqual(md.getStartTime().durationFrom(self.date(self.rows[0][0])), 0.0)
        self.assertEqual(md.getStopTime().durationFrom(self.date(self.rows[-1][0])), 0.0)

    def test_the_states_are_the_inputs(self):
        lines = self.msg.getSegments().get(0).getData().getEphemeridesDataLines()
        self.assertEqual(lines.size(), len(self.rows))
        worst = 0.0
        for k, (e, r, v) in enumerate(self.rows):
            s = lines.get(k)
            self.assertEqual(s.getDate().durationFrom(self.date(e)), 0.0, e)
            p, w = s.getPosition(), s.getVelocity()
            got = [p.getX(), p.getY(), p.getZ(), w.getX(), w.getY(), w.getZ()]
            want = [x * 1000.0 for x in r + v]        # Orekit reads km and km/s into SI
            worst = max(worst, max(abs(a - b) / max(abs(b), 1.0) for a, b in zip(got, want)))
        print(f"\nOEM through Orekit's OemParser: {lines.size()} states, worst relative difference {worst:.3e}")
        self.assertEqual(worst, 0.0, "Orekit reads other numbers than the ones written")


def stand_in_bodies(mu):
    """The Earth and the solar-system barycentre Orekit's CCSDS parser asks for, without an ephemeris: names, the GM and frames
    whose transforms raise (see the module's docstring)."""
    from jpype import JImplements, JOverride
    from org.orekit.bodies import CelestialBody, CelestialBodyFactory, CelestialBodyLoader
    from org.orekit.frames import Frame, FramesFactory, TransformProvider
    gcrf = FramesFactory.getGCRF()

    @JImplements(TransformProvider)
    class NoTransform:
        @JOverride
        def getTransform(self, date):
            raise RuntimeError("a stand-in body's frame has no transform: the parse used a position")

    def body(name, gm):
        inertial = Frame(gcrf, NoTransform(), f"{name} stand-in (no ephemeris)", True)

        @JImplements(CelestialBody)
        class StandIn:
            @JOverride
            def getName(self):
                return name

            @JOverride
            def getGM(self):
                return gm

            @JOverride
            def getInertiallyOrientedFrame(self):
                return inertial

            @JOverride
            def getBodyOrientedFrame(self):
                return inertial

            @JOverride
            def getPosition(self, date, frame):
                raise RuntimeError(f"the stand-in {name} has no ephemeris")

            @JOverride
            def getPVCoordinates(self, date, frame):
                raise RuntimeError(f"the stand-in {name} has no ephemeris")

        @JImplements(CelestialBodyLoader)
        class Loader:
            @JOverride
            def loadCelestialBody(self, n):
                return StandIn()
        return Loader()

    for key, gm in ((CelestialBodyFactory.EARTH, mu), (CelestialBodyFactory.SOLAR_SYSTEM_BARYCENTER, float("nan"))):
        CelestialBodyFactory.clearCelestialBodyLoaders(key)
        CelestialBodyFactory.addCelestialBodyLoader(key, body(str(key), gm))


if __name__ == "__main__":
    unittest.main()
