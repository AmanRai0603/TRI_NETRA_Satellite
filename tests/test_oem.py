"""S13.11, OEM (docs/S13_INVENTORY.md; DR-env-012): `adcs oem` writes states as a CCSDS 502.0-B-3 Orbit Ephemeris Message.
The Rust unit tests (engine/crates/adcs-pop/tests/oem.rs) were written first and failed (no `oem` module); this file holds
the command to an arc of one hour read back by readers that are not the writer:

- a hand-written reader of the standard's KVN keywords (below), which checks the layout: CCSDS_OEM_VERS = 3.0 first,
  CREATION_DATE and ORIGINATOR, a META_START .. META_STOP block with the keywords the standard requires, then one line per
  state of an epoch and six numbers, START_TIME and STOP_TIME the first and last epochs;
- `oem` 1.0.0 (PyPI, bradsease/oem, MIT), a parser of CCSDS ODM OEM v1 to v3, used as the independent referent when it is
  installed (skipped otherwise), on the same file: its epochs, REF_FRAME, time system, positions and velocities equal the
  digits of the input.

The arc is a circular orbit of 6928.137 km at 97.6 deg, 30 s steps for 1 h (121 states), made here from the textbook
rotation R3(-Omega) R1(-i) R3(-u) (Vallado, Fundamentals of Astrodynamics and Applications, section 3.7), its digits rounded
to the writer's own precision (1e-9 km, 1e-12 km/s) so that the printed digits are the input's.

The standard's own text (and its annex example) could not be fetched here, only the package registries are reachable; the
layout is from the standard's keywords as the referents above implement them (docs/S13_PROGRESS.md).

Copyright (c) 2026 Agastya. All rights reserved."""
import datetime
import math
import subprocess
import tempfile
import unittest
from pathlib import Path

import _path  # puts tools/ on the import path
from design_call import ENGINE

_ = _path  # imported for its effect

REQUIRED_META = ["OBJECT_NAME", "OBJECT_ID", "CENTER_NAME", "REF_FRAME", "TIME_SYSTEM", "START_TIME", "STOP_TIME"]


def arc():
    a, mu, inc, raan = 6928.137, 398600.4418, math.radians(97.6), math.radians(0.7)
    n = math.sqrt(mu / a ** 3)
    t0 = datetime.datetime(2026, 1, 1, 0, 0, 0)
    rows = []
    for k in range(121):
        u = n * 30.0 * k
        cu, su, ci, si, co, so = math.cos(u), math.sin(u), math.cos(inc), math.sin(inc), math.cos(raan), math.sin(raan)
        # R, T in the inertial axes (the rotation's columns): r = a R, v = a n T
        R = (co * cu - so * su * ci, so * cu + co * su * ci, su * si)
        T = (-co * su - so * cu * ci, -so * su + co * cu * ci, cu * si)
        r = [round(a * x, 9) for x in R]
        v = [round(a * n * x, 12) for x in T]
        rows.append(((t0 + datetime.timedelta(seconds=30 * k)).strftime("%Y-%m-%dT%H:%M:%S"), r, v))
    return rows


def hand_read(text):
    """The keywords of a KVN OEM, read by hand: (header, [metadata], [[state lines]])."""
    lines = text.split("\n")
    assert lines[0] == "CCSDS_OEM_VERS = 3.0", lines[0]
    header, meta, data, cur, mode = {}, [], [], None, "header"
    for ln in lines:
        if not ln.strip():
            continue
        if ln == "META_START":
            mode, cur = "meta", {}
        elif ln == "META_STOP":
            meta.append(cur)
            data.append([])
            mode = "data"
        elif mode == "header":
            k, v = ln.split(" = ", 1)
            header[k] = v
        elif mode == "meta":
            k, v = ln.split(" = ", 1)
            cur[k] = v
        else:
            data[-1].append(ln.split())
    return header, meta, data


class OemCommand(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not ENGINE.is_file():
            raise unittest.SkipTest("engine/target/release/adcs is not built")
        cls.tmp = tempfile.TemporaryDirectory()
        d = Path(cls.tmp.name)
        cls.rows = arc()
        cls.csv = d / "s.csv"
        cls.csv.write_text("epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms\n" + "".join(
            f"{e},{r[0]:.9f},{r[1]:.9f},{r[2]:.9f},{v[0]:.12f},{v[1]:.12f},{v[2]:.12f}\n" for e, r, v in cls.rows))
        cls.out = d / "arc.oem"
        p = cls.run_cmd(cls.csv, cls.out)
        assert p.returncode == 0, p.stderr

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    @staticmethod
    def run_cmd(csv, out, **kw):
        a = {"--creation-date": "2026-12-05T00:00:00", "--object-id": "2026-001A", "--time-system": "UTC"}
        a.update(kw)
        cmd = [str(ENGINE), "oem", str(csv), "--out", str(out)] + [x for k, v in a.items() for x in (k, v)]
        return subprocess.run(cmd, capture_output=True, text=True)

    def test_the_hand_read_layout_and_the_printed_digits(self):
        header, meta, data = hand_read(self.out.read_text())
        self.assertEqual(header, {"CCSDS_OEM_VERS": "3.0", "CREATION_DATE": "2026-12-05T00:00:00", "ORIGINATOR": "TRI-NETRA"})
        self.assertEqual(len(meta), 1)
        m = meta[0]
        for k in REQUIRED_META:
            self.assertIn(k, m)
        self.assertEqual((m["REF_FRAME"], m["TIME_SYSTEM"], m["CENTER_NAME"]), ("ICRF", "UTC", "EARTH"))
        self.assertEqual((m["START_TIME"], m["STOP_TIME"]), ("2026-01-01T00:00:00", "2026-01-01T01:00:00"))
        states = data[0]
        self.assertEqual(len(states), 121)
        for line, (e, r, v) in zip(states, self.rows):
            self.assertEqual(len(line), 7)
            self.assertEqual(line[0], e)
            self.assertEqual([float(x) for x in line[1:4]], r)           # the digits are the input's
            self.assertEqual([float(x) for x in line[4:]], v)

    def test_the_independent_parser(self):
        try:
            from oem import OrbitEphemerisMessage
        except Exception as ex:
            self.skipTest(f"the oem package (1.0.0) is not installed: {ex}")
        o = OrbitEphemerisMessage.open(self.out)
        self.assertEqual(o.header["CCSDS_OEM_VERS"], "3.0")
        segs = list(o)
        self.assertEqual(len(segs), 1)
        self.assertEqual(segs[0].metadata["REF_FRAME"], "ICRF")
        self.assertEqual(segs[0].metadata["TIME_SYSTEM"], "UTC")
        states = list(segs[0])
        self.assertEqual(len(states), 121)
        for s, (e, r, v) in zip(states, self.rows):
            self.assertEqual(str(s.epoch)[:19], e)
            self.assertEqual(s.frame, "ICRF")
            self.assertEqual([float(x) for x in s.position], r)
            self.assertEqual([float(x) for x in s.velocity], v)

    def test_refusals_exit_2_and_write_nothing(self):
        d = Path(self.tmp.name)
        for name, kw in [("frame", {"--frame": "EME2000"}), ("time", {"--time-system": "LOCAL"}), ("date", {"--creation-date": "today"})]:
            out = d / f"{name}.oem"
            p = self.run_cmd(self.csv, out, **kw)
            self.assertEqual(p.returncode, 2, (name, p.stderr))
            self.assertFalse(out.exists(), name)
        self.assertIn("ICRF", self.run_cmd(self.csv, d / "f.oem", **{"--frame": "TEME"}).stderr)
        # non-monotonic epochs (the two middle rows swapped)
        lines = self.csv.read_text().split("\n")
        lines[2], lines[3] = lines[3], lines[2]
        bad = d / "bad.csv"
        bad.write_text("\n".join(lines))
        out = d / "bad.oem"
        p = self.run_cmd(bad, out)
        self.assertEqual(p.returncode, 2)
        self.assertIn("monotonic", p.stderr)
        self.assertFalse(out.exists())
        p = self.run_cmd(d / "nothing.csv", d / "n.oem")
        self.assertEqual(p.returncode, 2)


if __name__ == "__main__":
    unittest.main()
