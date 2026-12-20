"""What the Visualise screen draws (docs/PLAN_3_0.md B5, design/js/visual_frame.js), under Node, held to a run the engine flies
here (adcs run nadir_hold_ais, 300 s, into a temporary store), read with Python's csv module and never by the module under test:

- every value of every channel is read as channels.csv holds it (all rows, all columns);
- a frame is one recorded row: its time, attitude, position, Sun, field, dipole and rate are that row's, unchanged;
- the attitude takes body to inertial: R(q) sun_body is the recorded inertial Sun, and each body vector is drawn as R(q) v;
- the nadir is -r/|r|; the box is the uniform box with the case's mass and inertias (ais_3u: 34 x 10 x 10 cm);
- the Earth is the open design's (visual_earth.js): its radius is the one the design's geodetic holds, and the point under the
  satellite is the design's geodetic of its eci2ecef at the manifest's epoch, as the interpreter runs the module texts read here
  with sqlite; without a design there is no Earth, said by name;
- a run without the attitude or the position is refused by name.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import contextlib
import csv
import json
import math
import os
import pathlib
import re
import shutil
import sqlite3
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
NODE = shutil.which("node")
ADCS = ROOT / "engine" / "target" / "release" / "adcs"
REGRESSION = ROOT / "tests" / "regression" / "design.tndb"
FRAMES = "fsw/pseudocode/02_time_frames_models.pc"

SCRIPT = r"""
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const [root, csvFile, asksFile, dbFile] = process.argv.slice(2);
const M = await import(pathToFileURL(root + "/design/js/visual_frame.js").href);
const V = await import(pathToFileURL(root + "/design/js/visual_earth.js").href);
const P = await import(pathToFileURL(root + "/design/js/pcode.js").href);
const { TOOLBOX } = await import(pathToFileURL(root + "/design/js/toolbox.js").href);
const require = createRequire(pathToFileURL(root + "/design/vendor/sqljs/sql-wasm.js"));
const SQL = await require(root + "/design/vendor/sqljs/sql-wasm.js")({ locateFile: (f) => root + "/design/vendor/sqljs/" + f });
const db = new SQL.Database(readFileSync(dbFile));
const ch = M.parseChannels(readFileSync(csvFile, "utf8"));
const out = JSON.parse(readFileSync(asksFile, "utf8")).map((a) => {
  try {
    if (a.op === "all") return Object.fromEntries(ch.names.map((n) => [n, Array.from(ch.col(n), (x) => (Number.isFinite(x) ? x : String(x)))]));
    if (a.op === "frame") return M.frameAt(ch, a.i);
    if (a.op === "box") return M.boxSize(a.mass);
    if (a.op === "earth") {           // the screen's Earth, and the design's functions compiled here from the texts the test read
      const E = V.earthOf(db);
      const I = P.makeInterpreter(P.compile([...Object.entries(a.files), ["fsw/pseudocode/01_math.pc", TOOLBOX["fsw/pseudocode/01_math.pc"]]]
        .map(([file, text]) => ({ file, text }))).program);
      return { radius: E.radius, from: E.from, points: a.points.map(([r, jd]) => {
        const Mx = E.toFixed(jd), want = I.call("eci2ecef", [jd, [0, 0, 0]])[0];
        return { got: E.geodetic(V.mv(Mx, r)), want: I.call("geodetic", [V.mv(want, r)]), M: Mx, wantM: want, jd: M.julian(a.epoch, a.t0) };
      }) };
    }
    if (a.op === "no_design") return V.earthOf(null);
    if (a.op === "bare") return M.frameAt(M.parseChannels(a.text), 0);
  } catch (e) { return { refused: e.message }; }
});
process.stdout.write(JSON.stringify(out));
"""


def rot(q, v):
    x, y, z, w = q
    return [(1 - 2 * (y * y + z * z)) * v[0] + 2 * (x * y - z * w) * v[1] + 2 * (x * z + y * w) * v[2],
            2 * (x * y + z * w) * v[0] + (1 - 2 * (x * x + z * z)) * v[1] + 2 * (y * z - x * w) * v[2],
            2 * (x * z - y * w) * v[0] + 2 * (y * z + x * w) * v[1] + (1 - 2 * (x * x + y * y)) * v[2]]


@unittest.skipUnless(NODE, "Node.js is needed")
@unittest.skipUnless(ADCS.is_file() and os.access(ADCS, os.X_OK), "the engine is not built (engine/target/release/adcs)")
class VisualFrame(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        store = pathlib.Path(cls.tmp.name) / "store"
        r = subprocess.run([str(ADCS), "run", "nadir_hold_ais", "--set", "time.duration_s=300"], capture_output=True, text=True, timeout=600,
                           env={**os.environ, "ADCS_ROOT": str(ROOT / "matlab_sils"), "TRINETRA_STORE": str(store), "TRINETRA_DESIGN": ""})
        assert r.returncode == 0, r.stdout[-2000:] + r.stderr[-2000:]
        cls.run_dir = store / "results_engine" / "nadir_hold_ais"
        with open(cls.run_dir / "channels.csv", newline="") as f:
            cls.rows = list(csv.DictReader(f))
        cls.manifest = json.loads((cls.run_dir / "manifest.json").read_text())

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def ask(self, *asks):
        f = pathlib.Path(self.tmp.name) / "asks.json"
        f.write_text(json.dumps(list(asks)))
        r = subprocess.run([NODE, "--input-type=module", "-", str(ROOT), str(self.run_dir / "channels.csv"), str(f), str(REGRESSION)],
                           input=SCRIPT, capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def num(self, row, k):
        return float(row[k])          # Python reads NaN and Inf as the engine writes them

    def test_every_value_is_read_as_channels_csv_holds_it(self):
        (got,) = self.ask({"op": "all"})
        self.assertEqual(list(got), list(self.rows[0].keys()))
        for k, col in got.items():
            self.assertEqual(len(col), len(self.rows), k)
            for j, (a, row) in enumerate(zip(col, self.rows)):
                want = self.num(row, k)
                if math.isfinite(want):
                    self.assertEqual(a, want, f"{k} row {j}")
                else:
                    self.assertEqual(a, {"nan": "NaN", "inf": "Infinity", "-inf": "-Infinity"}[str(want)], f"{k} row {j}")

    def test_a_frame_is_its_row_and_turns_body_to_inertial(self):
        n = len(self.rows)
        idx = [0, n // 3, 2 * n // 3, n - 1]
        frames = self.ask(*[{"op": "frame", "i": i} for i in idx])
        for i, f in zip(idx, frames):
            row = self.rows[i]
            v = lambda pre, post="": [self.num(row, f"{pre}{a}{post}") for a in "xyz"]   # noqa: E731
            q = [self.num(row, f"q_{a}") for a in "xyzw"]
            self.assertEqual(f["t"], self.num(row, "t_s"))
            self.assertEqual(f["q"], q)
            self.assertEqual(f["r_m"], v("r_", "_m"))
            self.assertEqual(f["sun_I"], v("sun_"))
            self.assertEqual(f["body"]["B_T"], v("B_", "_T"))
            self.assertEqual(f["body"]["m_Am2"], v("m_", "_Am2"))
            self.assertEqual(f["body"]["w_degps"], v("w_", "_degps"))
            self.assertEqual(f["body"]["sun"], v("sun_body_"))
            self.assertEqual(f["mode"], self.num(row, "mode"))
            # the convention, from the engine's own record: R(q) sun_body is the inertial Sun
            for a, b in zip(rot(q, v("sun_body_")), v("sun_")):
                self.assertAlmostEqual(a, b, delta=1e-6)
            for key, body in (("B", v("B_", "_T")), ("m", v("m_", "_Am2")), ("w", v("w_", "_degps")), ("x", [1, 0, 0]), ("y", [0, 1, 0]), ("z", [0, 0, 1])):
                for a, b in zip(f["inertial"][key], rot(q, body)):
                    self.assertAlmostEqual(a, b, delta=1e-15 * max(1.0, max(map(abs, body))), msg=f"{key} at row {i}")
            r = v("r_", "_m")
            for a, b in zip(f["nadir_I"], [-x / math.hypot(*r) for x in r]):
                self.assertAlmostEqual(a, b, delta=1e-15)

    def test_the_box_is_the_cases(self):
        box, bad = self.ask({"op": "box", "mass": {"m": 4.0, "imin": 0.0067, "iint": 0.042, "imax": 0.042}},
                            {"op": "box", "mass": {"m": 4.0, "imin": 0.0067, "iint": 0.042}})
        for a, b in zip(box, [0.3405, 0.1002, 0.1002]):
            self.assertAlmostEqual(a, b, places=4)
        self.assertIsNone(bad, "a case without its inertias is not sized")

    def test_the_earth_and_the_track_are_the_open_designs(self):
        with contextlib.closing(sqlite3.connect(REGRESSION)) as c:
            texts = {}
            for (content,) in c.execute("SELECT content FROM design_node"):
                try:
                    body = json.loads(content)["body"]
                except (ValueError, KeyError, TypeError):
                    continue
                for s, f, v, o in body.get("content", []):
                    if s == "code" and f == "pseudocode" and o and o.split(" ")[0] in (FRAMES, "fsw/pseudocode/02_igrf14.pc"):
                        texts[o.split(" ")[0]] = v
        self.assertIn(FRAMES, texts)
        stated = float(re.search(r"fn geodetic\(.*?let a = ([0-9.]+) \[m\]", texts[FRAMES], re.S).group(1))
        epoch = self.manifest["epoch_utc"]
        n = len(self.rows)
        pts = []
        for i in (0, n // 2, n - 1):
            t = self.num(self.rows[i], "t_s")
            Y, M, D, h, mi, s = epoch
            jd = (367 * Y - math.floor(7 * (Y + math.floor((M + 9) / 12)) / 4) + math.floor(275 * M / 9) + D + 1721013.5
                  + ((s + t) / 60 + mi) / 60 / 24 + h / 24)
            pts.append([[self.num(self.rows[i], f"r_{a}_m") for a in "xyz"], jd])
        earth, none = self.ask({"op": "earth", "files": texts, "points": pts, "epoch": epoch, "t0": 0}, {"op": "no_design"})
        self.assertEqual(earth["radius"], stated, "the radius the design's geodetic holds")
        self.assertIn("env_time_frames", earth["from"])
        for p in earth["points"]:
            self.assertEqual(p["M"], p["wantM"])
            self.assertEqual(p["got"], p["want"])
            lat, lon, height = p["got"]
            self.assertTrue(-math.pi / 2 <= lat <= math.pi / 2 and -math.pi <= lon <= math.pi and 2e5 < height < 9e5, p["got"])
        # the turn is a rotation
        M = earth["points"][0]["M"]
        for a in range(3):
            for b in range(3):
                self.assertAlmostEqual(sum(M[a][k] * M[b][k] for k in range(3)), 1.0 if a == b else 0.0, delta=1e-12)
        self.assertEqual(none, {"refused": "no design is open"})

    def test_a_run_without_attitude_or_position_is_refused_by_name(self):
        (got,) = self.ask({"op": "bare", "text": "t_s,w_x_degps\n0,1\n"})
        self.assertIn("channels.csv has no q_x, q_y, q_z, q_w, r_x_m, r_y_m, r_z_m", got["refused"])


if __name__ == "__main__":
    unittest.main()
