"""S13.9 (docs/S13_INVENTORY.md T2, then A9; decision DR-vv-006, owner questions 2 and 5, the developer's proposed defaults,
unsigned): Morris screening, Sobol indices when Morris ranks more than the stated number of factors, a seeded worst-case
search budgeted in runs and started from a sign table; the edge campaigns' adverse runs take the searched corner, not
"all upper bounds"; failing runs are kept; each failing closure names its drivers.

Referents (none from the code under test): the closed forms of a linear function (y = x1 + 10 x2 + 0 x3: the elementary
effects are its coefficients), Morris's elementary effects written here in numpy from the definition (Morris 1991;
Campolongo, Cariboni and Saltelli 2007 for mu*), the Ishigami function's analytic first-order and total indices (Ishigami
and Homma 1990; Sobol' and Levitan 1999, the closed form of its variance decomposition) and scipy.stats.sobol_indices
on it, a brute-force enumeration of every corner, and set arithmetic on the campaign files.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import itertools
import json
import math
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import engine_campaigns as C          # noqa: E402

CAMP = ROOT / "matlab_sils" / "data" / "campaigns"
STATED = ROOT / "matlab_sils" / "data" / "stated.json"


def S():
    import sensitivity
    return sensitivity


def sets(s):
    return {a: json.loads(b) for a, b in (x.split("=", 1) for x in s)}


class StatedSizes(unittest.TestCase):
    """DR-vv-006: the sample sizes are stated parameters of the design, so the owner changes them in one place."""

    def test_the_design_states_the_sizes(self):
        v = json.loads(STATED.read_text())["value"]
        self.assertEqual(v.get("vv_param_morris_r"), 20)
        self.assertEqual(v.get("vv_param_sobol_n"), 1024)
        self.assertEqual(v.get("vv_param_sobol_factors"), 5)
        self.assertEqual(v.get("vv_param_search_budget"), 200)
        self.assertEqual(v.get("vv_param_morris_levels"), 4)

    def test_the_tool_reads_them_from_the_design(self):
        self.assertEqual(S().sizes(), {"morris_r": 20, "morris_levels": 4, "sobol_n": 1024, "sobol_factors": 5, "search_budget": 200})


class Morris(unittest.TestCase):
    def test_trajectories_move_one_factor_a_step_at_a_time_on_the_grid(self):
        k, r, p = 5, 20, 4
        T = S().morris_trajectories(k, r, p, seed=7)
        self.assertEqual(len(T), r)
        delta = p / (2 * (p - 1))
        for t in T:
            self.assertEqual(len(t), k + 1)
            for pt in t:
                self.assertEqual(len(pt), k)
                for x in pt:
                    self.assertTrue(0 <= x <= 1)
                    self.assertAlmostEqual(x * (p - 1), round(x * (p - 1)), places=12)
            moved = []
            for a, b in zip(t, t[1:]):
                d = [j for j in range(k) if a[j] != b[j]]
                self.assertEqual(len(d), 1)
                self.assertAlmostEqual(abs(b[d[0]] - a[d[0]]), delta, places=12)
                moved += d
            self.assertEqual(sorted(moved), list(range(k)), "each factor moves once in a trajectory")
        self.assertEqual(T, S().morris_trajectories(k, r, p, seed=7), "the same seed gives the same trajectories")
        self.assertNotEqual(T, S().morris_trajectories(k, r, p, seed=8))

    def test_a_linear_function_ranks_by_its_coefficients(self):
        # the inventory's T2: y = x1 + 10 x2 + 0 x3: mu* is (1, 10, 0) and the rank x2 > x1 > x3
        T = S().morris_trajectories(3, 20, 4, seed=1)
        y = [[x[0] + 10 * x[1] + 0 * x[2] for x in t] for t in T]
        m = S().morris(T, y)
        for got, want in zip(m["mu_star"], (1.0, 10.0, 0.0)):
            self.assertAlmostEqual(got, want, places=12)
        for got, want in zip(m["mu"], (1.0, 10.0, 0.0)):
            self.assertAlmostEqual(got, want, places=12)
        for g in m["sigma"]:
            self.assertAlmostEqual(g, 0.0, places=12)
        self.assertEqual(S().ranking(m["mu_star"]), [1, 0, 2])

    def test_the_effects_are_the_definitions(self):
        # a function with an interaction and a curvature: mu, mu* and sigma (ddof 1) from numpy, written here from Morris's
        # definition: the effect of factor j is (y(x + e_j d) - y(x)) / d along each trajectory
        f = lambda x: x[0] * x[1] + x[2] ** 2 - 3 * x[3]
        T = S().morris_trajectories(4, 20, 4, seed=3)
        y = [[f(x) for x in t] for t in T]
        ee = np.full((20, 4), np.nan)
        for i, t in enumerate(T):
            a = np.array(t)
            for s in range(4):
                j = int(np.flatnonzero(a[s + 1] != a[s])[0])
                ee[i, j] = (y[i][s + 1] - y[i][s]) / (a[s + 1, j] - a[s, j])
        m = S().morris(T, y)
        np.testing.assert_allclose(m["mu"], ee.mean(axis=0), rtol=0, atol=1e-12)
        np.testing.assert_allclose(m["mu_star"], np.abs(ee).mean(axis=0), rtol=0, atol=1e-12)
        np.testing.assert_allclose(m["sigma"], ee.std(axis=0, ddof=1), rtol=0, atol=1e-12)
        self.assertGreater(m["sigma"][0], 0.0, "an interaction spreads the effects")
        self.assertAlmostEqual(m["sigma"][3], 0.0, places=12)

    def test_a_run_with_no_value_is_refused_by_name(self):
        T = S().morris_trajectories(2, 3, 4, seed=1)
        y = [[1.0, 2.0, 3.0] for _ in T]
        y[1][2] = float("nan")
        with self.assertRaisesRegex(SystemExit, "no value"):
            S().morris(T, y)

    def test_points_that_are_not_a_trajectory_are_refused(self):
        T = [[[0.0, 0.0], [1.0, 1.0], [1.0, 0.0]]]
        with self.assertRaisesRegex(SystemExit, "not a Morris trajectory"):
            S().morris(T, [[0.0, 1.0, 2.0]])


class Sobol(unittest.TestCase):
    A, B = 7.0, 0.1

    def ishigami(self, x):
        u = [-math.pi + 2 * math.pi * v for v in x]
        return math.sin(u[0]) + self.A * math.sin(u[1]) ** 2 + self.B * u[2] ** 4 * math.sin(u[0])

    def analytic(self):
        a, b, pi = self.A, self.B, math.pi
        v1 = 0.5 * (1 + b * pi ** 4 / 5) ** 2
        v2 = a ** 2 / 8
        v13 = b ** 2 * pi ** 8 * (1 / 18 - 1 / 50)
        v = v1 + v2 + v13
        return [v1 / v, v2 / v, 0.0], [(v1 + v13) / v, v2 / v, v13 / v]

    def test_the_ishigami_indices(self):
        n = 8192
        pts = S().sobol_points(3, n, seed=11)
        self.assertEqual(len(pts), n * (3 + 2))
        y = [self.ishigami(x) for x in pts]
        s1, st, var = S().sobol(3, n, y)
        w1, wt = self.analytic()
        np.testing.assert_allclose(s1, w1, atol=0.05)
        np.testing.assert_allclose(st, wt, atol=0.05)
        # scipy's own sampling and estimators (Saltelli 2010, Jansen 1999) on the same function
        from scipy.stats import sobol_indices, uniform
        f = lambda x: np.array([self.ishigami(c) for c in x.T])
        r = sobol_indices(func=f, n=8192, dists=[uniform(0, 1)] * 3, rng=np.random.default_rng(5))
        np.testing.assert_allclose(s1, r.first_order, atol=0.05)
        np.testing.assert_allclose(st, r.total_order, atol=0.05)
        self.assertGreater(var, 0.0)

    def test_sobol_runs_only_when_morris_ranks_more_than_the_stated_factors(self):
        self.assertEqual(S().screen([1, 1, 1, 1, 1, 1, 0], 5), (6, True))
        self.assertEqual(S().screen([1, 1, 1, 1, 1, 0, 0], 5), (5, False))
        self.assertEqual(S().screen([0.0, float("nan")], 0), (0, False))


class Search(unittest.TestCase):
    def runner(self, f, calls=None):
        def go(corners):
            if calls is not None:
                calls.extend(corners)
            return [f(c) for c in corners]
        return go

    def test_the_adverse_corner_is_searched_not_assumed(self):
        # the inventory's A9: y = 3 - x1 + x2: the adverse run is (lo, hi), y = 4, not the all-upper y = 3
        f = lambda x: 3 - x[0] + x[1]
        r = S().search(self.runner(f), 2, "<=", budget=200, seed=1)
        self.assertEqual(tuple(r["corner"]), (0, 1))
        self.assertEqual(r["value"], 4)
        self.assertTrue(r["exhaustive"])
        self.assertNotEqual(r["value"], f((1, 1)))

    def test_a_requirement_a_value_must_exceed_is_searched_downwards(self):
        r = S().search(self.runner(lambda x: 3 - x[0] + x[1]), 2, ">=", budget=200, seed=1)
        self.assertEqual((tuple(r["corner"]), r["value"]), ((1, 0), 2))

    def test_the_same_seed_finds_the_same_corner(self):
        # the inventory's T2: y = x1 + 10 x2 + 0 x3: the corner (hi, hi, any) with y = 11, the same from the same seed
        f = lambda x: x[0] + 10 * x[1] + 0 * x[2]
        a = S().search(self.runner(f), 3, "<=", budget=200, seed=4)
        b = S().search(self.runner(f), 3, "<=", budget=200, seed=4)
        self.assertEqual(tuple(a["corner"][:2]), (1, 1))
        self.assertEqual(a["value"], 11)
        self.assertEqual(a, b)

    def test_a_search_larger_than_its_budget_starts_from_the_sign_table_and_keeps_to_the_budget(self):
        k = 9
        f = lambda x: sum(x) + 10 * (1 - x[0]) * (1 - x[1])
        best = max(f(c) for c in itertools.product((0, 1), repeat=k))         # brute force over the 512 corners
        calls = []
        r = S().search(self.runner(f, calls), k, "<=", budget=200, seed=2, start=[1] * k)
        self.assertEqual(best, 17)
        self.assertFalse(r["exhaustive"])
        self.assertEqual(tuple(r["start"]), (1,) * k, "the stated sign table is the first corner flown")
        self.assertEqual(tuple(calls[0]), (1,) * k)
        self.assertLessEqual(r["runs"], 200)
        self.assertEqual(len(calls), len(set(map(tuple, calls))), "no corner is flown twice")
        self.assertEqual(r["value"], best)
        self.assertEqual(S().search(self.runner(f), k, "<=", budget=200, seed=2, start=[1] * k), r)

    def test_a_run_with_no_value_is_the_worst(self):
        f = lambda x: float("nan") if x == (1, 0) else x[0] + x[1]
        r = S().search(self.runner(f), 2, "<=", budget=200, seed=1)
        self.assertEqual(tuple(r["corner"]), (1, 0))

    def test_the_sign_table_from_morris(self):
        # a positive mean effect is adverse at the high bound for '<=', at the low bound for '>='; no effect starts high
        self.assertEqual(S().adverse_sides([2.0, -1.0, 0.0], "<="), [1, 0, 1])
        self.assertEqual(S().adverse_sides([2.0, -1.0, 0.0], ">="), [0, 1, 1])


class EdgeCampaigns(unittest.TestCase):
    """A9: an edge campaign's adverse runs take the searched corner (one run per judged requirement), never 'all upper'."""
    E = {"case": "ais_3u", "seed": 1, "type": "edge",
         "dispersions": [{"kind": "solar_flux", "lo": 70.0, "hi": 220.0}, {"kind": "kp", "lo": 0.0, "hi": 6.0},
                         {"kind": "cm_offset", "lo": 0.5, "hi": 1.5}],
         "adverse": [{"metric": "ape_los_last_orbit", "corner": {"solar_flux": "lo", "kp": "hi", "cm_offset": "lo"}},
                     {"metric": "power_mean", "corner": {"solar_flux": "hi", "kp": "lo", "cm_offset": "hi"}}]}

    def test_the_adverse_run_is_the_stated_corner(self):
        o, d = C.draw(self.E, 7)
        o = sets(o)
        self.assertEqual((o["engine.f107"], o["engine.kp"]), (70.0, 6.0))
        self.assertEqual(d.get("adverse_for"), "ape_los_last_orbit")
        o = sets(C.draw(self.E, 8)[0])
        self.assertEqual((o["engine.f107"], o["engine.kp"]), (220.0, 0.0))
        self.assertEqual(C.edge_runs(self.E), 8)

    def test_an_edge_campaign_with_no_searched_corner_is_refused_by_name(self):
        E = {k: v for k, v in self.E.items() if k != "adverse"}
        with self.assertRaisesRegex(SystemExit, "DR-vv-006"):
            C.draw(E, 7)
        bad = dict(self.E, adverse=[{"metric": "m", "corner": {"solar_flux": "lo", "kp": "up", "cm_offset": "lo"}}])
        with self.assertRaisesRegex(SystemExit, "kp"):
            C.draw(bad, 7)
        short = dict(self.E, adverse=[{"metric": "m", "corner": {"solar_flux": "lo"}}])
        with self.assertRaisesRegex(SystemExit, "kp"):
            C.draw(short, 7)

    def test_the_search_flies_the_adverse_run_itself(self):
        # a point of the search is run 2n + j of the campaign at other bounds: the directions and every other draw of the
        # run do not move, so the corner it finds is the run the campaign flies
        a, b = (sets(C.draw(self.E, 7, at=[u, u, u])[0]) for u in (0.0, 1.0))
        ua, ub = (np.array(o["engine.cm_offset_m"]) for o in (a, b))
        np.testing.assert_allclose(ua / np.linalg.norm(ua), ub / np.linalg.norm(ub), rtol=0, atol=1e-15)
        self.assertEqual((a["engine.f107"], b["engine.f107"]), (70.0, 220.0))
        mid = sets(C.draw(self.E, 7, at=[0.5, 1 / 3, 0.0])[0])
        self.assertEqual(mid["engine.f107"], 145.0)
        self.assertEqual(mid["engine.kp"], 2.0)

    def test_the_shipped_edge_campaigns_fly_every_dispersion_and_a_searched_corner_per_requirement(self):
        for f in sorted(CAMP.glob("edge_*.json")):
            E = json.loads(f.read_text())
            mc = [json.loads(g.read_text()) for g in CAMP.glob("mc_*.json")]
            mc = next(m for m in mc if m["scenario"] == E["scenario"] and m["case"] == E["case"])
            self.assertEqual([d["kind"] for d in C.dispersion_list(E)], [d["kind"] for d in C.dispersion_list(mc)],
                             f"{f.stem}: the edge campaign flies the Monte Carlo's dispersions, none left out")
            scen = json.loads((ROOT / "matlab_sils" / "data" / "scenarios" / f"{E['scenario']}.json").read_text())
            judged = [m["id"] for m in scen["metrics"] if m.get("requirement") or "limit" in m]
            self.assertEqual([a["metric"] for a in E["adverse"]], judged, f.stem)
            kinds = {d["kind"] for d in C.dispersion_list(E)}
            for a in E["adverse"]:
                self.assertEqual(set(a["corner"]), kinds)
                self.assertTrue(set(a["corner"].values()) <= {"lo", "hi"})
            self.assertEqual(E["runs"], C.edge_runs(E))
            self.assertIn("seed", E.get("search", {}))

    def test_a_search_seed_is_its_own(self):
        a = {"id": "a", "seed": 100, "runs": 2}
        b = {"id": "b", "seed": 200, "runs": 2, "search": {"seed": 100 + 7919}}
        with self.assertRaisesRegex(SystemExit, "a.*b|b.*a"):
            C.check_seeds([a, b])
        C.check_seeds([a, dict(b, search={"seed": 300})])
        C.check_seeds([dict(json.loads(p.read_text()), runs=C.claim(json.loads(p.read_text()))[1]) for p in sorted(CAMP.glob("*.json"))])


class FailingRunsKept(unittest.TestCase):
    def test_a_failing_run_keeps_its_folder(self):
        d = Path(tempfile.mkdtemp())
        try:
            runs = []
            for k in range(1, 6):
                (d / f"run_{k:04d}").mkdir()
                runs.append({"k": k, "metrics": [{"id": "a", "req": 1.0, "pass": 0 if k in (3, 5) else 1}]})
            runs[3] = {"k": 4, "failed": True, "metrics": []}
            kept = C.prune_runs(d, runs)
            self.assertEqual(kept, [1, 3, 4, 5])
            self.assertEqual(sorted(p.name for p in d.iterdir()), ["run_0001", "run_0003", "run_0004", "run_0005"])
        finally:
            shutil.rmtree(d)


class Drivers(unittest.TestCase):
    SENS = {"schema": "trinetra-sensitivity/1", "studies": [
        {"campaign": "edge_x", "case": "ais_3u", "factors": ["inertia", "kp", "cm_offset"],
         "morris": {"metrics": {"ape_los_last_orbit": {"req_key": "req.ape", "unit": "deg", "mu_star": [1.0, 5.0, 3.0],
                                                      "mu": [1.0, -5.0, 3.0], "sigma": [0.1, 0.2, 0.3]}}}}]}

    def test_a_failing_closure_names_its_drivers(self):
        import health
        d = health.drivers_for("ais_3u", "req.ape", self.SENS)
        self.assertEqual([x["factor"] for x in d], ["kp", "cm_offset", "inertia"])
        self.assertEqual(d[0]["campaign"], "edge_x")
        self.assertEqual(health.drivers_for("ais_img_3u", "req.ape", self.SENS), [])


if __name__ == "__main__":
    unittest.main()
