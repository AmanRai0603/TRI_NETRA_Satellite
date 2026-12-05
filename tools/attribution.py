#!/usr/bin/env python3
"""The failing runs of the Monte Carlo campaigns, attributed (S13.10: docs/S13_INVENTORY.md S1).

    python3 tools/attribution.py [CAMPAIGN ...] [--jobs N] [--runs K,K,..] [--no-control]
        -> results/attribution.json and results/ATTRIBUTION.md (written after every batch of runs)

A campaign's failing runs are read from its stored summary (matlab_sils/store/results_engine/campaigns/<id>/summary.json:
a run that failed a judged requirement, or failed to fly). Each is flown again on this engine as drawn, then once with each
dispersion at nominal (engine_campaigns.draw with `reset`: that dispersion's settings dropped, the run's stream and every
other draw unmoved), then with every dispersion at nominal. The named driver of a requirement the run fails is the
dispersion whose reset makes it pass (several may); none doing so is 'no single driver' (the dispersions act together);
a requirement the run fails with every dispersion at nominal too is 'fails at nominal' (the design's, not a dispersion's).
A requirement the campaign's nominal run (every dispersion at nominal, run 1's stream) already fails is reported once for
the campaign and not attributed run by run. A run the store says failed that passes on this engine is reported as such.

A seeded control run is attributed first (--no-control skips it): mc_slew_cmg's run 1, which passes, with its residual
dipole forced to 2.6 A m^2 (1.5 A m^2 on each axis, 170 times the case's): the attribution must name the residual dipole.

Verdicts are the runs', reported, never tuned. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import concurrent.futures as cf
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

from common import ROOT, write_text
import engine_campaigns as E
from engine_base import BIN, ENG

CAMP = ROOT / "matlab_sils" / "data" / "campaigns"
OUT = ROOT / "results"
WORK = ROOT / "build" / "attribution"
CONTROL = ("mc_slew_cmg", 1, {"residual_dipole": ["engine.m_res=[1.5,1.5,1.5]"]})
NOMINAL = "*"


def judged(metrics):
    """{metric id: (value, pass)} of the metrics a run judges against a requirement."""
    return {m["id"]: (m.get("value"), m.get("pass")) for m in metrics or [] if m.get("pass") is not None}


def attribute(full, resets, nominal, failed=None):
    """The attribution of one run. full: the run's metrics as drawn; resets: {kind: the metrics with that dispersion at
    nominal}; nominal: the metrics with every dispersion at nominal; failed: the metric ids the store says the run failed.
    Returns {metric: {value, verdict, drivers, reset_values}} for each requirement the run fails (and each the store says it
    failed): 'driver' (the dispersions whose reset makes it pass), 'no single driver', 'fails at nominal' or 'passes on this
    engine'. A run that did not fly gives no metrics: each of its requirements is failed, with no value."""
    fj, nj = judged(full), judged(nominal)
    rj = {kind: judged(m) for kind, m in resets.items()}
    ids = [i for i, (v, p) in fj.items() if p == 0] + [i for i in failed or [] if i not in fj or fj[i][1] != 0]
    out = {}
    for i in dict.fromkeys(ids):
        v, p = fj.get(i, (None, 0 if not full else None))
        row = {"value": v, "reset_values": {kind: r.get(i, (None, None))[0] for kind, r in rj.items()},
               "nominal_value": nj.get(i, (None, None))[0]}
        if p == 1:
            row.update(verdict="passes on this engine", drivers=[])
        else:
            row["drivers"] = [kind for kind, r in rj.items() if r.get(i, (None, 0))[1] == 1]
            if nj.get(i, (None, 0))[1] == 0:
                row["verdict"] = "fails at nominal"
            else:
                row["verdict"] = "driver" if row["drivers"] else "no single driver"
        out[i] = row
    return out


def plan(C, k, force=None):
    """The flights that attribute run k: (label, settings) as drawn, each dispersion at nominal, every one at nominal."""
    kinds = [s["kind"] for s in E.dispersion_list(C)]
    return [("full", E.draw(C, k, force=force)[0])] + [(kind, E.draw(C, k, reset=kind, force=force)[0]) for kind in kinds] \
        + [(NOMINAL, E.draw(C, k, reset=NOMINAL, force=force)[0])]


def assemble(flights, failed=None):
    """attribute() from {label: metrics} of one run's flights."""
    resets = {lab: m for lab, m in flights.items() if lab not in ("full", NOMINAL)}
    return attribute(flights["full"], resets, flights[NOMINAL], failed)


def attribute_run(C, k, fly, force=None, failed=None):
    """Attribute run k of campaign C, flying it with fly(settings, k, label) -> metrics (a list of {id, value, pass})."""
    flights = {lab: fly(s, k, lab) for lab, s in plan(C, k, force)}
    return {"k": k, "flown": len(flights), "metrics": assemble(flights, failed)}


def run_one(C, k, sets, out):
    """Fly one run of campaign C on the engine (its stream seed + 7919 k); its metrics, or [] when it did not fly. The run's
    folder keeps its manifest only."""
    cmd = [str(BIN), "run", C["scenario"], "--case", str(ROOT / "matlab_sils" / "cases" / f"{C['case']}.csv"),
           "--seed", str(C["seed"] + 7919 * k), "--fsw", "c", "--out", str(out), "--quiet"]
    for s in sets:
        cmd += ["--set", s]
    p = subprocess.run(cmd, capture_output=True, text=True)
    (out / "channels.csv").unlink(missing_ok=True)
    f = out / "manifest.json"
    if p.returncode or not f.exists():
        return []
    m = json.loads(f.read_text())["metrics"]
    return m if isinstance(m, list) else [m]


def engine_flight(C, work):
    """fly(settings, k, label) on the engine, each flight in its own folder under work."""
    def fly(sets, k, label):
        return run_one(C, k, sets, Path(work) / f"run_{k:04d}" / label.replace("*", "nominal"))
    return fly


def failing_runs(S):
    """{k: [metric ids failed]} of a stored campaign summary: a judged metric with pass 0, or a run that did not fly."""
    out = {}
    for r in S["per_run"]:
        bad = [m["id"] for m in r.get("metrics", []) if m.get("pass") == 0]
        if r.get("failed") or bad:
            out[r["k"]] = bad
    return out


def campaign(cid, jobs, only=None, sink=None):
    """Attribute the failing runs of one stored Monte Carlo campaign; sink(partial result) after every batch."""
    C = json.loads((CAMP / f"{cid}.json").read_text())
    S = json.loads((ENG / "campaigns" / cid / "summary.json").read_text())
    work = WORK / cid
    shutil.rmtree(work, ignore_errors=True)
    fly = engine_flight(C, work)
    t0 = time.time()
    nominal = judged(fly(E.draw(C, 1, reset=NOMINAL)[0], 1, "campaign_nominal"))
    at_nominal = sorted(i for i, (v, p) in nominal.items() if p == 0)
    fr = failing_runs(S)
    todo = {k: ids for k, ids in fr.items() if (only is None or k in only) and (not ids or any(i not in at_nominal for i in ids))}
    res = {"campaign": cid, "scenario": C["scenario"], "case": C["case"], "seed": C["seed"], "runs": len(S["per_run"]),
           "dispersions": [s["kind"] for s in E.dispersion_list(C)],
           "claims": [{k: s.get(k) for k in ("id", "req", "level", "pass_rate", "reliability_shown", "claim_met")} for s in S["stats"] if s.get("req") is not None],
           "nominal": {i: {"value": v, "pass": p} for i, (v, p) in nominal.items()}, "fails_at_nominal": at_nominal,
           "failing_runs": len(fr), "not_attributed": {"fails at nominal only": len([k for k in fr if (only is None or k in only) and k not in todo])},
           "attributed": [], "wall_s": 0.0, "complete": False}
    keys = sorted(todo)
    batch = max(1, 20 * jobs // (len(res["dispersions"]) + 2))         # runs a batch: the results are written after each
    for b0 in range(0, len(keys), batch):
        ks = keys[b0:b0 + batch]
        jobs_ = [(k, lab, s) for k in ks for lab, s in plan(C, k)]
        flights = {k: {} for k in ks}
        with cf.ThreadPoolExecutor(jobs) as ex:
            for (k, lab, _s), m in zip(jobs_, ex.map(lambda j: fly(j[2], j[0], j[1]), jobs_)):
                flights[k][lab] = m
        for k in ks:
            a = assemble(flights[k], todo[k])
            for i in at_nominal:
                if i in a:
                    a[i]["verdict"] = "fails at nominal"
            res["attributed"].append({"k": k, "draws": next((r.get("draws") for r in S["per_run"] if r["k"] == k), None), "metrics": a})
        shutil.rmtree(work, ignore_errors=True)
        res["wall_s"] = time.time() - t0
        if sink:
            sink(res)
        print(f"  {cid}: {min(b0 + batch, len(keys))}/{len(keys)} failing runs attributed, {time.time() - t0:.0f} s")
    res["complete"] = True
    res["wall_s"] = time.time() - t0
    if sink:
        sink(res)
    return res


def control(jobs):
    """The seeded control run: mc_slew_cmg run 1 with its residual dipole forced; the attribution must name it."""
    cid, k, force = CONTROL
    C = json.loads((CAMP / f"{cid}.json").read_text())
    work = WORK / "control"
    shutil.rmtree(work, ignore_errors=True)
    a = attribute_run(C, k, engine_flight(C, work), force=force)
    shutil.rmtree(work, ignore_errors=True)
    named = all(m["verdict"] == "driver" and m["drivers"] == ["residual_dipole"] for m in a["metrics"].values()) and bool(a["metrics"])
    return {"campaign": cid, "k": k, "forced": force, "metrics": a["metrics"], "named_its_cause": named}


def tally(res):
    """{metric: {'driver: <kind>': runs, 'no single driver': runs, ...}} over a campaign's attributed runs."""
    out = {}
    for r in res["attributed"]:
        for i, a in r["metrics"].items():
            t = out.setdefault(i, {})
            if a["verdict"] == "driver":
                for kind in a["drivers"]:
                    t[f"driver: {kind}"] = t.get(f"driver: {kind}", 0) + 1
                if len(a["drivers"]) > 1:
                    t["several drivers"] = t.get("several drivers", 0) + 1
            t[a["verdict"]] = t.get(a["verdict"], 0) + 1
    return out


def report(doc):
    fmt = lambda x: "—" if x is None else (f"{x:.4g}" if isinstance(x, (int, float)) else str(x))
    L = ["# The failing runs of the Monte Carlo campaigns, attributed (S13.10, S1)", "",
         "Owner: Agastya. `tools/attribution.py` flies each failing run of a stored Monte Carlo campaign again on this engine as drawn,",
         "then once with each dispersion at nominal (its settings dropped, the run's stream and every other draw unmoved), then with",
         "every dispersion at nominal. The named driver of a requirement the run fails is the dispersion whose reset makes it pass;",
         "'no single driver' when no single reset does (the dispersions act together); 'fails at nominal' when the run with every",
         "dispersion at nominal fails it too. A requirement the campaign's nominal run fails is reported once and not attributed",
         "run by run. The failing runs are the stored summary's; the engine is today's, so a run may now pass ('passes on this",
         "engine'), and a run that passed in the store and fails today is not here (S13.14's re-fly, then this tool again).",
         "Verdicts are the runs', reported, never tuned.", ""]
    c = doc.get("control")
    if c:
        L += ["## The seeded control run", "",
              f"{c['campaign']} run {c['k']}, which passes as drawn, with " + "; ".join(f"{k} forced ({', '.join(v)})" for k, v in c["forced"].items())
              + f": the attribution {'names' if c['named_its_cause'] else 'does NOT name'} its forced cause.", "",
              "| metric | value forced | verdict | drivers | value with the residual dipole at nominal |", "|---|---:|---|---|---:|"]
        for i, a in c["metrics"].items():
            L.append(f"| {i} | {fmt(a['value'])} | {a['verdict']} | {', '.join(a['drivers']) or '—'} | {fmt(a['reset_values'].get('residual_dipole'))} |")
        L.append("")
    for res in doc["campaigns"]:
        L += [f"## {res['campaign']} — {res['scenario']} on {res['case']} ({res['runs']} runs, seed {res['seed']})"
              + ("" if res["complete"] else " — INCOMPLETE"), ""]
        for s in res["claims"]:
            if s.get("level"):
                L.append(f"- {s['id']} (req {fmt(s['req'])}): {100 * (s['pass_rate'] or 0):.2f} % of runs pass; shown at the campaign's confidence: "
                         f"R >= {fmt(s.get('reliability_shown'))} against {s['level']:g}: claim {'met' if s.get('claim_met') else 'not met'}.")
        L += ["", "Nominal run (every dispersion at nominal, run 1's stream): " + ", ".join(
            f"{i} {fmt(v['value'])} ({'pass' if v['pass'] else 'fail'})" for i, v in res["nominal"].items()) + ".", ""]
        if res["fails_at_nominal"]:
            L += [f"Fails at nominal, so not attributed run by run: {', '.join(res['fails_at_nominal'])}.", ""]
        L += [f"Failing runs in the store: {res['failing_runs']}; attributed: {len(res['attributed'])}"
              + (f"; failing only requirements the nominal run fails: {res['not_attributed']['fails at nominal only']}" if res['not_attributed']['fails at nominal only'] else "")
              + f" ({res['wall_s']:.0f} s wall).", ""]
        t = tally(res)
        if t:
            L += ["| metric | outcome | runs |", "|---|---|---:|"]
            for i, row in t.items():
                for what, n in sorted(row.items(), key=lambda z: (-z[1], z[0])):
                    L.append(f"| {i} | {what} | {n} |")
            L.append("")
    return "\n".join(L) + "\n"


def write(doc):
    write_text(OUT / "attribution.json", json.dumps(doc, indent=1))
    write_text(OUT / "ATTRIBUTION.md", report(doc))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--runs", help="only these run numbers (a check of the tool)")
    ap.add_argument("--no-control", action="store_true")
    ap.add_argument("--dry-run", action="store_true", help="say what the tool would do, and do nothing")
    a = ap.parse_args()
    if a.dry_run:
        import trinetra
        trinetra.dry_run("attribution.py", "attribution")
    if not BIN.exists():
        sys.exit("engine not built: python3 tools/engine.py build")
    ids = a.ids or sorted(p.parent.name for p in (ENG / "campaigns").glob("mc_*/summary.json"))
    only = {int(x) for x in a.runs.split(",")} if a.runs else None
    prev = json.loads((OUT / "attribution.json").read_text()) if (OUT / "attribution.json").exists() else {}
    doc = {"schema": "adcs-attribution/1", "owner": "Agastya", "control": prev.get("control"),
           "campaigns": [r for r in prev.get("campaigns", []) if r["campaign"] not in ids]}
    if not a.no_control:
        doc["control"] = control(a.jobs)
        print(f"control: {'named' if doc['control']['named_its_cause'] else 'NOT named'}")
        write(doc)
    for cid in ids:
        S = json.loads((ENG / "campaigns" / cid / "summary.json").read_text())
        if S.get("type", "montecarlo") != "montecarlo":
            continue
        base = [r for r in doc["campaigns"] if r["campaign"] != cid]

        def sink(res, base=base):
            doc["campaigns"] = sorted(base + [res], key=lambda r: r["campaign"])
            write(doc)
        campaign(cid, a.jobs, only, sink)
    print("wrote results/attribution.json and results/ATTRIBUTION.md")


if __name__ == "__main__":
    main()
