"""What the System workspace must show, worked out here from the tools' own output files and the design's case rows, and never from the
page's code (S8.8; tests/browser/system.test.mjs reads it). A line is { id, value, valueWord, limit, limitName, margin, verdict, source }:
value None means the page must say valueWord (by name); limit None means it must say "no limit stated" and name limitName.

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import pathlib
import sqlite3

ROOT = pathlib.Path(__file__).resolve().parents[1]
W = {"within": "within the limit", "over": "over the limit", "nolimit": "no limit stated", "reported": "reported, not judged", "notmeasured": "not measured",
     "notstated": "not stated", "incomplete": "incomplete", "undefined": "not defined", "certified": "certified", "notcertified": "not certified",
     "converged": "converged", "notconverged": "did not converge", "declared": "declared", "notolerance": "declared, tolerance not stated"}
REQ_UNIT = {"req.mass": "Kilogram", "req.pavg": "Watt", "req.ppk": "Watt", "req.vol": "Litre", "req.ape": "Degree", "req.ake": "Degree", "req.rpe": "Degree"}


def req(design, case, key):
    with sqlite3.connect(design) as c:
        r = c.execute("SELECT value, unit FROM design_case WHERE case_id = ? AND key = ?", (case, key)).fetchone()
    assert r is None or r[1] == REQ_UNIT[key], (key, r)
    return float(r[0]) if r and r[0] != "" else None


def judged(value, limit, direction="max"):
    if limit is None:
        return None, "nolimit"
    m = limit - value if direction == "max" else value - limit
    return m, "within" if m >= 0 else "over"


def L(id, value, limit, key=None, direction="max", missing="notmeasured", verdict=None, source=()):
    margin, v = (None, missing) if value is None else judged(value, limit, direction)
    return {"id": id, "value": value, "valueWord": W[missing], "limit": limit, "limitName": key, "margin": margin, "verdict": W[verdict or v], "source": list(source)}


def minof(axes, k):
    v = [a[k] for a in axes if isinstance(a.get(k), (int, float))]
    return min(v) if v else None


def scenarios_of(case, pb, mg):
    s = [e["scenario"] for e in pb if e["case"] == case]
    return s + [k for k in sorted(k for k, v in mg.items() if v["case"] == case) if k not in s]


def lines(design, case, scenario=None, root=ROOT):
    """The lines of the case; returns (scenarios, scenario, [line])."""
    root = pathlib.Path(root)
    store = root / "matlab_sils" / "store" / "pipeline" / case
    sel = json.loads((store / "selection.json").read_text())
    led = json.loads((store / "soft_oils.json").read_text())
    pb = json.loads((root / "results" / "pointing_budget.json").read_text())
    mg = json.loads((root / "results" / "MARGINS.json").read_text())
    R = lambda k: req(design, case, k)  # noqa: E731
    scen = scenarios_of(case, pb, mg)
    if scenario not in scen:
        scenario = scen[0]
    bud = sel["families"][sel["selected"]]["budget"]
    run = led["oils"]
    met = {m["id"]: m["value"] for m in run["metrics"]}
    t = run["oils"]
    sels = "selection.json"
    out = [L("mass", bud["mass_kg"], R("req.mass"), "req.mass", source=[sels, sel["selected"]]),
           L("power_avg", bud["power_W"], R("req.pavg"), "req.pavg", source=[sels]),
           L("volume", bud["volume_L"], R("req.vol"), "req.vol", source=[sels]),
           L("power_flown_avg", met["power_mean"], R("req.pavg"), "req.pavg", source=["soft_oils.json"]),
           L("power_flown_peak", met["power_peak"], R("req.ppk"), "req.ppk", source=["soft_oils.json"]),
           L("pt_oils_ape", met["ape_los_p9973"], R("req.ape"), "req.ape", source=["soft_oils.json"]),
           L("pt_oils_ake", met["ake_los_p9973"], R("req.ake"), "req.ake", source=["soft_oils.json"])]
    e = next((x for x in pb if x["case"] == case and x["scenario"] == scenario), None)
    if e is None:
        out.append(L("pt_none", None, None, source=["pointing_budget.json"]))
    else:
        assert R("req.ape") == e["req_ape_deg"], "the case and the budget agree on req.ape"
        src = ["pointing_budget.json", e["scenario"], e["product"]]
        tm = e["terms_deg"]
        out += [L("pt_gp_0", tm["gp_0"], R("req.ake"), "req.ake", missing="notstated", source=src), L("pt_gp_1", tm["gp_1"], None, "the requirement is on the sum", missing="notstated", source=src),
                L("pt_flown", e["flown_ape_deg"], e["req_ape_deg"], "req.ape", missing="notstated", source=src),
                L("pt_gp_2", tm["gp_2"], None, missing="notstated", source=src), L("pt_gp_3", tm["gp_3"], None, missing="notstated", source=src),
                L("pt_gp_4", tm["gp_4"], None, missing="notstated", source=src),
                L("pt_total", e["total_deg"], e["req_ape_deg"], "req.ape", missing="incomplete", source=src),
                L("pt_rpe", e["rpe"]["flown_rpe_deg"], R("req.rpe"), "req.rpe", missing="notstated", source=src)]
    m = mg.get(scenario)
    if m is None or m["case"] != case:
        out.append(L("mg_none", None, None, source=["MARGINS.json"]))
    else:
        for mode, x in m["modes"].items():
            sl = mode.replace(" ", "_")
            if "axes" in x:
                for k, f in (("dm", "dm_s"), ("pm", "pm_deg"), ("gml", "gm_low_db"), ("gmu", "gm_up_db"), ("mod", "modulus_margin")):
                    v = minof(x["axes"], f)
                    out.append(L(f"mg_{sl}_{k}", v, None, "reported", missing="undefined", verdict=None if v is None else "reported", source=["MARGINS.json", scenario, mode]))
            elif "floquet" in x:
                out.append(L(f"mg_{sl}_floquet", x["floquet"]["max_mu"], None, "reported", verdict="certified" if x["floquet"]["certified"] else "notcertified", source=["MARGINS.json", scenario]))
            else:
                out.append(L(f"mg_{sl}_none", None, None, missing="undefined", source=["MARGINS.json", scenario]))
    out += [L("fsw_cpu_mean", t["cpu_load_mean"], None, "no CPU requirement", source=["soft_oils.json"]),
            L("fsw_cpu_max", t["cpu_load_max"], None, "no CPU requirement", source=["soft_oils.json"]),
            L("fsw_deadline", t["worst_case_margin_s"], 0.0, direction="min", source=["soft_oils.json"]),
            L("fsw_overruns", t["overruns"], 0.0, source=["soft_oils.json"]),
            L("fsw_stack", None, None, source=["fsw_stack.py"]), L("fsw_flash", None, None, source=["link.ld"]), L("fsw_ram", None, None, source=["link.ld"]),
            L("design_loop", sel["iterations"], None, "iteration limit", verdict="converged" if sel["converged"] else "notconverged", source=[sels])]
    with sqlite3.connect(design) as c:
        loops = json.loads(dict(c.execute("SELECT key, value FROM meta"))["loops"])
    import re
    for lp in loops:
        tol = lp.get("tolerance")
        line = L("loop_%s_%s" % (re.sub(r"[^A-Za-z0-9_]+", "_", lp["block"]), re.sub(r"[^A-Za-z0-9_]+", "_", lp["id"])), None, None, missing="notstated",
                 verdict="notolerance" if tol in (None, "") else "declared", source=[lp["block"]])
        line["valueWord"] = "declared"
        out.append(line)
    return scen, scenario, out
