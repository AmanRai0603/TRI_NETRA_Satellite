"""The MATLAB SILS zip carries each system's programs (docs/PLAN_3_0.md A2, F2): with --bin SYSTEM=DIR,
tools/pack_matlab.py puts that system's adcs and tndb in bin/<system>/, executable and in the zip's SHA-256 manifest;
a system it does not know, a folder without both programs or a system given twice is refused by name. The programs here are stand-ins (bytes, not builds): what is held is the packing.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import hashlib
import pathlib
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
TOOL = ROOT / "tools" / "pack_matlab.py"


def pack(*args):
    return subprocess.run([sys.executable, str(TOOL), *args], cwd=ROOT, capture_output=True, text=True)


class PackMatlab(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = pathlib.Path(self.tmp.name)
        self.dirs = {}
        for system in ("windows-x86_64", "linux-x86_64", "macos-arm64", "macos-x86_64"):
            d = t / system
            d.mkdir()
            exe = ".exe" if system.startswith("windows") else ""
            for p in ("adcs", "tndb"):
                (d / f"{p}{exe}").write_bytes(f"{system} {p}".encode())
            self.dirs[system] = d

    def tearDown(self):
        self.tmp.cleanup()

    def test_refusals_by_name(self):
        r = pack("--bin", f"solaris-sparc={self.dirs['linux-x86_64']}")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("solaris-sparc", r.stderr)
        (self.dirs["linux-x86_64"] / "tndb").unlink()
        r = pack("--bin", f"linux-x86_64={self.dirs['linux-x86_64']}")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("tndb is not there", r.stderr)
        r = pack("--bin", f"macos-arm64={self.dirs['macos-arm64']}", "--bin", f"macos-arm64={self.dirs['macos-arm64']}")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("given twice", r.stderr)

    def test_every_system_in_bin(self):
        r = pack(*[a for s, d in self.dirs.items() for a in ("--bin", f"{s}={d}")])
        self.assertEqual(r.returncode, 0, r.stderr)
        zips = sorted((ROOT / "dist").glob("TRINETRA_ADCS_SILS_matlab_*.zip"), key=lambda p: p.stat().st_mtime)
        with zipfile.ZipFile(zips[-1]) as z:
            names = z.namelist()
            top = names[0].split("/")[0]
            man = z.read(f"{top}/MANIFEST.sha256").decode().splitlines()
            got = {n.split("/bin/", 1)[1]: n for n in names if "/bin/" in n}
            self.assertEqual(sorted(got), sorted(["windows-x86_64/adcs.exe", "windows-x86_64/tndb.exe",
                                                  "linux-x86_64/adcs", "linux-x86_64/tndb", "macos-arm64/adcs",
                                                  "macos-arm64/tndb", "macos-x86_64/adcs", "macos-x86_64/tndb"]))
            for rel, n in got.items():
                system, prog = rel.split("/")
                data = z.read(n)
                self.assertEqual(data, f"{system} {prog.removesuffix('.exe')}".encode())
                self.assertEqual((z.getinfo(n).external_attr >> 16) & 0o777, 0o755, n)
                self.assertIn(f"{hashlib.sha256(data).hexdigest()}  {n}", man)


if __name__ == "__main__":
    unittest.main()
