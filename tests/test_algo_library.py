"""The algorithm library and its compare (docs/PLAN_3_0.md B3, design/js/algo_library.js), under Node, on the regression design's
own registry, scenarios, products and trades (read here with sqlite, never by the module under test):

- one row per algorithm of the registry, ordered by the schema's slots; whether the engine flies it is said only when the installed
  app says (flown), and is "not known" from a page; where it is used: the scenarios naming it, the products listing it, the trades
  comparing it;
- the detumble slot's trade is trade_detumble_ais on detumble_ais, and its candidates are the B-dot laws the engine flies (owner
  decision, B3: the four the engine flies);
- a compare is ranked by the trade's objective, then its tie-break; a run without the objective's metric comes last, unranked.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import contextlib
import json
import pathlib
import shutil
import sqlite3
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
REGRESSION = ROOT / "tests" / "regression" / "design.tndb"
NODE = shutil.which("node")

SCRIPT = r"""
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const [root, asksFile] = process.argv.slice(2);
const M = await import(pathToFileURL(root + "/design/js/algo_library.js").href);
const out = JSON.parse(readFileSync(asksFile, "utf8")).map((a) => a.op === "library" ? M.library(a.algs, a.scens, a.products, a.trades, a.flown, a.slots)
  : a.op === "trade" ? M.tradeFor(a.trades, a.slot, a.scenario) : M.rank(a.rows, a.objective, a.tie));
process.stdout.write(JSON.stringify(out));
"""

# the engine's flown algorithms (engine/crates/adcs-sim/src/config.rs FLOWN), as the installed app's /v1/scenario/flown gives them
FLOWN_DETUMBLE = ["bdot_gyro", "bdot_mag", "bdot_bangbang", "genbdot_l1"]


def inputs(kind):
    with contextlib.closing(sqlite3.connect(REGRESSION)) as c:
        rows = c.execute("SELECT path, body FROM engine_input WHERE path LIKE ? ORDER BY path", (f"data/{kind}/%.json",)).fetchall()
    return [{"id": p[len(f"data/{kind}/"):-5], **json.loads(b)} for p, b in rows]


def slots():
    with contextlib.closing(sqlite3.connect(REGRESSION)) as c:
        return json.loads(c.execute("SELECT body FROM engine_input WHERE path = 'data/scenario_schema.json'").fetchone()[0])["algorithm_slots"]


@unittest.skipUnless(NODE, "Node.js is needed")
class AlgoLibrary(unittest.TestCase):
    def ask(self, *asks):
        with tempfile.TemporaryDirectory() as d:
            f = pathlib.Path(d) / "asks.json"     # the registry is too long for a command line
            f.write_text(json.dumps(list(asks)))
            r = subprocess.run([NODE, "--input-type=module", "-", str(ROOT), str(f)], input=SCRIPT, capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def test_every_algorithm_with_where_it_is_used(self):
        algs, scens, products, trades = inputs("algorithms"), inputs("scenarios"), inputs("products"), inputs("trades")
        app, page = self.ask({"op": "library", "algs": algs, "scens": scens, "products": products, "trades": trades,
                              "flown": {"detumble": FLOWN_DETUMBLE}, "slots": slots()},
                             {"op": "library", "algs": algs, "scens": scens, "products": products, "trades": trades, "flown": None, "slots": slots()})
        self.assertEqual(sorted(r["id"] for r in app), sorted(a["id"] for a in algs), "every algorithm once")
        order = slots()
        at = [order.index(r["slot"]) if r["slot"] in order else len(order) for r in app]
        self.assertEqual(at, sorted(at), "by the schema's slots")
        row = {r["id"]: r for r in app}
        self.assertTrue(row["bdot_mag"]["flown"] and row["bdot"]["flown"] is False, "flown as the app says")
        self.assertTrue(all(r["flown"] is None for r in page), "from a page: not known")
        named = sorted(s["id"] for s in scens if (s.get("fsw") or {}).get("algorithms", {}).get("detumble") == "bdot_bangbang")
        self.assertEqual(row["bdot_bangbang"]["scenarios"], named)
        self.assertIn("detumble_ais_bangbang", named)
        self.assertEqual(row["bdot_bangbang"]["trades"], ["trade_detumble_ais"])
        self.assertEqual(row["bdot"]["products"], sorted(p["id"] for p in products if "bdot" in p.get("algorithms", [])))
        self.assertEqual(row["bdot_mag"]["needs"], ["coils", "magnetometer"])

    def test_the_detumble_trade_compares_the_laws_the_engine_flies_and_ranks_by_its_objective(self):
        trades = inputs("trades")
        t, none = self.ask({"op": "trade", "trades": trades, "slot": "detumble", "scenario": None},
                           {"op": "trade", "trades": trades, "slot": "thrusters", "scenario": "detumble_ais"})
        self.assertEqual((t["id"], t["scenario"]), ("trade_detumble_ais", "detumble_ais"))
        self.assertEqual(sorted(c["algorithms"]["detumble"] for c in t["candidates"]), sorted(FLOWN_DETUMBLE))
        self.assertIsNone(none)
        rows = [{"id": "a", "metrics": {"detumble_time": 900, "power_mean": 2}}, {"id": "b", "metrics": {"detumble_time": 600, "power_mean": 3}},
                {"id": "c", "metrics": {"detumble_time": 600, "power_mean": 1}}, {"id": "d", "metrics": {"power_mean": 0.1}}]
        r, plain = self.ask({"op": "rank", "rows": rows, "objective": t["objective"], "tie": t["tie_break"]},
                            {"op": "rank", "rows": rows, "objective": None, "tie": None})
        self.assertEqual(r["order"], ["c", "b", "a", "d"])
        self.assertEqual((r["best"], r["unranked"]), ("c", ["d"]))
        self.assertEqual(plain, {"order": ["a", "b", "c", "d"], "ranked": False})


if __name__ == "__main__":
    unittest.main()
