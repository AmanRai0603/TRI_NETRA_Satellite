"""The engine in WebAssembly (S8.14, docs/S8_INVENTORY.md; decision D2): a case flown with the Rust flight software in the
engine built for wasm32-unknown-unknown (engine/crates/adcs-web, built by tools/engine_wasm.py) gives what the native
engine gives for the same design, scenario, case, seed and duration.

Five flights are held, each three ways: the wasm, driven by the page's own code (design/js/engine_wasm.js, through
tests/js/engine_wasm.test.mjs: the design read with sql.js into the request); the same request flown by the native build of
the same crate (engine/target/release/adcs-web); and `adcs run` itself (channels.csv and the manifest). The native build must
write the channels.csv `adcs run` writes, byte for byte, and the same metrics, bit for bit: it is the native engine. The
expected values come from the native engine, never from the code under test.

The wasm is the native engine on another libm, not bit for bit: wasm32-unknown-unknown has no glibc, and Rust's std takes
sin, cos, exp, ln, atan2, powf, asin, acos, tan, atan, sinh and hypot from its port of musl's libm, which differs from glibc's in
the last bit on some inputs (sqrt, fused multiply-add and powi agree), and the closed loop carries those bits. It is held to the
rule DR-vv-003 states for a run flown on another libm (another toolchain fingerprint): every verdict, the algorithms, the mode
log, the flight software build and every fact of the run equal; every metric within the campaign relative tolerance of
results/golden.json (5 %). Each metric outside the golden table's own per-metric tolerance for its scenario is printed by name
with its difference (measured at S8.14: mission_img's ape_los_last_half_orbit_p9973, 2.5e-3 relative, its verdict the same).

What the page cannot fly is refused by name: the C flight software, an epoch outside the ephemeris the engine carries, a design
built for another toolbox, a scenario the design does not hold.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import gzip
import base64
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

import _path  # puts tools/ on the import path
import engine_fresh
import engine_wasm
import golden
import pages

_ = _path  # imported for its effect: tools/ on sys.path
ROOT = pathlib.Path(__file__).resolve().parents[1]
NODE, CARGO = shutil.which("node"), shutil.which("cargo")
REGRESSION = ROOT / "tests" / "regression" / "design.tndb"
ADCS = ROOT / "engine" / "target" / "release" / "adcs"
NATIVE = ROOT / "engine" / "target" / "release" / "adcs-web"

# the flights held: two cases, two products (magnetic detumble and Sun pointing; reaction-wheel fine pointing, a slew and a
# whole mission), whole and cut durations, three seeds, a run setting
FLIGHTS = [
    {"scenario": "detumble_ais", "fsw": "rust", "seed": 1},
    {"scenario": "fine_hold_img", "fsw": "rust", "seed": 7, "duration_s": 900},
    {"scenario": "sun_mtq_ais", "fsw": "rust", "seed": 3, "duration_s": 1200, "set": {"engine.density_scale": "1.5"}},
    {"scenario": "slew_img", "fsw": "rust", "seed": 1},
    {"scenario": "mission_img", "fsw": "rust", "seed": 1},
]
# what the page refuses, by name (the message must name each word)
REFUSED = [
    ({"scenario": "detumble_ais", "fsw": "c", "seed": 1, "duration_s": 60}, ["C flight software", "installed"]),
    ({"scenario": "detumble_ais", "fsw": "rust", "seed": 1, "duration_s": 60, "set": {"engine.epoch_days": "900"}}, ["DE440", "1 Dec 2026", "1 Feb 2028", "installed"]),
    ({"scenario": "detumble_ais", "fsw": "rust", "seed": 1, "duration_s": 60, "meta": {"toolbox": "trinetra-toolbox/99"}}, ["trinetra-toolbox/99"]),
    ({"scenario": "no_such_scenario", "fsw": "rust", "seed": 1}, ["no scenario no_such_scenario"]),
]


def wasm_target():
    r = subprocess.run(["rustup", "target", "list", "--installed"], capture_output=True, text=True) if shutil.which("rustup") else None
    return bool(r and "wasm32-unknown-unknown" in r.stdout)


def native(request, tmp):
    f = pathlib.Path(tmp) / "request.json"
    f.write_text(json.dumps(request))
    r = subprocess.run([str(NATIVE), str(f)], capture_output=True, text=True, timeout=600)
    if r.returncode not in (0, 1):
        raise AssertionError(f"the native build failed: {r.stderr[-2000:]}")
    return json.loads(r.stdout)


def adcs_run(flight, out):
    sets = [x for k, v in (flight.get("set") or {}).items() for x in ("--set", f"{k}={v}")]
    if "duration_s" in flight:
        sets += ["--set", f"engine.duration_s={flight['duration_s']}"]
    env = {**os.environ, "TRINETRA_DESIGN": str(REGRESSION), "TRINETRA_STORE": str(pathlib.Path(out).parent / "store")}
    r = subprocess.run([str(ADCS), "run", flight["scenario"], "--fsw", flight["fsw"], "--seed", str(flight["seed"]), "--out", str(out), "--quiet", *sets],
                       capture_output=True, text=True, timeout=600, env=env)
    assert r.returncode == 0, r.stdout + r.stderr
    return (pathlib.Path(out) / "channels.csv").read_text(), json.loads((pathlib.Path(out) / "manifest.json").read_text())


@unittest.skipUnless(NODE and CARGO and wasm_target(), "Node.js, cargo and the wasm32-unknown-unknown target are needed (rustup target add wasm32-unknown-unknown)")
class EngineWasm(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        engine_fresh.require_fresh()
        cls.tmp = tempfile.TemporaryDirectory()
        d = pathlib.Path(cls.tmp.name)
        cls.wasm = engine_wasm.build_wasm()
        (d / "engine.wasm").write_bytes(cls.wasm)
        r = subprocess.run(["cargo", "build", "--locked", "--release", "-q", "-p", "adcs-web"], cwd=ROOT / "engine", capture_output=True, text=True)
        assert r.returncode == 0, r.stderr[-3000:]
        (d / "flights.json").write_text(json.dumps(FLIGHTS + [f for f, _ in REFUSED]))
        r = subprocess.run([NODE, str(ROOT / "tests" / "js" / "engine_wasm.test.mjs"), str(d / "engine.wasm"), str(REGRESSION), str(d / "flights.json"), str(d / "out.json")],
                           capture_output=True, text=True, timeout=1800)
        sys.stdout.write(r.stdout[-3000:])
        assert r.returncode == 0, r.stdout[-4000:] + r.stderr[-2000:]
        cls.flown = json.loads((d / "out.json").read_text())

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_a_flight_in_webassembly_equals_the_native_engine_as_dr_vv_003_states(self):
        table = golden.load()
        campaign_tol = table["campaign_relative_tolerance"]
        report = []
        for got in self.flown[:len(FLIGHTS)]:
            f, w = got["flight"], got["result"]
            sc = f["scenario"]
            with self.subTest(scenario=sc), tempfile.TemporaryDirectory() as t:
                self.assertTrue(w["ok"], w)
                n = native(got["request"], t)
                self.assertTrue(n["ok"], n)
                # the native build of the page's engine is the native engine: `adcs run`'s channels.csv byte for byte, its metrics bit for bit
                csv, man = adcs_run(f, pathlib.Path(t) / "run")
                self.assertEqual(n["channels_csv"], csv, f"{sc}: channels.csv")
                self.assertEqual(n["metrics"], man["metrics"], f"{sc}: the metrics")
                self.assertEqual(n["algorithms"], man["algorithms"], f"{sc}: the algorithms")
                self.assertEqual(n["mode_log"], man["mode_log"], f"{sc}: the mode log")
                self.assertEqual((n["fsw"]["impl"], n["fsw"]["build_id"]), (man["fsw"]["impl"], man["fsw"]["build_id"]))
                for k in ("scenario", "case", "product", "seed", "duration_s", "dt_s", "epoch_utc"):
                    self.assertEqual(n[k], man[k], f"{sc}: {k}")
                self.assertEqual(n["design"], man["inputs"]["design"]["fingerprint"])
                self.assertGreater(n["rows"], 10)
                # the wasm against it: every fact equal; the metrics as DR-vv-003 holds a run on another libm
                for k in ("scenario", "case", "case_title", "product", "seed", "duration_s", "dt_s", "epoch_utc", "set", "fsw", "design",
                          "design_version", "engine", "algorithms", "mode_log", "channels", "rows"):
                    self.assertEqual(w[k], n[k], f"{sc}: {k}")
                self.assertEqual([m["id"] for m in w["metrics"]], [m["id"] for m in n["metrics"]], f"{sc}: the metrics judged")
                stated = table["scenarios"].get(sc, {}).get("metrics", {})
                for a, b in zip(w["metrics"], n["metrics"]):
                    self.assertEqual(a["pass"], b["pass"], f"{sc}: {a['id']}: the verdict")
                    for k in set(a) - {"value"}:
                        self.assertEqual(a[k], b[k], f"{sc}: {a['id']}: {k}")
                    self.assertTrue(golden.within(a["value"], b["value"], campaign_tol),
                                    f"{sc}: {a['id']} = {a['value']} in the page, {b['value']} natively: outside DR-vv-003's {campaign_tol:g}")
                    tol = stated.get(a["id"], {}).get("rel_tol") or golden.START_TOL.get(a["kind"], golden.DEFAULT_TOL)
                    if not golden.same(a["value"], b["value"]):
                        rel = abs(a["value"] - b["value"]) / max(abs(a["value"]), abs(b["value"]))
                        report.append(f"{sc}: {a['id']} {a['value']!r} (page) {b['value']!r} (native), relative {rel:.3g}"
                                      + (f" -- OUTSIDE the golden table's {tol:g}" if rel > tol else f", within the golden table's {tol:g}"))
                report.append(f"{sc}: channels {'bit-identical' if w['bits'] == n['bits'] else 'differ in their last bits'}; "
                              f"{sum(golden.same(a['value'], b['value']) for a, b in zip(w['metrics'], n['metrics']))} of {len(n['metrics'])} metrics bit-identical")
        print("\n" + "\n".join(report))

    def test_a_flight_in_a_page_has_the_installed_runs_figures_and_report(self):
        """S8.15b: the engine in the page draws the run's figures and report with adcs-plot, from the run's manifest and
        channels.csv, as the installed application and `adcs report` draw a stored run's. The native build of the page's engine
        draws `adcs figures --full`'s SVGs byte for byte (it is the native engine); the wasm draws the same figures, by name, and a
        report with the same metrics and the same verdicts (its numbers are those of a run on another libm, held above)."""
        verdict = re.compile(r'<tr><td><code>([^<]*)</code></td><td class="n">[^<]*</td><td>[^<]*</td><td class="n">[^<]*</td><td class="(pass|fail|muted)">')
        for got in self.flown[:2]:
            f, w = got["flight"], got["result"]
            with self.subTest(scenario=f["scenario"]), tempfile.TemporaryDirectory() as t:
                t = pathlib.Path(t)
                n = native(got["request"], t)
                adcs_run(f, t / "run")
                r = subprocess.run([str(ADCS), "figures", str(t / "run"), "--out", str(t / "figs"), "--format", "svg", "--full", "--prefix", "p"],
                                   capture_output=True, text=True, timeout=300)
                self.assertEqual(r.returncode, 0, r.stderr)
                r = subprocess.run([str(ADCS), "report", str(t / "run"), "--out", str(t / "report")], capture_output=True, text=True, timeout=300)
                self.assertEqual(r.returncode, 0, r.stderr)
                names = sorted(p.name[len("p_"):-len(".svg")] for p in (t / "figs").glob("p_*.svg"))
                self.assertEqual(sorted(x["name"] for x in n["figures"]), names, "the installed run's figures, by name")
                for x in n["figures"]:
                    self.assertEqual(x["svg"], (t / "figs" / f"p_{x['name']}.svg").read_text(), f"{x['name']}: adcs figures' SVG, byte for byte")
                self.assertEqual([x["name"] for x in w["figures"]], [x["name"] for x in n["figures"]], "the page draws the same figures")
                for x in w["figures"]:
                    self.assertTrue(x["svg"].startswith("<svg") and len(x["svg"]) > 1000, f"{x['name']}: an SVG")
                installed = verdict.findall((t / "report" / "report.html").read_text())
                self.assertTrue(installed, "the installed report holds its verdicts")
                self.assertEqual(verdict.findall(n["report_html"]), installed, "the native page engine's report: the installed report's verdicts")
                self.assertEqual(verdict.findall(w["report_html"]), installed, "the page's report: the installed report's metrics and verdicts")
                self.assertEqual(w["report_html"].count("<svg "), len(w["figures"]), "every figure in the report")
                self.assertTrue(base64.b64decode(w["report_pdf"]).startswith(b"%PDF-"), "the report as a PDF")

    def test_what_the_page_cannot_fly_is_refused_by_name(self):
        for got, (_, words) in zip(self.flown[len(FLIGHTS):], REFUSED):
            r = got["result"]
            with self.subTest(flight=got["flight"]):
                self.assertFalse(r["ok"], r)
                for w in words:
                    self.assertIn(w, r["error"])

    def test_the_page_carries_the_engine(self):
        with tempfile.TemporaryDirectory() as d:
            page = engine_wasm.page(pathlib.Path(d), wasm=self.wasm)
            html = page.read_text(encoding="utf-8")
            m = re.search(r'<script type="text/plain" id="tn-engine-wasm">([^<]*)</script>', html)
            self.assertTrue(m and m.group(1), "the page holds the engine")
            self.assertEqual(gzip.decompress(base64.b64decode(m.group(1))), self.wasm, "the engine in the page is the one built")
            self.assertIsNone(pages.OUTSIDE.search(html), "nothing from outside hosts")
            plain = pages.build(pathlib.Path(d) / "plain")["shell"][0].read_text(encoding="utf-8")
            self.assertIn('<script type="text/plain" id="tn-engine-wasm"></script>', plain, "the pages build leaves the place empty (the app flies natively)")


if __name__ == "__main__":
    unittest.main()
