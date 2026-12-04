"""S12.12 (Y14, Y15, Y17, Y18; DR-design-004, DR-gdn-002, DR-design-005, DR-design-003; owner questions 18, 19, 20, 21 and 24, the
developer's proposals, unsigned): a requirement is what a person has stated. The developer's UNCONFIRMED reference values are kept as
`proposal.<key>` rows of the case (not requirements: the sizing reads them as blank), the new requirement keys are blank (stated or
refused, never invented), the tip-off is a range read from the case by the campaign, a closure on a blank requirement reads 'not
stated', and the docs say what the code does. Expected values are written by hand here.
Copyright (c) 2026 Agastya. All rights reserved."""
import csv
import json
import pathlib
import unittest

import _path  # puts tools/ on the import path
import common

_ = _path
ROOT = pathlib.Path(__file__).resolve().parent.parent
CASES = ROOT / "matlab_sils" / "cases"

# S12.19: the lines the user stated in session on 4 Dec 2026 (the developer's proposed values adopted), by hand from the user's words
STATED = {
    "ais_3u": {"req.ake": "5.0", "req.detumble": "284.0", "req.slew": "60.0", "req.wmax": "2.0", "req.dump": "6.0", "req.pavg": "2.0",
               "mission.life": "3.0", "mission.spd": "10.0", "mission.sangle": "30.0", "mission.w0": "10.0"},
    "ais_img_3u": {"req.ake": "0.005", "req.detumble": "284.0", "req.slew": "60.0", "req.settle": "20.0", "req.wmax": "2.0",
                   "req.dump": "6.0", "req.pavg": "6.0", "mission.life": "3.0", "mission.spd": "10.0", "mission.sangle": "30.0",
                   "mission.w0": "10.0"},
}
# what stays the developer's proposal (not stated)
PROPOSED = {
    "ais_3u": {"req.sunacq": "95.0", "req.ppk": "1.5"},
    "ais_img_3u": {"req.sunacq": "95.0", "req.ppk": "4.0"},
}
NEW_KEYS = ["req.temp_op", "req.cleanliness", "req.leop_energy", "req.avail", "req.data"]


def tipoff(sets):
    """The tip-off the draw sets: draw returns `key=json` strings."""
    return [float(x.split("=", 1)[1]) for x in sets if x.startswith("initial.rate.magnitude_deg_s=")][0]


def rows(name):
    with open(CASES / f"{name}.csv", newline="", encoding="utf-8") as f:
        return {r["key"]: r for r in csv.DictReader(f)}


class RequirementsAreStated(unittest.TestCase):
    def test_no_unconfirmed_value_stands_as_a_requirement(self):
        for case in PROPOSED:
            for k, r in rows(case).items():
                if r["section"] in ("req", "mission") and r["value"].strip() and k != "mission.epoch":
                    self.assertNotIn("UNCONFIRMED", r["note"], f"{case} {k}: an unconfirmed reference value is a proposal, not a requirement")

    def test_each_line_the_user_stated_is_a_requirement_and_has_no_proposal_row(self):
        for case, want in STATED.items():
            r = rows(case)
            for k, v in want.items():
                self.assertEqual(r[k]["value"].strip(), v, f"{case} {k}")
                self.assertIn("stated by the user", r[k]["note"], f"{case} {k}")
                self.assertNotIn("proposal." + k, r, f"{case}: proposal.{k} is stated now")
        self.assertEqual(rows("ais_img_3u")["req.ake"]["level"], "99.73")

    def test_the_lines_not_stated_stay_the_developers_proposals(self):
        for case, want in PROPOSED.items():
            r = rows(case)
            for k, v in want.items():
                self.assertEqual(r[k]["value"].strip(), "", f"{case} {k} is not stated")
                p = r.get("proposal." + k)
                self.assertIsNotNone(p, f"{case}: no proposal.{k}")
                self.assertEqual(p["value"], v, f"{case} proposal.{k}")
                self.assertIn("UNCONFIRMED", p["note"], f"{case} proposal.{k} says it is unconfirmed")
            extra = {k for k in r if k.startswith("proposal.")} - {"proposal." + k for k in want}
            self.assertFalse(extra, f"{case}: proposals with no value to propose: {extra}")

    def test_the_tipoff_is_the_stated_range_1_to_30_sized_at_30(self):
        for case in STATED:
            p = rows(case)["mission.w0"]
            self.assertEqual((p["value"], p["lo"], p["hi"]), ("10.0", "1", "30"), case)
            self.assertIn("degenerate", p["note"])

    def test_stated_values_stay_stated(self):
        r = rows("ais_3u")
        self.assertEqual((r["req.ape"]["value"], r["req.mass"]["value"], r["req.vol"]["value"], r["mission.epoch"]["value"]), ("10.0", "1.6", "1.0", "27.0"))
        self.assertEqual(rows("ais_img_3u")["req.ape"]["value"], "0.01")

    def test_the_new_requirement_keys_are_in_the_template_and_the_cases_blank(self):
        for case in ("case_template", "ais_3u", "ais_img_3u"):
            r = rows(case)
            for k in NEW_KEYS:
                self.assertIn(k, r, f"{case}: {k}")
                self.assertEqual(r[k]["value"].strip(), "", f"{case}: {k} is stated by a person, never invented")
                self.assertEqual(r[k]["section"], "req")
        self.assertGreaterEqual(len(rows("case_template")), 76)

    def test_the_readers_see_a_proposal_as_not_stated_and_as_proposed(self):
        v = common.case_values("ais_3u")
        self.assertIn("mission.w0", v)
        self.assertNotIn("req.ppk", v)
        self.assertNotIn("proposal.req.ppk", v)
        self.assertEqual(common.case_flown("ais_3u", "req.ppk"), (1.5, True))
        self.assertEqual(common.case_flown("ais_3u", "mission.w0"), (10.0, False))
        self.assertEqual(common.case_flown("ais_3u", "req.ape"), (10.0, False))
        self.assertEqual(common.case_span("ais_3u", "mission.w0"), (1.0, 30.0, False))
        with self.assertRaises(SystemExit) as e:
            common.case_span("ais_3u", "req.avail")
        self.assertIn("req.avail", str(e.exception))


class TheCampaignDrawsTheTipoffFromTheCase(unittest.TestCase):
    def test_the_detumble_campaign_states_no_range_of_its_own(self):
        C = json.loads((ROOT / "matlab_sils" / "data" / "campaigns" / "mc_detumble_ais.json").read_text())
        d = [s for s in C["dispersions"] if s["kind"] == "initial_rate_deg_s"][0]
        self.assertEqual(d.get("from_case"), "mission.w0")
        self.assertNotIn("lo", d)
        self.assertNotIn("hi", d)

    def test_a_run_draws_within_the_cases_range(self):
        import engine_campaigns as ec
        C = {"case": "ais_3u", "seed": 7, "dispersions": [{"kind": "initial_rate_deg_s", "from_case": "mission.w0"}]}
        seen = []
        for k in range(1, 200):
            sets, d = ec.draw(C, k)
            seen.append(tipoff(sets))
        self.assertGreaterEqual(min(seen), 1.0, "the stated range's lo is 1: a 0 deg/s draw is degenerate")
        self.assertLessEqual(max(seen), 30.0)
        self.assertGreater(max(seen), 25.0, "the draw spans the range, not the 5 to 15 of the plan")
        self.assertLess(min(seen), 5.0)

    def test_an_edge_campaign_puts_the_tipoff_at_the_ends_of_the_range(self):
        import engine_campaigns as ec
        C = {"case": "ais_3u", "seed": 7, "type": "edge", "dispersions": [{"kind": "initial_rate_deg_s", "from_case": "mission.w0"}]}
        self.assertEqual(tipoff(ec.draw(C, 1)[0]), 1.0)
        self.assertEqual(tipoff(ec.draw(C, 2)[0]), 30.0)

    def test_no_range_in_the_case_is_refused_by_name(self):
        import engine_campaigns as ec
        C = {"case": "ais_3u", "seed": 7, "dispersions": [{"kind": "initial_rate_deg_s", "from_case": "req.avail"}]}
        with self.assertRaises(SystemExit) as e:
            ec.draw(C, 1)
        self.assertIn("req.avail", str(e.exception))


class TheClosureReadsNotStated(unittest.TestCase):
    def test_a_closure_on_a_blank_requirement_says_not_stated(self):
        ev = json.loads((ROOT / "results" / "evaluation.json").read_text())
        n = 0
        for r in ev:
            for c in r["closures"]:
                if "the requirement" in c["why"]:
                    self.assertTrue(c["why"].startswith("not stated"), f"{r['case']} {c['id']}: {c['why']}")
                if c["why"].startswith("not stated"):
                    n += 1
                    self.assertEqual(c["answer"], "blocked")
        self.assertGreater(n, 0, "some closure reads 'not stated'")

    def test_the_run_reports_a_metric_against_a_proposal_as_unconfirmed(self):
        # the engine's manifest for the peak-power metric of the AIS detumble (req.ppk stays a proposal since S12.19; req.pavg is stated): marked
        man = json.loads((ROOT / "matlab_sils" / "store" / "results_engine" / "detumble_ais" / "manifest.json").read_text())
        pw = [m for m in man["metrics"] if m.get("req_key") == "req.ppk"]
        self.assertTrue(pw and all(m.get("unconfirmed") is True and m["req"] == 1.5 for m in pw), pw)


class TheDocsSayWhatTheCodeDoes(unittest.TestCase):
    def test_sizing_laws_names_the_slew_cycloidal_and_claims_no_lever_the_loop_lacks(self):
        t = (ROOT / "docs" / "SIZING_LAWS.md").read_text()
        row = [x for x in t.splitlines() if x.startswith("| reference slew")][0]
        self.assertIn("cycloidal", row)
        self.assertNotIn("bang-bang over", row)
        self.assertIn("2πθ/T²", row)
        self.assertNotIn("converge node raises it", t, "looprules has no k_tau event")
        self.assertNotIn("**30° in 60 s taken**", t)
        self.assertNotIn("**10 °/s taken**", t)
        self.assertNotIn("**3 years taken**", t)
        self.assertNotIn("**0.25 orbit taken**", t)
        self.assertIn("refused", t)

    def test_the_revision_states_the_propellants_factors_with_their_reasons(self):
        t = (ROOT / "design" / "revisions" / "S12.12" / "sizercs.pc").read_text()
        for must in ("LEOP", "one recovery", "unsourced", "unsigned"):
            self.assertIn(must, t if must in ("LEOP", "one recovery") else t.lower())

    def test_the_tipoff_proposal_is_written_in_the_record_for_the_owner(self):
        t = (ROOT / "design" / "decisions" / "DR-gdn-002.toml").read_text()
        self.assertIn("0-30 deg/s per axis", t)
        self.assertIn("proposal.mission.w0", t)


if __name__ == "__main__":
    unittest.main()
