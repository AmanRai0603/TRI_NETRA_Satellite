"""`adcs campaign` (engine/crates/adcs-campaign) against the Python campaign (tools/engine_campaigns.py): the same
dispersions bit for bit, the same store layout, the same per-run metrics and the same summary, field by field.
Every flight runs in a temporary store; nothing is written under matlab_sils/store.
Copyright (c) 2026 Agastya. All rights reserved."""
import argparse
import json
import os
import pathlib
import subprocess
import tempfile
import unittest
from unittest import mock

from _path import ROOT
import engine_campaigns as EC

BIN = ROOT / "engine" / "target" / "release" / "adcs"
STORED = ROOT / "matlab_sils" / "store" / "results_engine" / "campaigns"
ENV = {**os.environ, "ADCS_ROOT": str(ROOT / "matlab_sils"), "TRINETRA_DESIGN": ""}
TIMING = {"wall_s"}
# the one statistic that is the design's relation and not Python's own bisection over math.lgamma: equal to a few ulps (1e-12 relative)
TOL = {"reliability_shown": 1e-12}


def adcs(*args, env=None, check=True):
    r = subprocess.run([str(BIN), "campaign", *args], capture_output=True, text=True, env=env or ENV)
    if check and r.returncode:
        raise AssertionError(f"adcs campaign {' '.join(args)}: {r.stderr[-1500:]}")
    return r


def same(tc, a, b, path="", tol=None):
    """Two parsed JSON values equal field by field, floats bit for bit (json.dumps keeps int and float apart), but for the
    keys named in `tol` (their relative tolerance)."""
    tc.assertEqual(type(a) is dict, type(b) is dict, path)
    if isinstance(a, dict):
        ka, kb = {k for k in a if k not in TIMING}, {k for k in b if k not in TIMING}
        tc.assertEqual(ka, kb, path)
        for k in ka:
            same(tc, a[k], b[k], f"{path}/{k}", tol)
    elif isinstance(a, list):
        tc.assertEqual(len(a), len(b), path)
        for i, (x, y) in enumerate(zip(a, b)):
            same(tc, x, y, f"{path}[{i}]", tol)
    elif isinstance(a, float) and isinstance(b, float) and tol and path.rsplit("/", 1)[-1] in tol:
        tc.assertAlmostEqual(a, b, delta=tol[path.rsplit("/", 1)[-1]] * max(abs(a), abs(b), 1e-300), msg=path)
    else:
        tc.assertEqual(json.dumps(a), json.dumps(b), path)


@unittest.skipUnless(BIN.is_file(), "the engine is not built (cargo build --release -p adcs-cli)")
class Draws(unittest.TestCase):
    """The dispersions of every run: the sets handed to the run and the draws recorded, as the Python draws them."""

    def draws(self, cid, runs=None):
        a = ["--draws-only", cid] + (["--runs", str(runs)] if runs else [])
        return json.loads(adcs(*a).stdout)

    def test_every_campaign_draws_as_the_python_does(self):
        for f in sorted((ROOT / "matlab_sils" / "data" / "campaigns").glob("*.json")):
            C = json.loads(f.read_text())
            n = EC.claim(C)[1]
            out = self.draws(C["id"])
            self.assertEqual(out["id"], C["id"])
            self.assertEqual(len(out["runs"]), n, C["id"])
            for r in out["runs"]:
                sets, d = EC.draw(C, r["k"])
                self.assertEqual(r["sets"], sets, f"{C['id']} run {r['k']}")
                self.assertEqual(json.dumps(r["draws"]), json.dumps(d), f"{C['id']} run {r['k']}")
                self.assertEqual(r["seed"], C["seed"] + 7919 * r["k"])

    def test_the_stored_summaries_hold_the_same_draws(self):
        seen = 0
        for f in sorted(STORED.glob("*/summary.json")):
            s = json.loads(f.read_text())
            out = self.draws(s["id"], len(s["per_run"]))
            for r, p in zip(out["runs"], s["per_run"]):
                self.assertEqual(json.dumps(r["draws"]), json.dumps(p["draws"]), f"{s['id']} run {p['k']}")
            seen += len(s["per_run"])
        self.assertGreater(seen, 0)

    def test_a_dispersion_that_is_not_stated_sensibly_is_refused_by_name(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d) / "matlab_sils"
            for sub in ("data/campaigns", "data/scenarios", "cases"):
                (root / sub).mkdir(parents=True, exist_ok=True)
            for sub in ("data/scenarios/detumble_ais.json", "cases/ais_3u.csv"):
                (root / sub).write_bytes((ROOT / "matlab_sils" / sub).read_bytes())
            C = json.loads((ROOT / "matlab_sils/data/campaigns/mc_detumble_ais.json").read_text())
            C["dispersions"] = [{"kind": "mass", "dist": "uniform", "frac": 0.1}]
            (root / "data/campaigns/bad.json").write_text(json.dumps(C | {"id": "bad", "seed": 5}))
            r = adcs("--draws-only", "bad", env={**ENV, "ADCS_ROOT": str(root)}, check=False)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("mass", r.stderr)
            self.assertIn("normal", r.stderr)


@unittest.skipUnless(BIN.is_file(), "the engine is not built (cargo build --release -p adcs-cli)")
class Flights(unittest.TestCase):
    """A reduced campaign flown by both: the Python in one temporary store, `adcs campaign` in another."""

    def both(self, cid, runs, fsw="c"):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        py, rs = pathlib.Path(tmp.name) / "py", pathlib.Path(tmp.name) / "rs"
        a = argparse.Namespace(ids=[cid], fsw=fsw, reuse=False, keep_runs=False, jobs=os.cpu_count(), runs=runs)
        env = {**ENV, "TRINETRA_STORE": str(pathlib.Path(tmp.name) / "store")}      # the kept inputs go to the temporary store too
        with mock.patch.object(EC, "ENG", py), mock.patch.object(EC, "campaign_ledger", lambda *a, **k: None), \
                mock.patch.dict(os.environ, env):
            EC.campaign(a)
        adcs(cid, "--runs", str(runs), "--fsw", fsw, "--jobs", str(os.cpu_count()), "--out", str(rs), env=env)
        return py / "campaigns" / cid, rs / cid

    def layout(self, base):
        return sorted(p.relative_to(base).as_posix() for p in base.rglob("*") if p.is_file())

    def compare(self, cid, runs):
        py, rs = self.both(cid, runs)
        self.assertEqual(self.layout(py), self.layout(rs), "the store layout")
        a, b = json.loads((py / "summary.json").read_text()), json.loads((rs / "summary.json").read_text())
        self.assertEqual(len(a["per_run"]), runs)
        same(self, a, b, tol=TOL)
        for p in py.glob("run_*/interp.csv"):          # the kept channels are the same text
            self.assertEqual(p.read_bytes(), (rs / p.parent.name / "interp.csv").read_bytes(), str(p))
        return a, b

    def test_a_small_campaign_gives_the_same_runs_and_summary(self):
        a, b = self.compare("mc_detumble_ais", 4)
        self.assertEqual([x["id"] for x in a["stats"]], [x["id"] for x in b["stats"]])

    def test_a_campaign_with_eclipse_window_statistics_gives_the_same_interpretations(self):
        a, b = self.compare("mc_fine_img", 3)
        self.assertTrue(a["interpretations"], "the reduced campaign judges an error metric over a window")

    def test_an_edge_campaign_gives_the_same_runs(self):
        a, b = self.compare("edge_fine_img", 4)
        self.assertEqual(a["type"], "edge")


@unittest.skipUnless(BIN.is_file(), "the engine is not built (cargo build --release -p adcs-cli)")
class Sources(unittest.TestCase):
    """The same campaign from the design database alone and from the Rust flight software on threads."""

    def test_a_campaign_from_the_design_database_alone_is_the_campaign_from_the_files(self):
        import seed_design
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            seed_design.seed(d / "seed", sync=False)
            bare = d / "bare"                      # a data folder with the orbit's data and no case, no campaign, no input
            bare.mkdir()
            (bare / "pop").symlink_to(ROOT / "matlab_sils" / "pop")
            env = {**ENV, "TRINETRA_STORE": str(d / "store")}
            envdb = {**env, "ADCS_ROOT": str(bare), "TRINETRA_DESIGN": str(d / "seed" / "design.tndb")}
            for e, out in ((env, "files"), (envdb, "db")):
                adcs("mc_detumble_ais", "--runs", "2", "--jobs", "2", "--out", str(d / out), env=e)
            a, b = (json.loads((d / o / "mc_detumble_ais" / "summary.json").read_text()) for o in ("files", "db"))
            same(self, a, b, tol=TOL)
            for cid in ("mc_detumble_ais", "edge_fine_img"):
                x = json.loads(adcs("--draws-only", cid, env=env).stdout)
                y = json.loads(adcs("--draws-only", cid, env=envdb).stdout)
                self.assertEqual(x, y)
            r = adcs("nothere", "--draws-only", env=envdb, check=False)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("nothere", r.stderr)

    def test_the_rust_flight_software_on_threads_flies_the_same_runs(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            env = {**ENV, "TRINETRA_STORE": str(d / "store")}
            adcs("mc_detumble_ais", "--runs", "3", "--jobs", "3", "--fsw", "c", "--out", str(d / "c"), env=env)
            adcs("mc_detumble_ais", "--runs", "3", "--jobs", "3", "--fsw", "rust", "--out", str(d / "rust"), env=env)
            a, b = (json.loads((d / o / "mc_detumble_ais" / "summary.json").read_text()) for o in ("c", "rust"))
            self.assertEqual(b["fsw"], "rust")
            same(self, [(r["metrics"], r["draws"]) for r in a["per_run"]], [(r["metrics"], r["draws"]) for r in b["per_run"]])


if __name__ == "__main__":
    unittest.main()
