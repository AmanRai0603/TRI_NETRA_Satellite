"""V1 (docs/S12_INVENTORY.md section 2a, S12.14): every environment model of the table names its source in the outside-reference
ledger (docs/references.toml, one row per model, DR-vv-004) and has a published-vector test, or a row marked 'owed' with the reason.

What the test holds:
 * the models are the table's: the first column of section 2a of the inventory is MODELS, no more, no fewer;
 * each model has its ledger rows (a model whose parts are checked differently has one row per part), each with a source in its
   `reference` and its `where`;
 * a checked row names a test or data file that exists, and for the rows made in S12.14 (id env_*) one of those files names the row's
   id, so a test cannot be listed for a row it does not serve; a checked row's reference names a package with its version or a
   published source;
 * an owed row says why (at length, not a word), and the files it names exist;
 * a value taken from memory is marked 'from memory, unverified' in the row that uses it.
The rows' tests are run by their own runners (cargo test, tests/test_env_referents.py); this test holds the ledger to them.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import re
import tomllib
import unittest

import _path
from common import ROOT

_ = _path

# the first column of docs/S12_INVENTORY.md section 2a, and the ledger rows each model rests on
MODELS = {
    "Field (IGRF synthesis, truth and onboard)": ["igrf14"],
    "Dipole relations": ["env_dipole"],
    "Static density": ["env_static_density"],
    "DTM2020, JB2008": ["env_dtm2020", "env_jb2008"],
    "Sun and Moon, fast": ["env_sun_moon_fast"],
    "Onboard Sun": ["env_sun_onboard"],
    "DE440": ["env_de440"],
    "Gravity": ["egm2008", "env_gravity_zonal"],
    "SRP": ["env_srp"],
    "Albedo, Earth IR": ["env_albedo_ir"],
    "Eclipse": ["env_eclipse"],
    "Frames, engine and onboard": ["env_frames_flown"],
    "Frames, POP Gmst build": ["env_earth_frames"],
    "Frames, IAU 2006, EOP": ["time_frames", "env_eop", "env_tidal_eop"],
    "Time scales": ["env_time_scales"],
    "Space weather": ["env_space_weather"],
    "Drag (gas-surface)": ["env_drag"],
}


def ledger():
    return {r["id"]: r for r in tomllib.loads((ROOT / "docs" / "references.toml").read_text(encoding="utf-8"))["ref"]}


def table_models():
    text = (ROOT / "docs" / "S12_INVENTORY.md").read_text(encoding="utf-8")
    sec = text.split("### 2a", 1)[1].split("\n## ", 1)[0]
    rows = [ln for ln in sec.splitlines() if ln.startswith("| ") and not ln.startswith("| model") and not ln.startswith("| ---")]
    return [ln.split("|")[1].strip() for ln in rows]


def files(row):
    return [t.strip() for t in row["test"].split(",") if t.strip()]


class EnvironmentSources(unittest.TestCase):
    def test_the_models_are_the_inventorys_table(self):
        self.assertEqual(table_models(), list(MODELS), "section 2a of docs/S12_INVENTORY.md and MODELS differ")
        self.assertEqual(len(MODELS), 17)

    def test_every_model_has_its_rows_each_naming_its_source(self):
        rows = ledger()
        for model, ids in MODELS.items():
            for i in ids:
                self.assertTrue(i in rows, f"{model}: no ledger row {i} (docs/references.toml)")
                r = rows[i]
                self.assertIn(r["status"], ("checked", "owed"), i)
                self.assertGreater(len(r["reference"]), 30, f"{i}: names no source")
                self.assertTrue(r["what"] and r["where"], i)

    def test_a_checked_row_has_a_test_that_exists_and_serves_it(self):
        rows = ledger()
        for model, ids in MODELS.items():
            for i in ids:
                r = rows[i]
                if r["status"] != "checked":
                    continue
                fs = files(r)
                self.assertTrue(fs, f"{i}: checked by what?")
                for f in fs:
                    self.assertTrue((ROOT / f).is_file(), f"{i}: {f} does not exist")
                if i.startswith("env_"):
                    self.assertTrue(any(i in (ROOT / f).read_text(encoding="utf-8") for f in fs), f"{i}: none of its tests names the row")
                self.assertTrue(re.search(r"\d+\.\d+|published|IAGA|IAU|IERS|ICGEM|ERFA|SOFA", r["reference"]),
                                f"{i}: a checked row names a package and its version or a published source")

    def test_an_owed_row_says_why(self):
        rows = ledger()
        for model, ids in MODELS.items():
            for i in ids:
                r = rows[i]
                if r["status"] == "owed":
                    self.assertGreater(len(r.get("note", "")), 60, f"{i}: owed, and the reason is not given")
                    for f in files(r):
                        self.assertTrue((ROOT / f).is_file(), f"{i}: {f} does not exist")

    def test_a_remembered_value_is_marked(self):
        for i, r in ledger().items():
            text = " ".join(str(r.get(k, "")) for k in ("reference", "note"))
            if re.search(r"from memory", text):
                self.assertIn("from memory, unverified", text, f"{i}: a value from memory is marked 'from memory, unverified'")


if __name__ == "__main__":
    unittest.main()
