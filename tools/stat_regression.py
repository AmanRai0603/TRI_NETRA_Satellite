#!/usr/bin/env python3
"""Statistical regression and convergence of the Monte Carlo campaigns (S13.10: docs/S13_INVENTORY.md TS10;
docs/TEST_STRATEGY.md TS10).

    python3 tools/stat_regression.py baseline        persist every stored Monte Carlo campaign's per-run values of each
                                                     judged metric, its quantiles and Clopper-Pearson bounds
                                                     -> results/stat_baseline.json (its `declared` moves kept)
    python3 tools/stat_regression.py check           the stored campaigns against the baseline: a metric whose
                                                     distribution moved (KS or Anderson-Darling p below the stated
                                                     level) fails unless declared; writes nothing (tools/check_all.py)
    python3 tools/stat_regression.py reduced [ID ..] [--runs N] [--jobs J]
                                                     the nightly reduced Monte Carlo: the first N runs of each Monte
                                                     Carlo campaign (its own seed, so the baseline's first N draws) flown
                                                     on this engine and compared with the baseline; exit 1 on a move
    python3 tools/stat_regression.py convergence     the running 99.73rd percentile of each claimed metric's per-run
                                                     values against the bootstrap interval of the percentile
        reduced and convergence write results/stat_regression.json and results/STAT_REGRESSION.md

Every statistic is the design's (vv_statistical_regression, module statreg; kpistats' Clopper-Pearson bounds), asked through
the engine (adcs design call); the level (vv_param_regression_alpha) and the reduced size (vv_param_reduced_runs) are stated
parameters of the design. A move is declared by a line in the baseline's `declared` ({"campaign/metric": why}), by hand,
with its reason. Verdicts are reported, never tuned. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import concurrent.futures as cf
import json
import math
import shutil
import sys
import time

from common import ROOT, write_text
from design_call import Buf, call, take

MS = ROOT / "matlab_sils"
STATED = MS / "data" / "stated.json"
CAMP = MS / "data" / "campaigns"
SCEN = MS / "data" / "scenarios"
STORE = MS / "store" / "results_engine" / "campaigns"
BASELINE = ROOT / "results" / "stat_baseline.json"
OUT = ROOT / "results"
WORK = ROOT / "build" / "stat_regression"
NODES = {"alpha": "vv_param_regression_alpha", "reduced_runs": "vv_param_reduced_runs"}
CHECKPOINTS = (24, 100, 370, 1109)


def stated():
    """The regression's level and the reduced Monte Carlo's size, as the design states them; refused by name when not."""
    v = json.loads(STATED.read_text())["value"]
    a, n = v.get(NODES["alpha"]), v.get(NODES["reduced_runs"])
    if not isinstance(a, (int, float)) or not 0 < a < 1:
        raise SystemExit(f"stat_regression: the design states no {NODES['alpha']} (a level between 0 and 1), so none is assumed")
    if not isinstance(n, (int, float)) or n != int(n) or n < 2:
        raise SystemExit(f"stat_regression: the design states no {NODES['reduced_runs']} (a whole number from 2), so none is assumed")
    return {"alpha": float(a), "reduced_runs": int(n)}


def fl(x):
    return [float(v) if isinstance(v, (int, float)) else float("nan") for v in x]


# ------------------------------------------------------------------------------------------- the design's statistics
def ks(a, b):
    """The two-sample Kolmogorov-Smirnov test of the finite values (statreg::sr_ks_2samp): n1, n2, d and its exact p."""
    a, b = fl(a), fl(b)
    o = take(call("statreg::sr_ks_2samp", Buf(a), Buf(b), Buf([0.0] * (2 * (len(b) + 1)))), 1, 1, 1, 1, "buf", "buf", "buf")
    return {"n1": int(o[0]), "n2": int(o[1]), "d": o[2], "p": o[3]}


def ad(a, b):
    """The two-sample Anderson-Darling test (statreg::sr_ad_2samp): A2akN, its standardised t and significance p, capped
    1 when p is the table's 0.25 (the true p larger) and 2 when it is 0.001 (smaller)."""
    a, b = fl(a), fl(b)
    o = take(call("statreg::sr_ad_2samp", Buf(a), Buf(b)), 1, 1, 1, 1, 1, 1, "buf", "buf")
    return {"n1": int(o[0]), "n2": int(o[1]), "a2": o[2], "t": o[3], "p": o[4], "capped": int(o[5])}


def interval(x, q, sense_min, g):
    """The statistic at q in the requirement's sense and the percentile interval of its exact bootstrap distribution at the
    confidence g (statreg::sr_quantile_interval)."""
    x = fl(x)
    o = take(call("statreg::sr_quantile_interval", Buf(x), q, bool(sense_min), g, Buf([0.0] * len(x))), 1, 1, 1, 1, 1, "buf", "buf")
    return {"n": int(o[0]), "rank": int(o[1]), "value": o[2], "lo": o[3], "hi": o[4]}


def running(x, q, sense_min):
    """The running statistic of the finite values (statreg::sr_running)."""
    x = fl(x)
    o = take(call("statreg::sr_running", Buf(x), q, bool(sense_min), Buf([0.0] * len(x)), Buf([0.0] * len(x))), 1, "buf", "buf", "buf")
    m = int(o[0])
    if m < 0:
        raise SystemExit("stat_regression: the running statistic was refused (a buffer too short)")
    return o[2][:m]


def settled(run, lo, hi):
    """From which count every running value lies within [lo, hi] (statreg::sr_settled); 0 when the last does not."""
    return int(call("statreg::sr_settled", Buf(fl(run)), len(run), lo, hi)[0])


# ------------------------------------------------------------------------------------------------------ the baseline
def senses(S):
    """{metric id: whether its requirement is a lower limit} from the campaign's scenario (sense 'min')."""
    f = SCEN / f"{S.get('scenario', '')}.json"
    if not S.get("scenario") or not f.exists():
        return {}
    return {m["id"]: m.get("sense") == "min" for m in json.loads(f.read_text()).get("metrics", [])}


def judged_rows(S):
    """The stats rows of a campaign summary that are judged against a requirement and carry values."""
    return [s for s in S["stats"] if s.get("req") is not None and s.get("values")]


def baseline_of(S):
    """A campaign's persisted baseline: for each judged metric its per-run values, the 50th, 95th and 99.73rd percentiles of
    them in the requirement's sense, the runs that pass it and the Clopper-Pearson bounds at the campaign's confidence
    (kpistats' kpi_cp_lower and kpi_cp_upper)."""
    sm = senses(S)
    g = S.get("confidence") or (S.get("claim") or {}).get("confidence") or 0.95
    out = {"campaign": S["id"], "seed": S.get("seed"), "runs": len(S.get("per_run", [])), "confidence": g, "metrics": {}}
    for s in judged_rows(S):
        vals = [v for v in fl(s["values"]) if math.isfinite(v)]
        smin = sm.get(s["id"], False)
        verd = [next((m.get("pass") for m in r.get("metrics", []) if m["id"] == s["id"]), None) for r in S.get("per_run", [])]
        verd = [0 if (r.get("failed")) else v for r, v in zip(S.get("per_run", []), verd)]
        judged = [v for v in verd if v is not None]
        n, k = len(judged), int(sum(judged))
        row = {"n": len(vals), "values": vals, "sense_min": smin, "level": s.get("level"), "runs_judged": n, "runs_pass": k}
        for key, q in (("p50", 0.5), ("p95", 0.95), ("p9973", 0.9973)):
            row[key] = interval(vals, q, smin, g)["value"] if vals else None
        row["cp_lower"] = call("kpistats::kpi_cp_lower", n, k, g)[0] if n else None
        row["cp_upper"] = call("kpistats::kpi_cp_upper", n, k, g)[0] if n else None
        out["metrics"][s["id"]] = row
    return out


def compare(base, S, alpha):
    """Each judged metric of a campaign summary against its baseline: KS and Anderson-Darling; 'moved' when either p is below
    alpha, 'declared' when that move is declared in the baseline ({"campaign/metric": why}), else 'same'."""
    rows = []
    declared = base.get("declared") or {}
    cur = {s["id"]: s for s in judged_rows(S)}
    for mid, b in base["metrics"].items():
        if mid not in cur:
            rows.append({"campaign": base["campaign"], "metric": mid, "status": "missing", "why": "the campaign no longer reports it"})
            continue
        now = [v for v in fl(cur[mid]["values"]) if math.isfinite(v)]
        k, a = ks(b["values"], now), ad(b["values"], now)
        moved = (isinstance(k["p"], float) and k["p"] < alpha) or (isinstance(a["p"], float) and a["p"] < alpha)
        key = f"{base['campaign']}/{mid}"
        rows.append({"campaign": base["campaign"], "metric": mid, "n_base": b["n"], "n_now": len(now), "ks_d": k["d"], "ks_p": k["p"],
                     "ad_t": a["t"], "ad_p": a["p"], "ad_capped": a["capped"],
                     "status": ("declared" if key in declared else "moved") if moved else "same",
                     **({"why": declared[key]} if moved and key in declared else {})})
    return rows


def stored():
    """The stored Monte Carlo campaigns' summaries, by id."""
    out = {}
    for f in sorted(STORE.glob("*/summary.json")):
        S = json.loads(f.read_text())
        if S.get("type", "montecarlo") == "montecarlo":
            out[S["id"]] = S
    return out


def cmd_baseline(a):
    old = json.loads(BASELINE.read_text()) if BASELINE.exists() else {}
    doc = {"schema": "adcs-stat-baseline/1", "owner": "Agastya",
           "what": "each Monte Carlo campaign's per-run values of every judged metric as stored when the baseline was taken, with "
                   "their percentiles and Clopper-Pearson bounds (tools/stat_regression.py baseline)",
           "declared": old.get("declared", {}), "campaigns": {cid: baseline_of(S) for cid, S in stored().items()}}
    write_text(BASELINE, json.dumps(doc, indent=1))
    print(f"wrote {BASELINE.relative_to(ROOT)}: {len(doc['campaigns'])} campaigns")


def load_baseline():
    if not BASELINE.exists():
        raise SystemExit("stat_regression: no persisted baseline (results/stat_baseline.json): take one with `baseline`")
    B = json.loads(BASELINE.read_text())
    for cid, b in B["campaigns"].items():
        b["declared"] = B.get("declared", {})
    return B


def cmd_check(a):
    alpha = stated()["alpha"]
    B = load_baseline()
    cur = stored()
    bad = []
    for cid, b in B["campaigns"].items():
        if cid not in cur:
            bad.append(f"{cid}: in the baseline, not in the store")
            continue
        for r in compare(b, cur[cid], alpha):
            line = f"{cid}/{r['metric']}: {r['status']}" + (f" (KS p {r['ks_p']:.3g}, AD p {r['ad_p']:.3g})" if "ks_p" in r else "")
            print(f"  {line}")
            if r["status"] in ("moved", "missing"):
                bad.append(line)
    for cid in cur:
        if cid not in B["campaigns"]:
            bad.append(f"{cid}: a stored campaign with no baseline")
    if bad:
        print(f"stat_regression: {len(bad)} distribution(s) moved from the baseline at p < {alpha:g} and not declared:\n  " + "\n  ".join(bad))
        return 1
    print(f"stat_regression: every stored Monte Carlo campaign agrees with its baseline at p >= {alpha:g} (or the move is declared)")
    return 0


# ---------------------------------------------------------------------------------------------- reduced Monte Carlo
def fly_reduced(cid, n, jobs):
    """The first n runs of a Monte Carlo campaign, flown on this engine (engine_campaigns' draws and streams), summarised."""
    import engine_campaigns as E
    C = json.loads((CAMP / f"{cid}.json").read_text())
    base = WORK / cid
    shutil.rmtree(base, ignore_errors=True)
    jobs_ = []
    draws = {}
    for k in range(1, n + 1):
        sets, d = E.draw(C, k)
        draws[k] = d
        jobs_.append((cid, C["scenario"], C["case"], C["seed"] + 7919 * k, k, sets, base / f"run_{k:04d}", "c"))
    errors = {}
    with cf.ProcessPoolExecutor(jobs) as ex:
        for k, rc, txt in ex.map(E.camp_job, jobs_):
            if rc:
                errors[k] = txt.splitlines()[-1] if txt else f"exit status {rc}"
    runs = []
    for k in range(1, n + 1):
        f = base / f"run_{k:04d}" / "manifest.json"
        if k in errors or not f.exists():
            runs.append({"k": k, "failed": True, "metrics": [], "draws": draws[k]})
            continue
        m = json.loads(f.read_text())["metrics"]
        runs.append({"k": k, "metrics": m if isinstance(m, list) else [m], "draws": draws[k]})
    shutil.rmtree(base, ignore_errors=True)
    return {"id": cid, "scenario": C["scenario"], "type": "montecarlo", "seed": C["seed"], "confidence": C.get("confidence"),
            "stats": E.summarise(runs, levels=E.levels_of(C), confidence=C.get("confidence")), "per_run": runs}


def write_results(part, rows):
    f = OUT / "stat_regression.json"
    doc = json.loads(f.read_text()) if f.exists() else {"schema": "adcs-stat-regression/1", "owner": "Agastya"}
    doc[part] = rows
    write_text(f, json.dumps(doc, indent=1))
    write_text(OUT / "STAT_REGRESSION.md", report(doc))


def cmd_reduced(a):
    st = stated()
    n = a.runs or st["reduced_runs"]
    B = load_baseline()
    ids = a.ids or sorted(B["campaigns"])
    out = {"runs": n, "alpha": st["alpha"], "campaigns": {}, "complete": False}
    moved = 0
    for cid in ids:
        t0 = time.time()
        S = fly_reduced(cid, n, a.jobs)
        rows = compare(B["campaigns"][cid], S, st["alpha"])
        out["campaigns"][cid] = {"wall_s": time.time() - t0, "failed_to_fly": sum(1 for r in S["per_run"] if r.get("failed")), "rows": rows}
        moved += sum(1 for r in rows if r["status"] in ("moved", "missing"))
        write_results("reduced", out)
        print(f"  {cid}: {n} runs in {time.time() - t0:.0f} s; " + ", ".join(f"{r['metric']} {r['status']}" for r in rows))
    out["complete"] = True
    write_results("reduced", out)
    return 1 if moved else 0


# ------------------------------------------------------------------------------------------------------ convergence
def cmd_convergence(a):
    rows = []
    for cid, S in stored().items():
        sm = senses(S)
        g = S.get("confidence") or (S.get("claim") or {}).get("confidence") or 0.95
        for s in judged_rows(S):
            q = s.get("level")
            if not q:
                continue
            vals = [v for v in fl(s["values"]) if math.isfinite(v)]
            if not vals:
                continue
            iv = interval(vals, q, sm.get(s["id"], False), g)
            run = running(vals, q, sm.get(s["id"], False))
            st = settled(run, iv["lo"], iv["hi"])
            rows.append({"campaign": cid, "metric": s["id"], "req": s["req"], "level": q, "confidence": g, "n": iv["n"],
                         "no_value": len(s["values"]) - len(vals), "rank": iv["rank"], "value": iv["value"], "lo": iv["lo"], "hi": iv["hi"],
                         "settled_from": st, "running": {str(c): run[c - 1] for c in CHECKPOINTS if c <= len(run)}})
            print(f"  {cid}/{s['id']}: p{100 * q:g} = {iv['value']:.4g} in [{iv['lo']:.4g}, {iv['hi']:.4g}], inside from n = {st}")
    write_results("convergence", rows)
    return 0


def report(doc):
    fmt = lambda x: "—" if x is None else (f"{x:.4g}" if isinstance(x, (int, float)) else str(x))
    L = ["# Statistical regression and convergence of the Monte Carlo campaigns (S13.10, TS10)", "",
         "Owner: Agastya. `tools/stat_regression.py`. Every statistic is the design's (vv_statistical_regression, module statreg):",
         "the two-sample Kolmogorov-Smirnov test with its exact p, the Anderson-Darling test of Scholz and Stephens (1987) with its",
         "interpolated significance (held to 0.25 above and 0.001 below their table), and the exact bootstrap interval of a percentile",
         "(Efron 1979). The level (vv_param_regression_alpha) and the reduced size (vv_param_reduced_runs) are stated parameters.",
         "Verdicts are reported, never tuned.", ""]
    r = doc.get("reduced")
    if r:
        L += [f"## Reduced Monte Carlo against the baseline ({r['runs']} runs a campaign, p < {r['alpha']:g} is a move)"
              + ("" if r.get("complete") else " — INCOMPLETE"), "",
              "The first runs of each campaign (its own seed: the baseline's first draws) flown on this engine against the persisted",
              "baseline (`results/stat_baseline.json`, the stored campaign's runs). A move is a different distribution on this",
              "engine than in the stored campaign: a change of the system to be declared or fixed, never a test to retune.", "",
              "| campaign | metric | runs (base, now) | KS D | KS p | AD T | AD p | status |", "|---|---|---|---:|---:|---:|---:|---|"]
        for cid, c in r["campaigns"].items():
            for x in c["rows"]:
                cap = {1: " (>= 0.25)", 2: " (<= 0.001)"}.get(x.get("ad_capped"), "")
                L.append(f"| {cid} | {x['metric']} | {x.get('n_base', '—')}, {x.get('n_now', '—')} | {fmt(x.get('ks_d'))} | {fmt(x.get('ks_p'))} | "
                         f"{fmt(x.get('ad_t'))} | {fmt(x.get('ad_p'))}{cap} | {x['status']} |")
        L.append("")
    c = doc.get("convergence")
    if c:
        L += ["## Convergence of the claimed percentile", "",
              "For each judged metric with a claimed level, the percentile of the runs' values at that level in the requirement's sense",
              "(kpistats' rank), the percentile interval of its exact bootstrap distribution at the campaign's confidence, the running",
              "percentile at a few run counts, and the count from which the running value stays inside the interval (0: the last does not).", "",
              "| campaign | metric | req | runs | percentile | interval | inside from | at 24 | at 100 | at 370 | at 1109 |",
              "|---|---|---:|---:|---:|---|---:|---:|---:|---:|---:|"]
        for x in c:
            rr = x["running"]
            L.append(f"| {x['campaign']} | {x['metric']} | {fmt(x['req'])} | {x['n']} | {fmt(x['value'])} | [{fmt(x['lo'])}, {fmt(x['hi'])}] | "
                     f"{x['settled_from']} | " + " | ".join(fmt(rr.get(str(k))) for k in CHECKPOINTS) + " |")
        L.append("")
    return "\n".join(L) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=["baseline", "check", "reduced", "convergence"])
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--runs", type=int)
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--dry-run", action="store_true", help="say what the tool would do, and do nothing")
    a = ap.parse_args()
    if a.dry_run:
        import trinetra
        trinetra.dry_run("stat_regression.py", "stat-regression")
    sys.exit({"baseline": cmd_baseline, "check": cmd_check, "reduced": cmd_reduced, "convergence": cmd_convergence}[a.what](a) or 0)


if __name__ == "__main__":
    main()
