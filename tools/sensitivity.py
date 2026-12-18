#!/usr/bin/env python3
"""Sensitivity and the worst-case search of the edge campaigns (S13.9: docs/S13_INVENTORY.md T2, then A9; DR-vv-006).

    python3 tools/sensitivity.py [CAMPAIGN ...] [--jobs N] [--sobol] [--out DIR]
        -> results/sensitivity.json and results/SENSITIVITY.md

For each edge campaign (matlab_sils/data/campaigns/edge_*.json) the factors are its dispersions, each scaled to [0, 1]
between its low and high bound, and the model is the campaign's own adverse run (run 2n + j, its random stream, its
directions and every other draw held: engine_campaigns.draw with `at`), so a difference between two points is the
factors' alone.

  Morris   r trajectories on a grid of p levels (vv_param_morris_r, vv_param_morris_levels), drawn from the campaign's
           search seed, flown on the first adverse run; for every judged metric mu*, mu and sigma of each factor (the
           design's sensitivity::sa_morris) and its ranking: the drivers.
  Sobol    the first-order and total indices (sensitivity::sa_sobol, n (k + 2) runs at n = vv_param_sobol_n), owed when
           Morris ranks more than vv_param_sobol_factors factors (sensitivity::sa_screen); flown only with --sobol (its
           cost is stated in the report when it is not flown).
  Search   for each judged metric j, the corner of the factors' box most adverse to its requirement, flown on adverse run
           2n + j within vv_param_search_budget runs, from the sign table (the campaign's `search.sign` when it states one,
           else Morris's mean effects through sensitivity::sa_adverse_side): every corner when they fit the budget, else
           steepest climbs over one-flip neighbours with seeded restarts (design/revisions/S13.9/sensitivity.pc states the
           rule). The worst is the design's (sensitivity::sa_worst). The corner found is what the edge campaign's adverse
           run j flies (its `adverse` list, stated in the campaign by a design revision, never written here).

Every number is the design's (the sample sizes are stated parameters; the statistics are adcs design call); the tool
draws the points, flies the runs and writes the report. Verdicts and rankings are reported, never tuned.
Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import concurrent.futures as cf
import itertools
import json
import math
import random
import shutil
import sys
import time
from pathlib import Path

from common import ROOT, write_text
from design_call import Buf, call, take

MS = ROOT / "matlab_sils"
CAMP = MS / "data" / "campaigns"
SCEN = MS / "data" / "scenarios"
STATED = MS / "data" / "stated.json"
OUT = ROOT / "results"
WORK = ROOT / "build" / "sensitivity"
SIZES = {"morris_r": "vv_param_morris_r", "morris_levels": "vv_param_morris_levels", "sobol_n": "vv_param_sobol_n",
         "sobol_factors": "vv_param_sobol_factors", "search_budget": "vv_param_search_budget"}


def sizes():
    """The sample sizes the design states (DR-vv-006), each refused by name when the design states none."""
    v = json.loads(STATED.read_text())["value"]
    out = {}
    for k, node in SIZES.items():
        x = v.get(node)
        if not isinstance(x, (int, float)) or x != int(x) or x < 1:
            raise SystemExit(f"sensitivity: the design states no {node} (a whole number from 1; DR-vv-006), so no {k} is assumed")
        out[k] = int(x)
    return out


# ------------------------------------------------------------------------------------------------------------ Morris
def morris_trajectories(k, r, levels, seed):
    """r Morris trajectories of k factors on the grid {0, 1/(p-1), .., 1} (Morris 1991): a base point on the levels that
    leave room for the step, then each factor once, in an order drawn, moved by +-delta (sensitivity::sa_morris_delta).
    Drawn from random.Random(seed): the same seed gives the same trajectories."""
    delta = call("sensitivity::sa_morris_delta", levels)[0]
    rng = random.Random(seed)
    room = [i / (levels - 1) for i in range(levels) if i / (levels - 1) + delta <= 1 + 1e-12]
    T = []
    for _ in range(r):
        lo = [rng.choice(room) for _ in range(k)]
        up = [rng.random() < 0.5 for _ in range(k)]                 # the factor rises from lo, or falls from lo + delta
        x = [lo[j] if up[j] else lo[j] + delta for j in range(k)]
        x = [min(1.0, v) for v in x]
        order = list(range(k))
        rng.shuffle(order)
        t = [list(x)]
        for j in order:
            x[j] = (lo[j] + delta if up[j] else lo[j])
            x[j] = min(1.0, x[j])
            t.append(list(x))
        T.append(t)
    return T


def morris(T, y):
    """Morris's statistics (the design's sensitivity::sa_morris) of trajectories T and their values y (one list a trajectory):
    {mu_star, mu, sigma, ee}. A value that is not a number, or points that are not trajectories, are refused by name."""
    r, k = len(T), len(T[0][0])
    x = [v for t in T for pt in t for v in pt]
    yy = [float(v) if v is not None else math.nan for t in y for v in t]
    flat = call("sensitivity::sa_morris", k, r, Buf(x), Buf(yy), Buf([0.0] * (r * k)), Buf([0.0] * k), Buf([0.0] * k), Buf([0.0] * k))
    status, _x, _y, ee, mu_star, mu, sigma = take(flat, 1, "buf", "buf", "buf", "buf", "buf", "buf")
    if int(status) == 1:
        raise SystemExit("sensitivity: Morris is refused: a run gave no value (a run that gave no value is not left out)")
    if int(status) == 2:
        raise SystemExit("sensitivity: Morris is refused: the points are not a Morris trajectory (each step moves one factor once)")
    return {"mu_star": mu_star, "mu": mu, "sigma": sigma, "ee": ee}


def ranking(mu_star):
    """The factors' indices by mu*, the largest first (a stable order on a tie)."""
    return sorted(range(len(mu_star)), key=lambda j: -mu_star[j] if math.isfinite(mu_star[j]) else math.inf)


def screen(mu_star, limit):
    """(how many factors Morris ranks, whether the Sobol indices are owed): the design's sensitivity::sa_screen."""
    ranked, sob, _m = take(call("sensitivity::sa_screen", len(mu_star), Buf(mu_star), limit), 1, 1, "buf")
    return int(ranked), bool(sob)


# ------------------------------------------------------------------------------------------------------------ Sobol
def sobol_points(k, n, seed):
    """The n (k + 2) points of the Saltelli (2010) scheme, in order: the n rows of A, the n rows of B, then A_B^(i) (A with
    column i from B) for each factor i; A and B drawn uniform on [0, 1]^k from random.Random(seed)."""
    rng = random.Random(seed)
    A = [[rng.random() for _ in range(k)] for _ in range(n)]
    B = [[rng.random() for _ in range(k)] for _ in range(n)]
    pts = A + B
    for i in range(k):
        pts += [[(B[m][j] if j == i else A[m][j]) for j in range(k)] for m in range(n)]
    return pts


def sobol(k, n, y):
    """(first-order, total, variance) from the values of sobol_points (the design's sensitivity::sa_sobol); refused by name
    when a value is not a number or the values do not vary."""
    ya, yb, yab = y[:n], y[n:2 * n], y[2 * n:]
    flat = call("sensitivity::sa_sobol", k, n, Buf(ya), Buf(yb), Buf(yab), Buf([0.0] * k), Buf([0.0] * k))
    status, v, _a, _b, _ab, s1, st = take(flat, 1, 1, "buf", "buf", "buf", "buf", "buf")
    if int(status):
        raise SystemExit("sensitivity: Sobol is refused: " + ("a run gave no value" if int(status) == 1 else "the values do not vary"))
    return s1, st, v


# ------------------------------------------------------------------------------------------------------------ search
def worst(values, sense):
    """The index of the worst value for a requirement of the sense ('<=' or '>='): the design's sensitivity::sa_worst."""
    v = [float(x) if x is not None else math.nan for x in values]
    return int(call("sensitivity::sa_worst", sense == ">=", Buf(v), len(v))[0])


def adverse_sides(mu, sense):
    """The sign table from Morris's mean effects: 1 (high) or 0 (low) per factor (sensitivity::sa_adverse_side)."""
    return [int(call("sensitivity::sa_adverse_side", m if m is not None else math.nan, sense == ">=")[0]) for m in mu]


def search(fly, k, sense, budget, seed, start=None):
    """The corner of k factors most adverse to a requirement of the sense, in at most `budget` runs (DR-vv-006; the rule is
    design/revisions/S13.9/sensitivity.pc's). `fly(corners)` flies a list of corners (tuples of 0 and 1) and gives their
    values. Every corner when the 2^k fit the budget; else from `start` (the sign table; all high when none) steepest climbs
    over the one-flip neighbours not yet flown, restarting from a corner drawn from random.Random(seed) among those not yet
    flown. {corner, value, start, runs, exhaustive, flown: [[corner, value]] in order}."""
    rng = random.Random(seed)
    flown, order = {}, []

    def go(cs):
        cs = [c for c in cs if c not in flown][:budget - len(order)]
        if cs:
            for c, v in zip(cs, fly(cs)):
                flown[c] = v
                order.append(c)
        return cs

    every = 2 ** k <= budget
    st = tuple(int(x) for x in (start if start is not None else [1] * k))
    if every:
        go(list(itertools.product((0, 1), repeat=k)))
    else:
        cur = st
        go([cur])
        while len(order) < budget and len(order) < 2 ** k:
            nb = go([tuple(1 - c if i == j else c for i, c in enumerate(cur)) for j in range(k)])
            if nb:
                w = nb[worst([flown[c] for c in nb], sense)]
                if worst([flown[cur], flown[w]], sense) == 1 and flown[w] != flown[cur]:
                    cur = w
                    continue
            if len(order) >= budget:
                break
            # a corner none of whose neighbours not yet flown is worse: restart from a corner drawn among those not yet flown
            for _ in range(100000):
                c = tuple(rng.randint(0, 1) for _ in range(k))
                if c not in flown:
                    break
            else:
                break
            go([c])
            cur = c
    vals = [flown[c] for c in order]
    i = worst(vals, sense)
    return {"corner": list(order[i]), "value": vals[i], "start": list(order[0]) if not every else list(st), "runs": len(order),
            "exhaustive": every, "flown": [[list(c), flown[c]] for c in order]}


# ------------------------------------------------------------------------------------------------------------ the campaigns
def judged(scen):
    """The metrics of a scenario judged against a requirement or a limit, with their sense ('<=' or '>='): the metric's own
    `sense` (min: at least the limit) else the design's default for a metric (kpimetrics' kpi_metric_defaults)."""
    dsense_min = bool(call("kpimetrics::kpi_metric_defaults")[8])
    out = []
    for m in scen.get("metrics", []):
        if m.get("requirement") or "limit" in m:
            smin = (m["sense"] == "min") if "sense" in m else dsense_min
            out.append({"id": m["id"], "req_key": m.get("requirement") or "scenario", "sense": ">=" if smin else "<="})
    return out


def _fly(job):
    import engine_campaigns as EC
    k, rc, txt = EC.camp_job(job)
    out = job[6]
    vals = None
    f = out / "manifest.json"
    if rc == 0 and f.exists():
        m = json.loads(f.read_text())
        ms = m["metrics"] if isinstance(m["metrics"], list) else [m["metrics"]]
        vals = {x["id"]: (x.get("value"), x.get("unit"), x.get("req")) for x in ms}
    shutil.rmtree(out, ignore_errors=True)
    return vals, (txt.splitlines()[-1] if rc and txt else "")


class Model:
    """An edge campaign's adverse run j as a function of its factors' fractions: every point flown once (a cache), in
    parallel, with the run's own seed and draws (engine_campaigns.draw with `at`)."""

    def __init__(self, C, jobs, fsw="c"):
        self.C, self.jobs, self.fsw, self.cache, self.n_flown, self.units = C, jobs, fsw, {}, 0, {}
        self.n = len(C["dispersions"] if isinstance(C["dispersions"], list) else [C["dispersions"]])

    def values(self, j, points):
        import engine_campaigns as EC
        C, k = self.C, 2 * self.n + j
        todo, jobs = [], []
        for p in points:
            key = (j, tuple(round(float(x), 12) for x in p))
            if key not in self.cache and key not in todo:
                todo.append(key)
        for i, key in enumerate(todo):
            sets, _d = EC.draw(C, k, at=list(key[1]))
            out = WORK / C["id"] / f"p{self.n_flown + i:06d}"
            jobs.append((C["id"], C["scenario"], C["case"], C["seed"] + 7919 * k, k, sets, out, self.fsw))
        if jobs:
            with cf.ProcessPoolExecutor(self.jobs) as ex:
                for key, (vals, err) in zip(todo, ex.map(_fly, jobs)):
                    if vals is None:
                        raise SystemExit(f"sensitivity: {C['id']} run {k} at {list(key[1])} did not fly: {err}")
                    self.cache[key] = vals
                    for mid, (_v, u, _r) in vals.items():
                        self.units[mid] = u
            self.n_flown += len(jobs)
        return [self.cache[(j, tuple(round(float(x), 12) for x in p))] for p in points]


def study(C, sz, jobs, with_sobol=False):
    """One edge campaign's Morris screening, its Sobol indices when owed and flown, and the searched corner of each judged
    metric (on its own adverse run)."""
    t0 = time.time()
    ds = C["dispersions"] if isinstance(C["dispersions"], list) else [C["dispersions"]]
    factors = [d["kind"] for d in ds]
    k = len(factors)
    scen = json.loads((SCEN / f"{C['scenario']}.json").read_text())
    J = judged(scen)
    sd = (C.get("search") or {}).get("seed")
    if sd is None:
        raise SystemExit(f"sensitivity: {C['id']} states no search seed (search.seed): a study is seeded (DR-vv-006)")
    M = Model(C, jobs)
    res = {"campaign": C["id"], "case": C["case"], "scenario": C["scenario"], "factors": factors, "seed": sd,
           "dispersions": ds,
           "sizes": sz}
    # Morris on the first adverse run
    T = morris_trajectories(k, sz["morris_r"], sz["morris_levels"], sd)
    vals = M.values(1, [p for t in T for p in t])
    mres = {}
    for m in J:
        y = [[vals[i * (k + 1) + s][m["id"]][0] for s in range(k + 1)] for i in range(len(T))]
        st = morris(T, y)
        ranked, owed = screen(st["mu_star"], sz["sobol_factors"])
        mres[m["id"]] = {"req_key": m["req_key"], "sense": m["sense"], "unit": M.units.get(m["id"], ""),
                         "mu_star": st["mu_star"], "mu": st["mu"], "sigma": st["sigma"],
                         "ranking": [factors[i] for i in ranking(st["mu_star"])], "ranked": ranked, "sobol_owed": owed}
    res["morris"] = {"r": sz["morris_r"], "levels": sz["morris_levels"], "run": 2 * k + 1, "runs": len(T) * (k + 1), "metrics": mres}
    # Sobol, when owed
    owed = any(x["sobol_owed"] for x in mres.values())
    res["sobol"] = {"owed": owed, "n": sz["sobol_n"], "runs_needed": sz["sobol_n"] * (k + 2), "flown": False}
    if owed and with_sobol:
        pts = sobol_points(k, sz["sobol_n"], sd)
        sv = M.values(1, pts)
        res["sobol"]["flown"] = True
        res["sobol"]["metrics"] = {}
        for m in J:
            s1, stt, v = sobol(k, sz["sobol_n"], [x[m["id"]][0] for x in sv])
            res["sobol"]["metrics"][m["id"]] = {"s1": s1, "st": stt, "variance": v}
    # the search, a judged metric at a time, each on its own adverse run 2n + j
    sign = (C.get("search") or {}).get("sign")
    res["search"] = {}
    for j, m in enumerate(J, 1):
        if sign:
            start, frm = [1 if sign.get(f) == "hi" else 0 for f in factors], "the campaign's stated sign table"
        else:
            start, frm = adverse_sides(mres[m["id"]]["mu"], m["sense"]), "Morris's mean effects (sa_adverse_side)"
        r = search(lambda cs, j=j, m=m: [v[m["id"]][0] for v in M.values(j, cs)], k, m["sense"], sz["search_budget"], sd, start)
        upper = M.values(j, [[1.0] * k])[0][m["id"]]
        res["search"][m["id"]] = {"run": 2 * k + j, "req_key": m["req_key"], "sense": m["sense"], "req": upper[2],
                                  "unit": M.units.get(m["id"], ""), "start_from": frm,
                                  "corner": {f: ("hi" if c else "lo") for f, c in zip(factors, r["corner"])},
                                  "value": r["value"], "start": {f: ("hi" if c else "lo") for f, c in zip(factors, r["start"])},
                                  "runs": r["runs"], "exhaustive": r["exhaustive"], "all_upper": upper[0],
                                  "flown": r["flown"]}
    res["runs_flown"] = M.n_flown
    res["wall_s"] = time.time() - t0
    shutil.rmtree(WORK / C["id"], ignore_errors=True)
    return res


def fmt(v, d=4):
    return "—" if v is None else (f"{v:.{d}g}" if isinstance(v, float) else str(v))


def page(R):
    L = ["# Sensitivity and the worst-case search of the edge campaigns", "",
         "**In one line:** for each edge campaign, which dispersions drive each judged requirement (Morris screening) and the "
         "corner of the dispersions' box most adverse to it (a seeded search), flown on the campaign's own adverse run "
         "(`tools/sensitivity.py`; S13.9, T2 then A9; DR-vv-006, the developer's proposed defaults, unsigned).", "",
         "The factors are the campaign's dispersions, each from its low (0) to its high (1) bound; every other draw of the run "
         "(its random stream, the directions of the CM offset, the dipole and the initial error) is the adverse run's own, so a "
         "difference is the factors' alone. mu* is the mean magnitude of a factor's elementary effects over the whole range, in "
         "the metric's unit (the drivers, largest first); mu their mean (its sign the side that raises the value); sigma their "
         "spread (interaction or curvature). Rankings and corners are reported, never tuned.", ""]
    for s in R["studies"]:
        z = s["sizes"]
        L += [f"## {s['campaign']} ({s['case']}, {s['scenario']})", "",
              f"{len(s['factors'])} factors; seed {s['seed']}; Morris r = {z['morris_r']} on {z['morris_levels']} levels "
              f"({s['morris']['runs']} runs on run {s['morris']['run']}); search budget {z['search_budget']} runs a requirement; "
              f"{s['runs_flown']} runs flown in {s['wall_s']:.0f} s wall.", ""]
        for mid, m in s["morris"]["metrics"].items():
            L += [f"**{mid}** (against {m['req_key']}, {m['sense']}; {m['ranked']} of {len(s['factors'])} factors ranked, "
                  f"Sobol {'owed' if m['sobol_owed'] else 'not owed'}):", "",
                  f"| factor | mu* [{m['unit']}] | mu | sigma |", "|---|---|---|---|"]
            for f in m["ranking"]:
                i = s["factors"].index(f)
                L.append(f"| {f} | {fmt(m['mu_star'][i])} | {fmt(m['mu'][i])} | {fmt(m['sigma'][i])} |")
            L.append("")
        so = s["sobol"]
        L += [("Sobol indices: owed (Morris ranks more than the stated number of factors), " +
               (f"flown with n = {so['n']} ({so['runs_needed']} runs)." if so["flown"] else
                f"**not flown in this step**: n = {so['n']} needs {so['runs_needed']} runs.")) if so["owed"]
              else "Sobol indices: not owed (Morris ranks no more than the stated number of factors).", ""]
        if so.get("flown"):
            for mid, x in so["metrics"].items():
                L += [f"| {mid} | " + " | ".join(f"{f}: S {fmt(a, 3)}, ST {fmt(b, 3)}" for f, a, b in zip(s["factors"], x["s1"], x["st"])) + " |"]
            L.append("")
        L += ["The searched corners (run 2n + j of the campaign flies the j-th):", "",
              "| run | metric | requirement | searched value | all upper | runs | how | starting from | corner (high bound) |",
              "|---|---|---|---|---|---|---|---|---|"]
        for mid, x in s["search"].items():
            his = [f for f, c in x["corner"].items() if c == "hi"]
            L.append(f"| {x['run']} | {mid} | {x['sense']} {fmt(x['req'])} {x['unit']} | {fmt(x['value'])} | {fmt(x['all_upper'])} | {x['runs']} | "
                     f"{'every corner' if x['exhaustive'] else 'seeded climbs'} | {x['start_from']} | {', '.join(his) or 'none (all low)'} |")
        L.append("")
    return "\n".join(L) + "\n"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("ids", nargs="*", help="edge campaigns (default: every edge campaign)")
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--sobol", action="store_true", help="fly the Sobol indices where Morris says they are owed")
    ap.add_argument("--out", default=str(OUT))
    a = ap.parse_args(argv)
    sz = sizes()
    ids = a.ids or sorted(p.stem for p in CAMP.glob("edge_*.json"))
    out = Path(a.out)
    # a study named replaces its own entry and the others already written are kept; each is written when it ends
    old = json.loads((out / "sensitivity.json").read_text()) if (out / "sensitivity.json").is_file() else {}
    R = {"schema": "trinetra-sensitivity/1", "owner": "Agastya", "decision": "DR-vv-006", "studies": old.get("studies", [])}
    for cid in ids:
        C = json.loads((CAMP / f"{cid}.json").read_text())
        if C.get("type") != "edge":
            raise SystemExit(f"sensitivity: {cid} is not an edge campaign: the study flies an edge campaign's adverse run")
        print(f"sensitivity: {cid} ...", flush=True)
        s = study(C, sz, a.jobs, a.sobol)
        R["studies"] = sorted([x for x in R["studies"] if x["campaign"] != cid] + [s], key=lambda x: x["campaign"])
        write_text(out / "sensitivity.json", json.dumps(R, indent=1) + "\n")
        write_text(out / "SENSITIVITY.md", page(R))
        print(f"sensitivity: {cid}: {s['runs_flown']} runs in {s['wall_s']:.0f} s; wrote {out / 'SENSITIVITY.md'}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
