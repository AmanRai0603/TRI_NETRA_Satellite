"""S13.17, the requirements the owner stated on 4 Dec 2026 that nothing checked (tools/trace.py --check: ais_3u req.slew,
req.wmax, req.dump; ais_img_3u req.wmax, req.dump). Each test was written to fail first.

Expected values come from referents that are not the code under test: the cases' own rows (req.wmax 2 deg/s, req.dump 6 h,
read here from the CSV), the parts' stated capacity (SYN-RW-10's h_max_Nms), the base scenarios' own files (a changed
scenario is its base with one metric added; a new one is its base with the dump laws off and its length), the recorded
channels of a run (the body's rate as the norm of the recorded w_x, w_y, w_z; the stored momentum h_w1..3), and the hold time
computed here by hand from its definition (to the first sample a rotor's |h| reaches h_max, else the window's end).
Copyright (c) 2026 Agastya. All rights reserved."""
import csv
import json
import math
import os
import pathlib
import shutil
import subprocess
import tempfile
import tomllib
import unittest

import _path  # puts tools/ on the import path
import pcode

_ = _path

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCEN = ROOT / "matlab_sils" / "data" / "scenarios"
REV = ROOT / "design" / "revisions"
BIN = ROOT / "engine" / "target" / "release" / "adcs"
HAVE_ENGINE = BIN.is_file() and os.access(BIN, os.X_OK)
NODE = shutil.which("node")

# the scenarios that judge req.wmax, their window, and the file each was before (its base)
WMAX = {"nadir_hold_ais": ("all", "archive/design-1.0/scenarios/nadir_hold_ais.toml"),
        "mission_ais": ("pointing", "archive/design-1.0/scenarios/mission_ais.toml"),
        "sun_spin_ais": ("pointing", "archive/design-1.0/scenarios/sun_spin_ais.toml"),
        "mission_img": ("pointing", "archive/design-1.0/scenarios/mission_img.toml"),
        "sun_acq_rotor_img": ("all", "archive/design-1.0/scenarios/sun_acq_rotor_img.toml")}
for _s in ("slew_img", "slew_img_lqr", "slew_img_smc", "slew_cmg", "slew_fmr", "slew_fmr_rcs", "slew_rw_rcs", "slew_vscmg"):
    WMAX[_s] = ("all", f"design/revisions/S11.10/{_s}.toml")
# the scenarios that judge req.dump: their base
DUMP = {"dump_hold_img": "design/revisions/S13.8/fine_hold_img.toml",
        "dump_hold_fmr_rcs": "design/revisions/S11.10/fine_hold_fmr_rcs.toml"}


def scenario(name):
    return json.loads((SCEN / f"{name}.json").read_text(encoding="utf-8"))


def toml(rel):
    return tomllib.loads((ROOT / rel).read_text(encoding="utf-8"))


def case_value(case, key):
    with open(ROOT / "matlab_sils" / "cases" / f"{case}.csv", newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["key"] == key:
                return float(r["value"])
    raise KeyError(key)


class TheStatedValues(unittest.TestCase):
    """The owner's values stay as stated: nothing here moves a requirement."""

    def test_wmax_and_dump_are_the_owners(self):
        for case in ("ais_3u", "ais_img_3u"):
            self.assertEqual(case_value(case, "req.wmax"), 2.0)
            self.assertEqual(case_value(case, "req.dump"), 6.0)
            self.assertEqual(case_value(case, "req.slew"), 60.0)


class Kinds(unittest.TestCase):
    """The engine's schema and the twin's evaluator take the two kinds, in kpi's order (before none)."""

    def test_the_engine_schema_has_them(self):
        text = (ROOT / "engine" / "crates" / "adcs-sim" / "src" / "schema.rs").read_text(encoding="utf-8")
        start = text.index("pub const METRIC_KINDS")
        words = text[start:text.index("];", start) + 1]
        self.assertIn('"fault_raised", "body_rate", "momentum_hold_time"]', words.replace("\n", " ").replace("    ", " "))

    def test_the_twin_schema_copy_has_them(self):
        s = json.loads((ROOT / "matlab_sils" / "data" / "scenario_schema.json").read_text(encoding="utf-8"))
        flat = json.dumps(s)
        self.assertIn('"body_rate"', flat)
        self.assertIn('"momentum_hold_time"', flat)

    def test_the_twin_evaluator_has_them(self):
        text = (ROOT / "matlab_sils" / "+asils" / "+metrics" / "evaluate.m").read_text(encoding="utf-8")
        self.assertIn("'fault_raised', 'body_rate', 'momentum_hold_time'}", text)
        self.assertIn("'count', 'h'}", text)


@unittest.skipUnless(NODE, "Node.js is not installed")
class HoldTimeDefinition(unittest.TestCase):
    """kpi_momentum_hold, run by the pseudocode's own interpreter on hand-made samples."""

    @classmethod
    def setUpClass(cls):
        text = (REV / "S13.17" / "kpimetrics.pc").read_text(encoding="utf-8")
        a = text.index("fn kpi_momentum_hold")
        b = text.index("\nend\n", a) + 5
        cls.fn = "module t\n\n" + text[a:b]

    def hold(self, h, nr, hmax, t, idx):
        with tempfile.TemporaryDirectory() as d:
            f = pathlib.Path(d) / "t.pc"
            f.write_text(self.fn)
            return pcode.cli("run", str(f), "--fn", "kpi_momentum_hold",
                             "--args", json.dumps([h, nr, hmax, t, idx, len(idx)]))

    def test_saturation_ends_the_hold(self):
        # two rotors, capacity 0.01 and 0.02; rotor 2 reaches its capacity at the third sample (t = 7200 s)
        h = [0.001, -0.002, 0.005, 0.019, -0.009, -0.02, 0.0, 0.0]
        got = self.hold(h, 2, [0.01, 0.02], [0.0, 3600.0, 7200.0, 10800.0], [0, 1, 2, 3])
        self.assertAlmostEqual(float(got if not isinstance(got, list) else got[0]), 2.0, places=12)

    def test_no_saturation_holds_to_the_window_end(self):
        h = [0.001, 0.002, 0.003, 0.004]
        got = self.hold(h, 1, [0.01], [100.0, 3700.0, 7300.0, 25300.0], [0, 1, 2, 3])
        self.assertAlmostEqual(float(got if not isinstance(got, list) else got[0]), 7.0, places=12)

    def test_no_rotor_is_no_value(self):
        got = self.hold([0.0], 0, [0.0], [0.0, 1.0], [0, 1])
        v = got if not isinstance(got, list) else got[0]
        self.assertTrue(v is None or (isinstance(v, float) and math.isnan(v)), v)


class Scenarios(unittest.TestCase):
    def test_each_wmax_scenario_is_its_base_and_one_metric(self):
        for sid, (window, base) in WMAX.items():
            with self.subTest(sid):
                s, b = scenario(sid), toml(base)
                self.assertEqual({k: v for k, v in s.items() if k != "metrics"}, {k: v for k, v in b.items() if k != "metrics"})
                self.assertEqual(s["metrics"][:-1], b["metrics"])
                self.assertEqual(s["metrics"][-1], {"id": "body_rate_max", "kind": "body_rate", "window": window,
                                                    "statistic": "max", "requirement": "req.wmax"})

    def test_each_dump_scenario_is_its_base_with_the_dump_laws_off_for_longer_than_req_dump(self):
        for sid, base in DUMP.items():
            with self.subTest(sid):
                s, b = scenario(sid), toml(base)
                self.assertEqual((s["case"], s["product"], s["initial"]), (b["case"], b["product"], b["initial"]))
                self.assertGreater(s["time"]["duration_s"], case_value(s["case"], "req.dump") * 3600.0)
                self.assertEqual(s["time"]["dt_s"], b["time"]["dt_s"])
                self.assertEqual(s["fsw"]["dump_gain"], 0.0)
                self.assertEqual(s["fsw"].get("rcs_dump", 0), 0)
                self.assertEqual({k: v for k, v in s["fsw"].items() if k not in ("dump_gain", "rcs_dump")},
                                 {k: v for k, v in b["fsw"].items() if k not in ("dump_gain", "rcs_dump")})
                judged = [m for m in s["metrics"] if "requirement" in m]
                self.assertEqual(judged, [{"id": "momentum_hold_time", "kind": "momentum_hold_time", "window": "all",
                                           "requirement": "req.dump", "sense": "min"}])
                self.assertTrue(all("diagnostic" in m for m in s["metrics"] if "requirement" not in m))

    def test_the_revision_carries_them(self):
        revs = {r["id"]: r for r in tomllib.loads((ROOT / "design" / "revisions_2_0.toml").read_text(encoding="utf-8"))["revision"]}
        r = revs["S13.17"]
        files = {pathlib.Path(x["file"]).stem: x for x in r["case"]}
        self.assertEqual(set(files), set(WMAX) | set(DUMP) | {"edge_nadir_ais"})
        self.assertEqual((files["edge_nadir_ais"]["kind"], files["edge_nadir_ais"].get("replaces")), ("campaign", True))
        self.assertTrue(all(files[s].get("replaces") for s in WMAX))
        self.assertFalse(any(files[s].get("replaces") for s in DUMP))
        self.assertEqual([m["pseudocode"] for m in r["method"]], ["design/revisions/S13.17/kpimetrics.pc"])


class EdgeCampaign(unittest.TestCase):
    """body_rate_max is judged on nadir_hold_ais, so the edge campaign edge_nadir_ais flies one more searched corner for it
    (A9: run 2n + j for the j-th judged metric), the corner tools/sensitivity.py found; its four S13.9 corners are kept."""

    def test_the_fifth_corner_is_the_search_s_and_the_four_stated_are_kept(self):
        E = json.loads((ROOT / "matlab_sils" / "data" / "campaigns" / "edge_nadir_ais.json").read_text())
        old = toml(ROOT / "design" / "revisions" / "S13.9" / "edge_nadir_ais.toml")
        self.assertEqual(E["adverse"][:4], old["adverse"])
        self.assertEqual(E["adverse"][4]["metric"], "body_rate_max")
        self.assertEqual(E["runs"], 2 * len(E["dispersions"]) + 5)
        S = json.loads((ROOT / "results" / "sensitivity.json").read_text())
        st = next(s for s in S["studies"] if s["campaign"] == "edge_nadir_ais")
        self.assertEqual(st["search"]["body_rate_max"]["corner"], E["adverse"][4]["corner"])
        self.assertEqual(st["search"]["body_rate_max"]["run"], 31)

    def test_the_flown_campaign_judges_it(self):
        s = json.loads((ROOT / "matlab_sils" / "store" / "results_engine" / "campaigns" / "edge_nadir_ais" / "summary.json").read_text())
        self.assertEqual(s["runs"], 31)
        r31 = {m["id"]: m for m in s["per_run"][30]["metrics"]}
        self.assertEqual(r31["body_rate_max"]["req"], case_value("ais_3u", "req.wmax"))


class Trace(unittest.TestCase):
    """What trace finds: req.wmax of both cases and ais_img_3u's req.dump are checked by flights; ais_3u's req.slew and
    req.dump are named owed (the owner's question: the coils-only product has no slew mode and stores no momentum)."""

    def test_what_checks_each(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("trinetra_trace", ROOT / "tools" / "trace.py")
        tr = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tr)
        t = tr.build()
        rows = {(r["case"], r["key"]): r for r in t["rows"]}
        for case, key, scen in (("ais_3u", "req.wmax", "nadir_hold_ais"), ("ais_img_3u", "req.wmax", "slew_img"),
                                ("ais_img_3u", "req.dump", "dump_hold_img")):
            with self.subTest(f"{case} {key}"):
                r = rows[(case, key)]
                self.assertIn(scen, [f["scenario"] for f in r["flight"]])
                self.assertFalse(r["status"].startswith("owed"), r["status"])
        owed = sorted(f"{r['case']} {r['key']}" for r in t["rows"] if r["status"].startswith("owed"))
        self.assertEqual(owed, ["ais_3u req.dump", "ais_3u req.slew"])


@unittest.skipUnless(HAVE_ENGINE, "the engine is not built (engine/target/release/adcs)")
class Flown(unittest.TestCase):
    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp(prefix="s13_17_"))
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def fly(self, name, *extra):
        out = self.tmp / name
        p = subprocess.run([str(BIN), "run", name, "--quiet", "--out", str(out), *extra], capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        rows = list(csv.DictReader(open(out / "channels.csv", newline="", encoding="utf-8")))
        ms = {m["id"]: m for m in json.loads((out / "manifest.json").read_text(encoding="utf-8"))["metrics"]}
        return rows, ms

    def test_the_body_rate_is_the_largest_norm_of_the_recorded_rate(self):
        rows, ms = self.fly("slew_img", "--set", "engine.duration_s=300")
        want = max(math.sqrt(sum(float(r[f"w_{a}_degps"]) ** 2 for a in "xyz")) for r in rows)
        m = ms["body_rate_max"]
        self.assertAlmostEqual(m["value"], want, delta=1e-7 * want)         # channels.csv prints 9 significant digits
        self.assertEqual((m["unit"], m["req_key"], m["req"]), ("deg/s", "req.wmax", case_value("ais_img_3u", "req.wmax")))
        self.assertEqual(m["pass"], int(m["value"] <= 2.0))

    def test_the_pointing_window_leaves_the_detumble_out(self):
        rows, ms = self.fly("mission_ais", "--set", "engine.duration_s=12000")
        modes = [int(float(r["mode"])) - 1 for r in rows]           # channels.csv numbers the states from 1 (detumble 1)
        self.assertIn(0, modes)
        rate = [float(r["rate_degps"]) for r in rows]
        after = [x for x, k in zip(rate, modes) if k != 0]
        want = max(after) if after else None
        got = ms["body_rate_max"]["value"]
        if want is None:
            self.assertIsNone(got)
        else:
            self.assertAlmostEqual(got, want, delta=1e-7 * want)
        self.assertLess(max(after or [0.0]), max(rate))                 # the tip-off's rate is left out

    def test_the_hold_time_is_the_run_when_no_wheel_reaches_its_capacity(self):
        rows, ms = self.fly("dump_hold_img", "--set", "engine.duration_s=1800")
        part = json.loads((ROOT / "matlab_sils" / "data" / "parts" / "SYN-RW-10.json").read_text(encoding="utf-8"))
        hmax = part["nominal"]["h_max_Nms"]
        t = [float(r["t_s"]) for r in rows]
        sat = [t[i] for i, r in enumerate(rows) if any(abs(float(r[f"h_w{k}_Nms"])) >= hmax for k in (1, 2, 3))]
        want = ((sat[0] if sat else t[-1]) - t[0]) / 3600.0
        m = ms["momentum_hold_time"]
        self.assertAlmostEqual(m["value"], want, delta=1e-9)
        self.assertEqual((m["unit"], m["req_key"], m["req"]), ("h", "req.dump", 6.0))
        self.assertEqual(m["pass"], 0)                                   # half an hour is not six: a short run is not a pass

    def test_the_coils_only_product_cannot_slew(self):
        """The evidence for ais_3u req.slew being the owner's: the flight software refuses the slew mode on TRN-P-3U-AIS."""
        S = scenario("nadir_hold_ais")
        S.update(id="slew_ais_probe", metrics=[])
        S["fsw"].update(start_mode="slew_fine", guidance={"kind": "slew", "roll_deg": 30.0, "T_s": 60.0, "t0": 200.0})
        f = self.tmp / "slew_ais_probe.json"
        f.write_text(json.dumps(S), encoding="utf-8")
        p = subprocess.run([str(BIN), "run", str(f), "--quiet", "--out", str(self.tmp / "p"), "--set", "engine.duration_s=10"],
                           capture_output=True, text=True, cwd=ROOT)
        self.assertNotEqual(p.returncode, 0)
        self.assertIn("needs hardware the configuration does not fit", p.stdout + p.stderr)


@unittest.skipUnless(shutil.which("octave-cli") and HAVE_ENGINE, "GNU Octave or the engine is not here")
class TwinEqualsEngine(unittest.TestCase):
    """The twin measures the two kinds as the engine does (the same run, value for value)."""

    def both(self, scen, secs):
        with tempfile.TemporaryDirectory() as d:
            p = subprocess.run([str(BIN), "run", scen, "--quiet", "--out", f"{d}/eng", "--set", f"engine.duration_s={secs}"],
                               capture_output=True, text=True, cwd=ROOT)
            self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
            eng = {m["id"]: m for m in json.loads(pathlib.Path(f"{d}/eng/manifest.json").read_text())["metrics"]}
            case = scenario(scen)["case"]
            code = (f"startup_asils; rec = asils.run('{scen}', 'cases/{case}.csv', 'set', struct('engine__duration_s', {secs}), "
                    "'quiet', true); M = asils.metrics.evaluate(rec); for i = 1:numel(M), "
                    "fprintf('M %s %.17g %s\\n', M(i).id, M(i).value, M(i).unit); end")
            r = subprocess.run(["octave-cli", "--no-gui", "-q", "--eval", code], cwd=ROOT / "matlab_sils",
                               capture_output=True, text=True, timeout=3600)
            twin = {}
            for line in r.stdout.splitlines():
                if line.startswith("M "):
                    _, mid, val, unit = line.split(" ", 3)
                    twin[mid] = (float(val), unit)
            self.assertTrue(twin, r.stdout + r.stderr)
            return eng, twin

    def test_body_rate(self):
        eng, twin = self.both("slew_img", 60)
        e, (t, unit) = eng["body_rate_max"]["value"], twin["body_rate_max"]
        self.assertEqual(unit, "deg/s")
        self.assertAlmostEqual(t, e, delta=1e-9 * e)

    def test_hold_time(self):
        eng, twin = self.both("dump_hold_img", 60)
        e, (t, unit) = eng["momentum_hold_time"]["value"], twin["momentum_hold_time"]
        self.assertEqual(unit, "h")
        self.assertAlmostEqual(t, e, delta=1e-12)


if __name__ == "__main__":
    unittest.main()
