"""S13.8, scenarios (docs/S13_INVENTORY.md S3 and TS9's U2 part). Each test was written to fail first.

Expected values come from referents that are not the code under test: the decision records' own words (DR-kpi-003: the
eclipse window's half width of 60 s; DR-vv-011: 2, 10, 20 and 30 deg/s on the three principal axes, one day of LEOP), the
design's statement of the body's axes (truthplant's principal_inertia: imin about x, iint about y, imax about z), the base
scenarios' own files (the new ones are those with one thing changed), and, for the flown window, the definition written
here from the recorded times and shadow factor (each change of nu < 1 between two samples; the samples within 60 s of it)
and the rank ceil(0.9973 n) of the sorted values (DR-kpi-001's percentile).
Copyright (c) 2026 Agastya. All rights reserved."""
import csv
import json
import math
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import tomllib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCEN = ROOT / "matlab_sils" / "data" / "scenarios"
ARCH = ROOT / "archive" / "design-1.0" / "scenarios"
DEC = ROOT / "design" / "decisions"
BIN = ROOT / "engine" / "target" / "release" / "adcs"
HAVE_ENGINE = BIN.is_file() and os.access(BIN, os.X_OK)

CASES = {"ais": ("ais_3u", "mission_ais", "nadir_mtq"), "img": ("ais_img_3u", "mission_img", "nadir_fine")}
AXES = {"minor": 0, "intermediate": 1, "major": 2}     # principal_inertia: imin about x, iint about y, imax about z


def scenario(name):
    return json.loads((SCEN / f"{name}.json").read_text(encoding="utf-8"))


def base(name):
    return tomllib.loads((ARCH / f"{name}.toml").read_text(encoding="utf-8"))


def decision(rid):
    return tomllib.loads((DEC / f"{rid}.toml").read_text(encoding="utf-8"))


def half_width():
    """The eclipse window's half width DR-kpi-003 states (its choice: 'The window is 60 s half width')."""
    m = re.search(r"(\d+) s half width", decision("DR-kpi-003")["choice"])
    return float(m.group(1))


def tipoff_rates():
    """The rates DR-vv-011 states (its choice: 'The tip-off envelope is 2, 10, 20 and 30 deg/s ...')."""
    m = re.search(r"tip-off envelope is ([\d, and]+) deg/s", decision("DR-vv-011")["choice"])
    return [int(x) for x in re.findall(r"\d+", m.group(1))]


class S3EclipseWindow(unittest.TestCase):
    def test_the_half_width_is_the_decisions(self):
        self.assertEqual(half_width(), 60.0)

    def test_fine_hold_img_judges_req_ape_on_the_eclipse_window_beside_the_last_orbit(self):
        ms = {m["id"]: m for m in scenario("fine_hold_img")["metrics"]}
        ecl = [m for m in ms.values() if m.get("window") == f"eclipse_s:{half_width():g}"]
        self.assertEqual(len(ecl), 1, "one metric on eclipse_s:60")
        m = ecl[0]
        self.assertEqual((m["kind"], m.get("requirement"), m.get("statistic")), ("ape_los", "req.ape", "p99.73"))
        self.assertNotIn("diagnostic", m)
        # beside, not in place of, the whole last orbit
        self.assertEqual((ms["ape_los_p9973"]["window"], ms["ape_los_p9973"]["requirement"]), ("last_orbit", "req.ape"))

    def test_nothing_else_of_fine_hold_img_moves(self):
        old = tomllib.loads((ROOT / "design" / "revisions" / "S11.10" / "fine_hold_img.toml").read_text(encoding="utf-8"))
        new = scenario("fine_hold_img")
        win = f"eclipse_s:{half_width():g}"
        self.assertEqual([m for m in new["metrics"] if m.get("window") != win], old["metrics"])
        self.assertEqual({k: v for k, v in new.items() if k != "metrics"}, {k: v for k, v in old.items() if k != "metrics"})


class TS9TipOff(unittest.TestCase):
    def test_the_envelope_is_the_decisions(self):
        self.assertEqual(tipoff_rates(), [2, 10, 20, 30])

    def test_each_case_flies_each_rate_about_each_principal_axis(self):
        for c, (case, mission, mode) in CASES.items():
            b = base(mission)
            for ax, i in AXES.items():
                for w in tipoff_rates():
                    sid = f"tipoff_{c}_{ax}_{w:02d}"
                    with self.subTest(sid):
                        s = scenario(sid)
                        v = [0.0, 0.0, 0.0]
                        v[i] = float(w)
                        self.assertEqual(s["initial"]["rate"], {"kind": "body", "value_deg_s": v})
                        self.assertEqual((s["id"], s["case"]), (sid, case))
                        # the base chain, its start rate the only change, and one diagnostic metric added
                        for k in ("product", "fsw", "time"):
                            self.assertEqual(s[k], b[k], k)
                        self.assertEqual(s["initial"]["attitude"], b["initial"]["attitude"])
                        self.assertEqual(s["metrics"][:-1], b["metrics"])
                        last = s["metrics"][-1]
                        self.assertEqual((last["kind"], last["mode"], last.get("requirement")), ("time_to_mode", mode, None))
                        self.assertIn("diagnostic", last)
                        # the detumble is judged against the case's own req.detumble, as the base judges it
                        self.assertIn(("time_to_rate", "req.detumble"), [(m["kind"], m.get("requirement")) for m in s["metrics"]])

    def test_the_leop_day(self):
        for c, (case, mission, mode) in CASES.items():
            with self.subTest(c):
                s, b = scenario(f"leop_{c}"), base(mission)
                self.assertEqual(s["time"]["duration_s"], 86400.0)
                self.assertEqual({k: v for k, v in s["time"].items() if k != "duration_s"},
                                 {k: v for k, v in b["time"].items() if k != "duration_s"})
                self.assertEqual((s["case"], s["initial"], s["fsw"]), (case, b["initial"], b["fsw"]))
                self.assertEqual(s["metrics"][:-1], b["metrics"])
                self.assertEqual(s["metrics"][-1]["kind"], "time_to_mode")

    def test_the_revision_carries_them_and_the_two_decisions(self):
        revs = {r["id"]: r for r in tomllib.loads((ROOT / "design" / "revisions_2_0.toml").read_text(encoding="utf-8"))["revision"]}
        r = revs["S13.8"]
        files = {pathlib.Path(x["file"]).stem: x for x in r["case"]}
        want = {f"tipoff_{c}_{ax}_{w:02d}" for c in CASES for ax in AXES for w in tipoff_rates()} | {"leop_ais", "leop_img", "fine_hold_img"}
        self.assertEqual(set(files), want)
        self.assertTrue(files["fine_hold_img"].get("replaces"))
        self.assertTrue(all(x["kind"] == "scenario" for x in r["case"]))
        self.assertEqual({pathlib.Path(d["file"]).stem for d in r["decision"]}, {"DR-kpi-003", "DR-vv-011"})


@unittest.skipUnless(HAVE_ENGINE, "the engine is not built (engine/target/release/adcs)")
class Flown(unittest.TestCase):
    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp(prefix="s13_8_"))
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def fly(self, name, *extra):
        out = self.tmp / name
        p = subprocess.run([str(BIN), "run", name, "--quiet", "--out", str(out), *extra], capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        return out

    @staticmethod
    def channels(out):
        with open(out / "channels.csv", newline="", encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        return rows

    def test_the_eclipse_window_holds_the_samples_within_60_s_of_each_shadow_change(self):
        out = self.fly("fine_hold_img")
        rows = self.channels(out)
        t = [float(r["t_s"]) for r in rows]
        nu = [float(r["shadow_nu"]) for r in rows]
        x = [float(r["ape_los_deg"]) for r in rows]
        hw = half_width()
        changes = [t[j] for j in range(1, len(t)) if (nu[j] < 1.0) != (nu[j - 1] < 1.0)]
        self.assertGreaterEqual(len(changes), 2, "the run enters and leaves the shadow")
        keep = [i for i in range(len(t)) if any(abs(t[i] - c) <= hw for c in changes)]
        vals = sorted(x[i] for i in keep if math.isfinite(x[i]))
        want = vals[math.ceil(0.9973 * len(vals)) - 1]
        got = {m["id"]: m for m in json.loads((out / "manifest.json").read_text(encoding="utf-8"))["metrics"]}
        m = got["ape_los_eclipse_60s_p9973"]
        self.assertAlmostEqual(m["value"], want, delta=1e-8 * want)     # channels.csv prints 9 significant digits
        self.assertEqual(m["req_key"], "req.ape")
        # the whole-orbit metric is still there, and the window is not the whole run
        self.assertIn("ape_los_p9973", got)
        self.assertLess(len(keep), len(t) / 4)
        # the changes are the Earth's shadow's edges: a cylinder of the Earth's equatorial radius along the recorded Sun
        # direction crosses as often, each within 20 s (the penumbra lasts about 9 s at 550 km; S12.10a's oblate Earth and
        # 12 km atmosphere move an edge by a few seconds)
        re_m = 6378137.0
        r = [[float(row[f"r_{a}_m"]) for a in "xyz"] for row in rows]
        s = [[float(row[f"sun_{a}"]) for a in "xyz"] for row in rows]

        def dark(i):
            d = sum(a * b for a, b in zip(r[i], s[i])) / math.sqrt(sum(b * b for b in s[i]))
            return d < 0 and sum(a * a for a in r[i]) - d * d < re_m ** 2
        cyl = [t[j] for j in range(1, len(t)) if dark(j) != dark(j - 1)]
        self.assertEqual(len(cyl), len(changes))
        for a, b in zip(cyl, changes):
            self.assertLess(abs(a - b), 20.0)

    def test_a_tip_off_starts_at_its_rate_about_its_axis(self):
        out = self.fly("tipoff_img_intermediate_30", "--set", "engine.duration_s=2")
        r0 = self.channels(out)[0]
        w = [float(r0[k]) for k in ("w_x_degps", "w_y_degps", "w_z_degps")]
        self.assertAlmostEqual(w[1], 30.0, delta=1e-6)
        self.assertAlmostEqual(w[0], 0.0, delta=1e-12)
        self.assertAlmostEqual(w[2], 0.0, delta=1e-12)


@unittest.skipUnless(shutil.which("octave-cli"), "GNU Octave is not here")
class TwinTakesTheWindow(unittest.TestCase):
    """The twin's scenario check refuses what the engine refuses and takes what it takes: the engine's schema takes
    eclipse_s:<half width> (schema.rs), so the twin's asils.scenario.check takes fine_hold_img; a bad half width is refused."""

    def check(self, window):
        S = scenario("fine_hold_img")
        S["metrics"] = [m for m in S["metrics"] if m["id"] == "ape_los_eclipse_60s_p9973"]
        S["metrics"][0]["window"] = window
        with tempfile.TemporaryDirectory() as d:
            f = pathlib.Path(d) / "s.json"
            f.write_text(json.dumps(S), encoding="utf-8")
            code = (f"startup_asils; S = asils.util.readjson('{f}'); C = asils.case.read(fullfile('cases', '{S['case']}.csv')); "
                    "try, asils.scenario.check(S, C); disp('TAKEN'); catch e, disp(['REFUSED ' e.message]); end")
            r = subprocess.run(["octave-cli", "--no-gui", "-q", "--eval", code], cwd=ROOT / "matlab_sils",
                               capture_output=True, text=True, timeout=600)
        return r.stdout

    def test_eclipse_window_taken(self):
        self.assertIn("TAKEN", self.check("eclipse_s:60"))

    def test_bad_half_width_refused(self):
        out = self.check("eclipse_s:soon")
        self.assertIn("REFUSED", out)
        self.assertIn("eclipse_s:<half width, seconds>", out)


if __name__ == "__main__":
    unittest.main()
