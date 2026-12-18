"""S13.10, S1 (docs/S13_INVENTORY.md): a Monte Carlo campaign's failing runs are attributed. Each failing run is flown
again with one dispersion at nominal at a time; the named driver of a failing requirement is the dispersion whose reset
makes it pass; a seeded control run is attributed to its forced cause.

Referents (none from the code under test): the dispersion kinds' engine keys by their definitions (a residual dipole is
engine.m_res, the solar flux engine.f107 and engine.f107a, ...), a stand-in flight whose metric is a closed form of the
run's settings, and a control run of mc_slew_cmg's run 1 whose residual dipole is forced to 2.6 A m^2 (1.5 on each axis,
170 times the case's 0.0154 A m^2), which on the engine fails both the slew's requirements (seen before the test was
written: the APE 157 deg and no settle), while run 1 as drawn passes both.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import engine_campaigns as E          # noqa: E402

CAMP = ROOT / "matlab_sils" / "data" / "campaigns"
ENGINE = ROOT / "engine" / "target" / "release" / "adcs"

# the engine keys each dispersion kind sets, by its definition (engine_campaigns.draw's kinds)
KEYS = {"inertia": {"engine.inertia_scale"}, "mass": {"engine.mass_kg"}, "cm_offset": {"engine.cm_offset_m"},
        "residual_dipole": {"engine.m_res"}, "solar_flux": {"engine.f107", "engine.f107a"}, "kp": {"engine.kp", "engine.ap"},
        "accommodation": {"engine.accommodation"}, "reflectivity": {"engine.refl"}, "wind_scale": {"engine.wind_scale"},
        "initial_error_deg": {"initial.attitude.axis_body", "initial.attitude.angle_deg"},
        "initial_rate_deg_s": {"initial.rate.magnitude_deg_s"}, "epoch_days": {"engine.epoch_days"}, "ltan_h": {"engine.ltan_h"},
        "alt_km": {"engine.alt_km"}, "inertia_products": {"engine.inertia_products"}, "arg_lat_deg": {"initial.arg_lat_deg"}}


def A():
    import attribution
    return attribution


def sets(s):
    return {a: b for a, b in (x.split("=", 1) for x in s)}


def mc_campaigns():
    return [json.loads(p.read_text()) for p in sorted(CAMP.glob("mc_*.json"))]


class Reset(unittest.TestCase):
    """A run with one dispersion at nominal is the run as drawn without that dispersion's settings: its stream, its directions
    and every other draw unmoved."""

    def test_a_reset_drops_exactly_that_dispersion(self):
        for C in mc_campaigns():
            for k in (1, 7, 500):
                full, d = E.draw(C, k)
                full = sets(full)
                for s in E.dispersion_list(C):
                    got, d2 = E.draw(C, k, reset=s["kind"])
                    got = sets(got)
                    self.assertEqual(set(full) - set(got), KEYS[s["kind"]] & set(full), f"{C['id']} run {k} {s['kind']}")
                    self.assertEqual({a: b for a, b in full.items() if a not in KEYS[s["kind"]]}, got, f"{C['id']} run {k} {s['kind']}")
                    self.assertEqual(d2.get("reset"), s["kind"])

    def test_every_dispersion_at_nominal_is_the_scenario(self):
        C = json.loads((CAMP / "mc_slew_cmg.json").read_text())
        got, d = E.draw(C, 3, reset="*")
        self.assertEqual(got, [], "mc_slew_cmg states no duration: nothing is set")

    def test_an_unknown_reset_is_refused_by_name(self):
        C = json.loads((CAMP / "mc_slew_cmg.json").read_text())
        with self.assertRaises(SystemExit) as e:
            E.draw(C, 1, reset="solar_flux")
        self.assertIn("solar_flux", str(e.exception))

    def test_a_forced_dispersion_replaces_its_settings_only(self):
        C = json.loads((CAMP / "mc_slew_cmg.json").read_text())
        full = sets(E.draw(C, 1)[0])
        got, d = E.draw(C, 1, force={"residual_dipole": ["engine.m_res=[1.5,1.5,1.5]"]})
        got = sets(got)
        self.assertEqual(got["engine.m_res"], "[1.5,1.5,1.5]")
        self.assertEqual({a: b for a, b in got.items() if a != "engine.m_res"}, {a: b for a, b in full.items() if a != "engine.m_res"})
        self.assertEqual(d.get("forced"), ["residual_dipole"])


def m(i, v, p):
    return {"id": i, "value": v, "pass": p, "req": 1.0}


class Rule(unittest.TestCase):
    """The rule: the driver of a failing requirement is a dispersion whose reset makes it pass."""

    def test_the_reset_that_makes_it_pass_is_the_driver(self):
        full = [m("ape", 2.0, 0), m("settle", 3.0, 1)]
        resets = {"inertia": [m("ape", 1.9, 0)], "residual_dipole": [m("ape", 0.5, 1)], "ltan_h": [m("ape", 2.1, 0)]}
        out = A().attribute(full, resets, nominal=[m("ape", 0.4, 1)])
        self.assertEqual(out["ape"]["drivers"], ["residual_dipole"])
        self.assertEqual(out["ape"]["verdict"], "driver")
        self.assertNotIn("settle", out, "a requirement the run meets is not attributed")

    def test_no_single_reset_passing_is_named_as_such(self):
        out = A().attribute([m("ape", 2.0, 0)], {"a": [m("ape", 1.5, 0)], "b": [m("ape", 1.6, 0)]}, nominal=[m("ape", 0.4, 1)])
        self.assertEqual(out["ape"]["drivers"], [])
        self.assertEqual(out["ape"]["verdict"], "no single driver")

    def test_a_requirement_failing_at_nominal_is_the_design_not_a_dispersion(self):
        out = A().attribute([m("ape", 2.0, 0)], {"a": [m("ape", 0.5, 1)]}, nominal=[m("ape", 1.5, 0)])
        self.assertEqual(out["ape"]["verdict"], "fails at nominal")

    def test_a_run_that_passes_on_today_engine_is_not_attributed(self):
        out = A().attribute([m("ape", 0.5, 1)], {}, nominal=[m("ape", 0.4, 1)], failed=["ape"])
        self.assertEqual(out["ape"]["verdict"], "passes on this engine")

    def test_a_stand_in_flight_names_its_driver(self):
        C = json.loads((CAMP / "mc_slew_cmg.json").read_text())

        def fly(s, k, label):              # APE = the residual dipole's magnitude, against 0.05 A m^2
            v = sets(s)
            mr = json.loads(v["engine.m_res"]) if "engine.m_res" in v else [0.0, 0.0, 0.0]
            a = sum(x * x for x in mr) ** 0.5
            return [m("ape", a, int(a <= 0.05))]

        out = A().attribute_run(C, 1, fly, force={"residual_dipole": ["engine.m_res=[0.1,0.1,0.1]"]})
        self.assertEqual(out["metrics"]["ape"]["drivers"], ["residual_dipole"])
        self.assertEqual(out["flown"], len(E.dispersion_list(C)) + 2, "the run, each reset, and every dispersion at nominal")


@unittest.skipUnless(ENGINE.exists(), "the engine is not built")
class Control(unittest.TestCase):
    """A seeded control run is attributed to its forced cause, on the engine."""

    def test_the_forced_residual_dipole_is_named(self):
        C = json.loads((CAMP / "mc_slew_cmg.json").read_text())
        with tempfile.TemporaryDirectory() as t:
            out = A().attribute_run(C, 1, A().engine_flight(C, Path(t)), force={"residual_dipole": ["engine.m_res=[1.5,1.5,1.5]"]})
        mm = out["metrics"]
        self.assertEqual(set(mm), {"ape_los_on_target_p9973", "settle_time_after_slew", "body_rate_max"})      # S13.17: body_rate_max (req.wmax) is judged on slew_cmg too
        for i in mm:
            self.assertEqual(mm[i]["verdict"], "driver", i)
            self.assertEqual(mm[i]["drivers"], ["residual_dipole"], i)


if __name__ == "__main__":
    unittest.main()
