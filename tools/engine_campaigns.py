"""Monte Carlo and edge campaigns: the twin's draws (the Kp -> ap table included), the runs, the ledger.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import concurrent.futures as cf, json, math, shutil, statistics, subprocess, time
import common
from common import Steps, write_text
from design_call import Buf, call, take
from engine_base import BIN, DATA, ENG, OUT, ROOT, TWIN


# ---------------- campaigns: Monte Carlo and edge cases on the engine (asils.campaign) ----------------
CAMP = ROOT / "matlab_sils" / "data" / "campaigns"


def case_values(case):
    return common.case_values(case)


def principal_moments(cv):
    """The case's principal moments as the 3 x 3 the design's truth plant takes (dyn_truth_plant: principal_inertia)."""
    return [[cv["mass.imin"], 0.0, 0.0], [0.0, cv["mass.iint"], 0.0], [0.0, 0.0, cv["mass.imax"]]]


def realisable_scale(cv, f):
    """dyn_truth_plant's realisable_scale: an edge corner's scales shortened to the nearest body that can exist (A5)."""
    import design_call
    return design_call.call("truthplant::realisable_scale", principal_moments(cv), f)


def redraw_inertia(cv, f, frac, stream):
    """A5 (DR-vv-002): a draw of the principal moments' scales that is not a body (dyn_truth_plant: inertia_realisable) is
    drawn again, from a stream of its own derived from the run's seed and the attempt, so no other dispersion of the run moves
    and a draw that was a body is unchanged."""
    import design_call, random
    for n in range(1, 1001):
        if design_call.call("truthplant::inertia_realisable", principal_moments(cv), f)[0] == 1.0:
            return f
        r = random.Random(stream + 104729 * n)
        f = [1 + frac * (2 * r.random() - 1) for _ in range(3)]
    raise SystemExit(f"campaign draw: no realisable inertia in 1000 draws (frac {frac}, case inertia {principal_moments(cv)})")


FIXED_DIST = {"inertia": "uniform", "mass": "normal"}      # the distribution these kinds draw by their definition (frac is the half width, resp. the sigma)


def dispersion_list(C):
    return C["dispersions"] if isinstance(C["dispersions"], list) else [C["dispersions"]]


def dist_of(s):
    """A dispersion's distribution (DR-vv-008, A15): its `dist` field, uniform when none is stated. A kind that fixes its own
    distribution (inertia is uniform, mass normal) cannot be given another; a word that is neither uniform nor normal is refused by
    name; a normal dispersion states its mean and a sigma above zero (they are not guessed from the bounds)."""
    kind = s.get("kind")
    dist = s.get("dist", FIXED_DIST.get(kind, "uniform"))
    if dist not in ("uniform", "normal"):
        raise SystemExit(f"dispersion {kind}: dist {dist!r} is not one of uniform, normal")
    if kind in FIXED_DIST and dist != FIXED_DIST[kind]:
        raise SystemExit(f"dispersion {kind}: it is drawn {FIXED_DIST[kind]} by its definition; dist {dist!r} is refused")
    if dist == "normal" and kind not in FIXED_DIST:
        m, g = s.get("mean"), s.get("sigma")
        if not (isinstance(m, (int, float)) and isinstance(g, (int, float)) and math.isfinite(m) and math.isfinite(g) and g > 0):
            raise SystemExit(f"dispersion {kind}: a normal dispersion states its mean and a sigma above zero (mean {m!r}, sigma {g!r})")
    return dist


def pedigree(C):
    """[{kind, dist, source}] of a campaign's dispersions, the source None where none is stated (DR-vv-008, A15). It refuses a
    dispersion whose distribution is not stated sensibly (dist_of) and a normal one of an edge campaign that states no bounds."""
    out = []
    for s in dispersion_list(C):
        d = dist_of(s)
        if C.get("type", "mc") == "edge" and d == "normal" and s.get("kind") not in FIXED_DIST and not ("lo" in s and "hi" in s):
            raise SystemExit(f"dispersion {s['kind']}: an edge campaign puts a dispersion at its bounds; a normal one states lo and hi as well")
        src = s.get("source")
        out.append({"kind": s["kind"], "dist": d, "source": src.strip() if isinstance(src, str) and src.strip() else None})
    return out


def unsourced(C):
    """The kinds of dispersion a campaign states no source for (reported, never refused: DR-vv-008)."""
    return [x["kind"] for x in pedigree(C) if x["source"] is None]


def pedigree_sentence(cid, C):
    u = unsourced(C)
    n = len(dispersion_list(C))
    return (f"Dispersions of {cid} with no stated source (DR-vv-008, reported, not refused): {', '.join(u)} ({len(u)} of {n})." if u
            else f"Every dispersion of {cid} states its source ({n} of {n}).")


def check_seeds(campaigns):
    """No two campaigns share a seed (A16): a shared seed is a shared stream, and two campaigns' runs would be the same draws.
    A stream seed + 7919 k that two campaigns meet at is refused by name. The seed of an edge campaign's search (S13.9,
    DR-vv-006: `search.seed`, the seed of its Morris trajectories and of its search's draws) is its own too: equal to another
    campaign's stream, or to another search's seed, it is refused by both names. (The search's runs fly the campaign's own
    adverse runs, seed + 7919 (2n + j), by design: they are that run at other bounds.)"""
    seen = {}
    for C in campaigns:
        for k in range(1, C.get("runs", 1) + 1):
            st = C["seed"] + 7919 * k
            if st in seen and seen[st] != C["id"]:
                raise SystemExit(f"campaigns {seen[st]} and {C['id']} fly the same random stream (seed {C['seed']}, run {k}): every campaign has a seed of its own")
            seen[st] = C["id"]
    for C in campaigns:
        sd = (C.get("search") or {}).get("seed")
        if sd is None:
            continue
        if sd in seen:
            raise SystemExit(f"campaign {C['id']}'s search seed {sd} is a stream of {seen[sd]}: a search has a seed of its own (DR-vv-006)")
        seen[sd] = C["id"]


def check_duration(C):
    """A campaign that judges a time to reach a rate against a requirement flies at least that long (A14): a shorter flight can
    only say 'not reached'. The requirement is the case's, in its unit; the time flown the campaign's, else the scenario's."""
    from evaluate import si_factor
    scen = json.loads((DATA / f"{C['scenario']}.json").read_text())
    flown = C.get("duration_s", scen["time"]["duration_s"])
    rows = {r["key"].strip(): r for r in common.case_rows(C["case"])}
    for m in scen.get("metrics", []):
        r = rows.get(m.get("requirement") or "")
        if m.get("kind") == "time_to_rate" and r and r["value"].strip():
            need = float(r["value"]) * si_factor(r["unit"], f"case {C['case']} {m['requirement']}")
            if flown < need:
                raise SystemExit(f"campaign {C['id']} flies {flown:g} s, short of {m['requirement']} = {need:g} s of case {C['case']}: "
                                 "a time to reach a rate cannot be shown in less than the requirement")


def edge_runs(C):
    """The runs of an edge campaign: each dispersion at its low and its high bound (2n), then one adverse run for each
    requirement it states a searched corner for (A9, DR-vv-006)."""
    return 2 * len(dispersion_list(C)) + len(C.get("adverse") or [])


def adverse_corner(C, j):
    """The bounds of adverse run j (1-based, run 2n + j) of an edge campaign, as [0 low or 1 high] per dispersion: the corner
    the seeded search found for its requirement (tools/sensitivity.py; the campaign's `adverse` list). The adverse corner is
    searched, not assumed (DR-vv-006): no stated corner, a dispersion left out of it, or a side that is not lo or hi is
    refused by name."""
    ds, adv = dispersion_list(C), C.get("adverse") or []
    n = len(ds)
    if j < 1 or j > len(adv):
        raise SystemExit(f"edge campaign {C.get('id', '?')}: run {2 * n + j} is an adverse run and the campaign states no searched "
                         "corner for it (adverse): the adverse corner is searched (tools/sensitivity.py), never assumed from the bounds (DR-vv-006)")
    a = adv[j - 1]
    corner = a.get("corner") or {}
    u = []
    for s in ds:
        side = corner.get(s["kind"])
        if side not in ("lo", "hi"):
            raise SystemExit(f"edge campaign {C.get('id', '?')}: the adverse corner for {a.get('metric')} puts {s['kind']} at {side!r}: "
                             "every dispersion at lo or hi (DR-vv-006)")
        u.append(1.0 if side == "hi" else 0.0)
    return u


def draw(C, k, at=None, reset=None, force=None):
    """asils.campaign.draw for the engine: the dispersed overrides of run k (1-based).
    MC: every dispersion drawn from its own stream (seed + 7919 k). Edge (type = "edge"): run
    2j-1 / 2j puts dispersion j at its low / high bound, every other one nominal; run 2n + j puts
    every dispersion at the bound the searched corner for the campaign's j-th judged requirement
    states (`adverse`, A9: searched by tools/sensitivity.py, never assumed). `at` (an adverse run only)
    puts dispersion i at the fraction at[i] of the way from its low to its high bound instead: the
    search's and the screening's points, which are this run at other bounds (the run's stream, its
    directions and every other draw unmoved). Random directions (CM offset, dipole, initial error
    axis) come from Python's generator, the magnitudes follow the MATLAB rule exactly.
    S13.10 (S1, the attribution of a failing run): `reset` (a dispersion's kind, or '*' for every one) leaves that
    dispersion at nominal, the scenario's own value: its settings are dropped after everything is drawn, so the run's
    stream and every other draw are unmoved; `force` ({kind: ["key=value", ...]}) replaces a dispersion's settings with
    the given ones (a control run whose cause is known). A kind the campaign does not disperse is refused by name."""
    import random
    rng = random.Random(C["seed"] + 7919 * k)
    cv = case_values(C["case"])
    ds = dispersion_list(C)
    edge = C.get("type", "mc") == "edge"
    pedigree(C)                 # a dispersion's distribution is checked before anything is drawn (A15)
    which, hi, pos = 0, True, None
    if edge and k <= 2 * len(ds):
        which, hi = (k + 1) // 2, k % 2 == 0
        if at is not None:
            raise SystemExit(f"run {k} of an edge campaign puts one dispersion at a bound; only an adverse run (from {2 * len(ds) + 1}) takes points")
    elif edge:
        pos = list(at) if at is not None else adverse_corner(C, k - 2 * len(ds))
        if len(pos) != len(ds) or not all(isinstance(x, (int, float)) and 0.0 <= x <= 1.0 for x in pos):
            raise SystemExit(f"a point of an edge campaign is a fraction from 0 to 1 for each of its {len(ds)} dispersions, not {pos!r}")
    elif at is not None:
        raise SystemExit("only an edge campaign's adverse run takes points (at)")
    sets, d, owner = [], {}, []
    if edge and which == 0 and at is None:
        d["adverse_for"] = (C.get("adverse") or [])[k - 2 * len(ds) - 1].get("metric")
    if "duration_s" in C:
        sets.append(("engine.duration_s", C["duration_s"]))
    unit = lambda: (lambda u: [x / math.sqrt(sum(y * y for y in u)) for x in u])([rng.gauss(0, 1) for _ in range(3)])
    owner += ["duration"] * len(sets)
    for i, s in enumerate(ds, 1):
        U = lambda a, b: a + (b - a) * rng.random()
        if edge:
            if which > 0 and i != which:
                continue
            if which > 0:
                U = lambda a, b: b if hi else a
            else:                               # an adverse run: the searched corner's bound, or the point's fraction of the way
                U = lambda a, b, x=pos[i - 1]: b if x == 1.0 else a if x == 0.0 else a + (b - a) * x
            d["edge_case"], d["edge_high"] = which, int(hi)
        elif dist_of(s) == "normal" and s["kind"] not in FIXED_DIST:       # A15: drawn about its mean with its sigma, not between bounds
            U = lambda a, b, s=s: s["mean"] + s["sigma"] * rng.gauss(0, 1)
            s = dict(s, lo=s.get("lo", s["mean"]), hi=s.get("hi", s["mean"]))      # the bounds are not drawn between; the kinds read them as arguments
        kind = s["kind"]
        if kind == "inertia":
            f = [1 + s["frac"] * (2 * rng.random() - 1) for _ in range(3)]
            if edge:
                g = 1 + s["frac"] * (2 * U(0, 1) - 1)
                f = realisable_scale(cv, [g, 2 - g, g])      # a corner that breaks the triangle inequality is moved to the nearest one
            else:
                f = redraw_inertia(cv, f, s["frac"], C["seed"] + 7919 * k)
            sets.append(("engine.inertia_scale", f)); d.update(inertia_scale_x=f[0], inertia_scale_y=f[1], inertia_scale_z=f[2])
        elif kind == "mass":
            v = cv["mass.m"] * (1 + s["frac"] * rng.gauss(0, 1)); sets.append(("engine.mass_kg", v)); d["mass_kg"] = v
        elif kind == "cm_offset":
            u = unit(); m = cv["surface.cpa"] * U(s["lo"], s["hi"])
            sets.append(("engine.cm_offset_m", [m * x for x in u])); d["cm_offset_mm"] = m * 1000
        elif kind == "residual_dipole":
            u = unit(); m = cv["magnetic.dres"] * U(s["lo"], s["hi"])
            sets.append(("engine.m_res", [m * x for x in u])); d["residual_dipole_Am2"] = m
        elif kind == "solar_flux":
            v = U(s["lo"], s["hi"]); sets += [("engine.f107", v), ("engine.f107a", v)]; d["F107"] = v
        elif kind == "kp":
            v = U(s["lo"], s["hi"]); sets += [("engine.kp", v), ("engine.ap", kp2ap(v))]; d["Kp"] = v
        elif kind == "accommodation":
            v = U(s["lo"], s["hi"]); sets.append(("engine.accommodation", v)); d["sigma_accom"] = v
        elif kind == "reflectivity":
            v = U(s["lo"], s["hi"]); sets.append(("engine.refl", v)); d["reflectivity"] = v
        elif kind == "wind_scale":          # the thermospheric wind's scale (env_wind_model, S12.10c, E15; 1 the stated wind)
            v = U(s["lo"], s["hi"]); sets.append(("engine.wind_scale", v)); d["wind_scale"] = v
        elif kind == "initial_error_deg":
            u = unit(); v = U(s["lo"], s["hi"])
            sets += [("initial.attitude.axis_body", u), ("initial.attitude.angle_deg", v)]; d["initial_error_deg"] = v
        elif kind == "initial_rate_deg_s":
            lo, hi_ = common.case_span(C["case"], s["from_case"])[:2] if "from_case" in s else (s["lo"], s["hi"])   # the case's range (S12.12, Y15)
            v = U(lo, hi_); sets.append(("initial.rate.magnitude_deg_s", v)); d["initial_rate_deg_s"] = v
        elif kind == "epoch_days":          # the season: the mission starts this many days later
            v = U(s["lo"], s["hi"]); sets.append(("engine.epoch_days", v)); d["epoch_days"] = v
        elif kind == "ltan_h":              # the beta angle: the truth orbit's local time of the ascending node
            v = U(s["lo"], s["hi"]); sets.append(("engine.ltan_h", v)); d["ltan_h"] = v
        elif kind == "alt_km":              # the truth orbit's altitude (the flight software keeps the nominal)
            v = U(s["lo"], s["hi"]); sets.append(("engine.alt_km", v)); d["alt_km"] = v
        elif kind == "inertia_products":    # Ixy, Ixz, Iyz, each a fraction of sqrt(I_ii I_jj)
            f = [U(s["lo"], s["hi"]) for _ in range(3)]
            sets.append(("engine.inertia_products", f)); d.update(product_xy=f[0], product_xz=f[1], product_yz=f[2])
        elif kind == "arg_lat_deg":
            v = U(0, 360); sets.append(("initial.arg_lat_deg", v)); d["arg_lat_deg"] = v
        else:
            raise ValueError(f"unknown dispersion {kind}")
        owner += [kind] * (len(sets) - len(owner))
    out = [f"{a}={json.dumps(b)}" for a, b in sets]
    kinds = [s["kind"] for s in ds]
    for w in ([reset] if reset not in (None, "*") else []) + list(force or {}):
        if w not in kinds:
            raise SystemExit(f"campaign {C.get('id', '?')} run {k}: no dispersion {w!r} to reset or force (it disperses {', '.join(kinds)})")
    if force:
        new, own, done = [], [], set()
        for o, x in zip(owner, out):
            if o not in force:
                new.append(x)
                own.append(o)
            elif o not in done:
                new += list(force[o])
                own += [o] * len(force[o])
                done.add(o)
        for w in force:
            if w not in done:
                new += list(force[w])
                own += [w] * len(force[w])
        out, owner = new, own
        d["forced"] = sorted(force)
    if reset is not None:
        out = [x for o, x in zip(owner, out) if not (o == reset or (reset == "*" and o != "duration"))]
        d["reset"] = reset
    return out, d


# The standard Kp -> ap table, nearest node: kp2ap of the propagator (atmos.spaceweather,
# adcs_pop::spaceweather::kp2ap). ap ends at 400 (Kp 9); an exponential fit does not.
KP_NODES = [0, .33, .67, 1, 1.33, 1.67, 2, 2.33, 2.67, 3, 3.33, 3.67, 4, 4.33, 4.67, 5, 5.33, 5.67, 6, 6.33, 6.67, 7, 7.33, 7.67, 8, 8.33, 8.67, 9]


AP_NODES = [0, 2, 3, 4, 5, 6, 7, 9, 12, 15, 18, 22, 27, 32, 39, 48, 56, 67, 80, 94, 111, 132, 154, 179, 207, 236, 300, 400]


def kp2ap(kp):
    kp = max(0.0, min(9.0, kp))
    # interp1 "nearest" as Octave and adcs_pop::atmos::octave::interp1_nearest decide it:
    # past the midpoint (x[i] + x[i+1])/2 of two nodes, the upper one
    k = 0
    for i in range(len(KP_NODES) - 1):
        if (KP_NODES[i] + KP_NODES[i + 1]) / 2.0 <= kp:
            k = i + 1
        else:
            break
    return AP_NODES[k]


def camp_job(args):
    cid, scen, case, seed, k, sets, out, fsw = args
    cmd = [str(BIN), "run", scen, "--case", str(ROOT / "matlab_sils" / "cases" / f"{case}.csv"), "--seed", str(seed),
           "--fsw", fsw, "--out", str(out), "--quiet"]
    for s in sets:
        cmd += ["--set", s]
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode == 0:
        keep_interp(out)
    return k, p.returncode, (p.stdout + p.stderr).strip()


def keep_interp(run_dir):
    """A campaign run keeps only what the campaign reads afterwards: its manifest (every verdict) and
    interp.csv, the time and the error channels the ECSS interpretations use. The full channels.csv
    (tens of MB a run) is removed, so a claim-sized campaign (1109 runs) fits on disk; one run is
    flown again whole with the command its manifest records."""
    f = run_dir / "channels.csv"
    if not f.exists():
        return
    lines = f.read_text().splitlines()
    head = lines[0].split(",")
    cols = [i for i, h in enumerate(head) if h in ("t_s", "mode", "shadow_nu") or h in INTERP_CHANNEL.values()]
    write_text(run_dir / "interp.csv", "\n".join(",".join(r[i] for i in cols) for r in (ln.split(",") for ln in lines)) + "\n")
    f.unlink()


def failing(run):
    """Whether a run failed to fly or failed a judged requirement (a metric whose per-run pass is 0)."""
    return bool(run.get("failed")) or any(m.get("pass") == 0 for m in run.get("metrics", []))


def prune_runs(base, runs):
    """A campaign keeps run_0001 (its provenance: the manifest names the engine and the inputs) and every run that failed to
    fly or failed a judged requirement (T2: a failing run is what its drivers are read from; it was deleted before S13.9);
    every other run's folder is removed so a claim-sized campaign fits on disk. Returns the k kept, in order."""
    kept = []
    for r in runs:
        k = r["k"]
        if k == 1 or failing(r):
            kept.append(k)
        else:
            shutil.rmtree(base / f"run_{k:04d}", ignore_errors=True)
    return kept


def summarise(runs, levels=None, confidence=None):
    """adcs-campaign-result/1 stats (asils.campaign.collect) from per-run manifests. `levels` is {metric id: the probability the
    requirement it is judged against must be met with} (level_for) and `confidence` the campaign's: a metric with a level above
    zero also carries the reliability its runs show (the Clopper-Pearson lower bound) and whether that meets it; a metric with
    none, or a level of zero, is judged each run and carries no claim (A18: the campaign's strictest level is no other metric's)."""
    ids, meta = [], {}
    for r in runs:
        for m in r["metrics"]:
            if m["id"] not in meta:
                ids.append(m["id"]); meta[m["id"]] = m
    stats = []
    for i in ids:
        vals = [next((m.get("value") for m in r["metrics"] if m["id"] == i), None) for r in runs]
        fin = [v for v in vals if isinstance(v, (int, float)) and math.isfinite(v)]
        verd = [next((m.get("pass") for m in r["metrics"] if m["id"] == i), None) for r in runs]
        # a run that failed to fly is a failed run for every judged requirement, never left out
        judged_metric = meta[i].get("req") is not None
        verd = [0 if (r.get("failed") and judged_metric) else v for r, v in zip(runs, verd)]
        judged = [v for v in verd if v is not None]
        req = meta[i].get("req")
        stats.append({"id": i, "unit": meta[i].get("unit", ""), "req": req, "values": vals,
                      "mean": statistics.fmean(fin) if fin else None, "std": statistics.stdev(fin) if len(fin) > 1 else 0.0,
                      "min": min(fin) if fin else None, "max": max(fin) if fin else None, "n_valid": len(fin),
                      "n_failed_runs": sum(1 for r in runs if r.get("failed")),
                      "pass_rate": (sum(judged) / len(judged)) if judged else None,
                      "pass": (all(judged) if judged else None)})
        p = (levels or {}).get(i)
        stats[-1]["level"] = p
        if p and judged and confidence:
            shown = reliability_lower(len(judged), len(judged) - sum(judged), confidence)
            stats[-1].update(reliability_shown=shown, claim_met=shown >= p)
    return stats


def success_runs(p, confidence):
    """Runs with no failure that show a probability of at least p at the confidence:
    n = ceil(ln(1 - confidence) / ln(p)) (the success-run theorem; 1109 for 99.73 % at 95 %)."""
    return math.ceil(math.log(1 - confidence) / math.log(p))


def reliability_lower(n, failures, confidence):
    """The one-sided Clopper-Pearson lower bound on the probability of passing, from `failures`
    of `n` runs: the p at which `failures` or fewer failures would be seen only 1 - confidence
    of the time. None for no runs."""
    if n <= 0:
        return None
    if failures == 0:
        return (1 - confidence) ** (1 / n)

    def tail(p):        # P(failures or fewer | p), with q = 1 - p the failure probability
        q = 1 - p
        return sum(math.exp(math.lgamma(n + 1) - math.lgamma(k + 1) - math.lgamma(n - k + 1) + k * math.log(q) + (n - k) * math.log(p))
                   for k in range(failures + 1)) if 0 < p < 1 else (1.0 if p >= 1 else 0.0)
    lo, hi = 0.0, 1.0
    for _ in range(100):
        mid = (lo + hi) / 2
        if tail(mid) < 1 - confidence:
            lo = mid
        else:
            hi = mid
    return lo


INTERPRETATIONS = ("each_run", "temporal", "ensemble", "mixed")        # kpimetrics' ClaimInterpretation, in its order


def metric_kinds():
    """The kinds of metric, in the order of the scenario schema (kpimetrics' MetricKind, then none)."""
    schema = json.loads((DATA.parent / "scenario_schema.json").read_text())
    return next(v["values"] for v in schema["keys"] if v.get("values") and "ape_los" in v["values"] and "power_mean" in v["values"]) + ["none"]


def default_claim(kind):
    """(interpretation, level) a requirement of this kind of metric is read by when the case states none: the design's
    (kpimetrics' kpi_default_claim, DR-kpi-002: pointing and knowledge temporal at 0.9973, every other each run)."""
    order = metric_kinds()
    interp, level = call("kpimetrics::kpi_default_claim", order.index(kind) if kind in order else len(order) - 1)
    return INTERPRETATIONS[int(interp)], level


def level_for(rows, metric):
    """(the probability, the interpretation) the requirement a scenario's metric is judged against is read by: the level the
    case states for it (its level column, a percentage) else the design's default for the metric's kind; the interpretation
    the case states (a row meta.interpretation.<key>: each_run, temporal, ensemble or mixed) else the design's. (None,
    'none') for a metric with no requirement: nothing is judged. A word that is no interpretation is refused by name."""
    req = metric.get("requirement")
    if not req:
        return None, "none"
    by = {r["key"].strip(): r for r in rows}
    interp, p = default_claim(metric.get("kind", "none"))
    stated = (by.get(req) or {}).get("level", "").strip()
    if stated:
        p = common.parse_level(stated, f"case row {req} level")
        interp = interp if interp != "each_run" else "temporal"
    word = ((by.get(f"meta.interpretation.{req}") or {}).get("value") or "").strip()
    if word:
        if word not in INTERPRETATIONS:
            raise SystemExit(f"case row meta.interpretation.{req} = {word!r}: the interpretation is one of {', '.join(INTERPRETATIONS)}")
        interp = word
    if interp == "each_run":
        p = 0.0
    return p, interp


def confidence_for(rows, req):
    """The confidence the case states for a requirement (a row meta.confidence.<key>, between 0.5 and 0.999: kpistats' range), or
    None: the design's (kpi_verdict_confidence) holds. A value that is no such number is refused by name."""
    word = next(((r.get("value") or "").strip() for r in rows if r["key"].strip() == f"meta.confidence.{req}"), "")
    if not word:
        return None
    try:
        g = float(word)
    except ValueError:
        g = math.nan
    if not 0.5 <= g <= 0.999:
        raise SystemExit(f"case row meta.confidence.{req} = {word!r}: the confidence is a number from 0.5 to 0.999")
    return g


def claim(C):
    """The probability the campaign must show (the strictest level any judged requirement is read by, the case's or the design's
    default: level_for) and the runs that needs at the campaign's confidence; (None, runs) when the campaign states no confidence
    or no judged requirement has a level. It sets the runs a campaign flies; each metric is judged at its own level (A18)."""
    conf = C.get("confidence")
    if conf is None:
        return None, C["runs"]
    rows = common.case_rows(C["case"])
    scen = json.loads((DATA / f"{C['scenario']}.json").read_text())
    ps = [p for p in (level_for(rows, m)[0] for m in scen.get("metrics", [])) if p]
    if not ps:
        return None, C["runs"]
    p = max(ps)
    return p, max(C["runs"], success_runs(p, conf))


# the error channels the ECSS interpretations read, by metric kind, and the statistics they apply to
INTERP_CHANNEL = {"ape": "ape_3ax_deg", "ape_los": "ape_los_deg", "ake": "ake_3ax_deg", "ake_los": "ake_los_deg"}
INTERP_Q = {"p99.73": 0.9973, "p95": 0.95, "max": 1.0}


def quantile(v, q):
    """The q-quantile as the engine takes it: the ceil(q n)-th smallest finite value (None if none)."""
    v = sorted(x for x in v if math.isfinite(x))
    return v[max(1, math.ceil(q * len(v))) - 1] if v else None


WINDOW_WORDS = {"all": 0, "last_orbit": 1, "last_half_orbit": 2, "pointing": 3}      # kpistats' MetricWindow, in its order
WINDOW_AFTER_S, WINDOW_ECLIPSE = 4, 5


def window_index(t, spec, period, mode=None, nu=None):
    """The samples a metric's window (the scenario's word: all, last_orbit, last_half_orbit, pointing, after_s:<s> or
    eclipse_s:<half width, s>) takes, as the engine and the twin take them: the design's kpi_window, asked of the engine.
    'pointing' needs the mode channel and 'eclipse_s' the shadow factor; without the one the window needs, this refuses."""
    after = 0.0
    if spec.startswith("after_s:"):
        w, after = WINDOW_AFTER_S, float(spec[8:])
    elif spec.startswith("eclipse_s:"):
        w, after = WINDOW_ECLIPSE, float(spec[10:])
    elif spec in WINDOW_WORDS:
        w = WINDOW_WORDS[spec]
    else:
        raise SystemExit(f"window {spec!r}: one of {', '.join(WINDOW_WORDS)}, after_s:<seconds> or eclipse_s:<half width, seconds>")
    if w == WINDOW_ECLIPSE and nu is None:
        raise SystemExit(f"window {spec!r} needs the shadow factor (shadow_nu), which this run's channels do not carry")
    if w == WINDOW_WORDS["pointing"] and mode is None:
        raise SystemExit("window 'pointing' needs the mode channel, which this run's channels do not carry")
    n = len(t)
    flat = call("kpistats::kpi_window", w, after, Buf(t), Buf(mode if mode is not None else [0] * n),
                Buf(nu if nu is not None else [1.0] * n), n, period, Buf([0] * n))
    ni, _t, _mode, _nu, idx = take(flat, 1, "buf", "buf", "buf", "buf")
    return [int(j) for j in idx[:int(ni)]]


def interpretations(run_dirs, metrics):
    """ECSS-E-ST-60-10C statistical interpretations of each error metric over a campaign
    (one value each, in the metric's unit):
      temporal  the statistic within each run, then the worst run
      ensemble  the quantile across runs at each instant, then the worst instant (runs aligned by time, A17)
      mixed     the quantile over every sample of every run, pooled
    For ape/ape_los/ake/ake_los metrics with a percentile or max statistic; the runs share one time grid.
    Each run's file is parsed once into arrays (a claim-sized campaign has 1109 runs); every quantile
    is the engine's: the ceil(q n)-th smallest finite value."""
    import numpy as np

    def qv(a, q):
        a = np.sort(a[np.isfinite(a)])
        return float(a[max(1, math.ceil(q * a.size)) - 1]) if a.size else None

    runs = []
    for d in run_dirs:
        f = d / "interp.csv" if (d / "interp.csv").exists() else d / "channels.csv"
        man = d / "manifest.json"
        if f.exists() and man.exists():
            with open(f) as fh:
                head = fh.readline().strip().split(",")
            data = np.loadtxt(f, delimiter=",", skiprows=1, ndmin=2)
            runs.append((head, data, json.loads(man.read_text())["orbit"]["period_s"]))
    out = []
    if not runs:
        return out
    for m in metrics:
        col, q = INTERP_CHANNEL.get(m.get("kind")), INTERP_Q.get(m.get("statistic", "max"))
        if col is None or q is None:
            continue
        per_run, instants = [], []
        for head, data, period in runs:
            if col not in head:
                continue
            t = data[:, head.index("t_s")]
            idx = window_index(list(t), m.get("window", "all"), period,
                               list(data[:, head.index("mode")]) if "mode" in head else None,
                               list(data[:, head.index("shadow_nu")]) if "shadow_nu" in head else None)
            per_run.append(data[idx, head.index(col)])
            instants.append(np.round(t[idx], 9))
        if not per_run:
            continue
        temporal = max((v for v in (qv(x, q) for x in per_run) if v is not None), default=None)
        # the ensemble is across runs at ONE instant (A17): the runs are aligned by their times, never by the place of a sample in
        # its run; only the instants every run has are in it. Runs that share none have no ensemble: that interpretation is
        # refused by name (ensemble None, ensemble_refused the reason; a requirement read by it is blocked), never the campaign
        # (S13.14: an eclipse window moves with each dispersed orbit), and temporal and mixed stand
        if any(np.unique(x).size != x.size for x in instants):
            raise SystemExit(f"interpretations {m['id']}: a run holds one instant twice, so its samples cannot be aligned by time")
        common_t = instants[0]
        for x in instants[1:]:
            common_t = np.intersect1d(common_t, x)
        ensemble, refused = None, None
        if common_t.size == 0:
            refused = ("the runs' time grids share no instant in the window (their samples are offset, or the window moves with "
                       "the run), so there is no ensemble across runs at one instant; the runs are not aligned by place")
        else:
            M = np.sort(np.stack([x[np.isin(tt, common_t)] for x, tt in zip(per_run, instants)]), axis=0)          # NaN sorts last
            k = np.isfinite(M).sum(axis=0)
            ok = k > 0
            rank = np.maximum(1, np.ceil(q * k).astype(int)) - 1
            ens = M[rank[ok], np.nonzero(ok)[0]]
            ensemble = float(ens.max()) if ens.size else None
        mixed = qv(np.concatenate(per_run), q)
        row = {"id": m["id"], "statistic": m.get("statistic", "max"), "runs": len(per_run),
               "instants": int(common_t.size), "temporal": temporal, "ensemble": ensemble, "mixed": mixed}
        if refused:
            row["ensemble_refused"] = refused
        out.append(row)
    return out


def levels_of(C):
    """{metric id: level} of the metrics a campaign's scenario judges against a requirement (level_for)."""
    rows = common.case_rows(C["case"])
    scen = json.loads((DATA / f"{C['scenario']}.json").read_text())
    return {m["id"]: level_for(rows, m)[0] for m in scen.get("metrics", []) if m.get("requirement")}


def campaign(a):
    ids = a.ids or sorted(p.stem for p in CAMP.glob("*.json"))
    S = Steps("engine.py", "campaign")
    if getattr(a, "rust", False):       # --rust: the engine's own `adcs campaign` (the same draws, store and summary), then the ledger
        S(2, "adcs campaign (draws, runs and summary in the engine)")
        cmd = [str(BIN), "campaign", *ids, "--fsw", a.fsw, "--jobs", str(a.jobs), "--out", str(ENG / "campaigns")]
        cmd += (["--runs", str(a.runs)] if getattr(a, "runs", None) else []) + (["--keep-runs"] if getattr(a, "keep_runs", False) else [])
        rc = subprocess.run(cmd).returncode
        S(4)
        campaign_ledger()
        return rc
    rows, failed_total = {}, 0
    # a campaign is refused before any run is flown: a stream shared with another (A16), a flight shorter than its requirement (A14)
    check_seeds([dict(json.loads(p.read_text()), runs=claim(json.loads(p.read_text()))[1]) for p in sorted(CAMP.glob("*.json"))])
    for cid in ids:
        C = json.loads((CAMP / f"{cid}.json").read_text())
        check_duration(C)
        if C.get("type") == "edge" and C["runs"] != edge_runs(C):       # A9: 2n bounds, then one searched corner per requirement
            raise SystemExit(f"edge campaign {cid} states {C['runs']} runs; its dispersions and searched corners make {edge_runs(C)}")
    for cid in ids:
        C = json.loads((CAMP / f"{cid}.json").read_text())
        base = ENG / "campaigns" / cid
        p_claim, n_runs = claim(C)
        if getattr(a, "runs", None):         # --runs N: the first N runs (the draws of run k do not depend on how many are flown)
            n_runs = a.runs
        # --reuse: a campaign whose every run of this count already holds its manifest, all flown by this
        # engine on today's inputs (`adcs results stale` passes on the folder), is summarised from
        # those runs (the draws come from the campaign's seed, so they are the same runs); otherwise a
        # campaign starts from an empty folder: no run of an earlier campaign is ever read as this one's
        reuse = getattr(a, "reuse", False) and all((base / f"run_{k:04d}" / "manifest.json").exists() for k in range(1, n_runs + 1)) \
            and not (base / f"run_{n_runs + 1:04d}").exists() \
            and subprocess.run([str(BIN), "results", "stale", str(base)], capture_output=True).returncode == 0   # flown by this engine on these inputs
        if base.exists() and not reuse:
            shutil.rmtree(base)
        jobs = []
        draws = {}
        S(1, f"{cid}, {n_runs} runs" + (f" (to show {100 * p_claim:g} % at {100 * C['confidence']:g} % confidence)" if p_claim else ""))
        for k in range(1, n_runs + 1):
            sets, d = draw(C, k)
            draws[k] = d
            jobs.append((cid, C["scenario"], C["case"], C["seed"] + 7919 * k, k, sets, base / f"run_{k:04d}", a.fsw))
        t0 = time.time()
        S(2, cid)
        errors = {}
        with cf.ProcessPoolExecutor(a.jobs) as ex:
            for k, rc, txt in ex.map(camp_job, [] if reuse else jobs):
                if rc:
                    errors[k] = txt.splitlines()[-1] if txt else f"exit status {rc}"
                    print(f"[FAIL] {cid} run {k}: {errors[k]}")
        S(3, cid)
        runs = []
        for k in range(1, n_runs + 1):
            f = base / f"run_{k:04d}" / "manifest.json"
            if k in errors or not f.exists():
                runs.append({"k": k, "failed": True, "error": errors.get(k, "no manifest written"), "metrics": [], "draws": draws[k]})
                continue
            m = json.loads(f.read_text())
            runs.append({"k": k, "metrics": m["metrics"] if isinstance(m["metrics"], list) else [m["metrics"]], "draws": draws[k], "wall_s": m.get("wall_s")})
        nfail = sum(1 for r in runs if r.get("failed"))
        failed_total += nfail
        res = {"schema": "adcs-campaign-result/1", "owner": "Agastya", "id": cid, "scenario": C["scenario"], "case": C["case"],
               "type": C.get("type", "montecarlo"), "runs": len(runs) - nfail, "failed_runs": nfail, "engine": True, "fsw": a.fsw,
               "stats": summarise(runs, levels=levels_of(C), confidence=C.get("confidence")), "per_run": runs, "wall_s": time.time() - t0,
               "claim": {"probability": p_claim, "confidence": C.get("confidence"), "runs_needed": n_runs} if p_claim else None,
               "seed": C["seed"], "dispersions": pedigree(C), "unsourced": unsourced(C),
               "interpretations": interpretations([base / f"run_{r['k']:04d}" for r in runs if not r.get("failed")],
                                                  json.loads((DATA / f"{C['scenario']}.json").read_text()).get("metrics", []))}
        write_text(base / "summary.json", json.dumps(res, indent=1))
        # a sweep keeps only what its figures need: summary.json; run_0001 stays as the campaign's
        # provenance (its manifest names the engine and the inputs, so `adcs results stale` judges it)
        if not getattr(a, "keep_runs", False):
            prune_runs(base, runs)
        rows[cid] = res
        print(f"{cid}: {len(runs) - nfail}/{n_runs} runs flown, {nfail} failed, in {time.time() - t0:.0f} s wall")
    S(4)
    campaign_ledger()
    return failed_total


def comparison_sentence(rows):
    """What the ledger says of the two sides' run counts and pass rates, from the data's own numbers: the run
    counts per campaign, and on how many judged metrics each side's pass rate is the lower (the more
    conservative there). Nothing is claimed that the numbers do not show."""
    out = []
    counts = {}
    for r in rows:
        if r.get("matlab_runs") is not None and r.get("engine_runs") is not None:
            counts[r["campaign"]] = (r["matlab_runs"], r["engine_runs"])
    if counts:
        if all(m == e for m, e in counts.values()):
            out.append("The two sides flew the same run count in every campaign they share.")
        else:
            uneq = "; ".join(f"{c}: MATLAB twin {m}, engine {e}" for c, (m, e) in sorted(counts.items()) if m != e)
            out.append(f"The run counts are not the same on both sides ({uneq}), so pass rates and spreads compare samples of different size.")
    judged = [r for r in rows if r.get("matlab_pass_rate") is not None and r.get("engine_pass_rate") is not None]
    if judged:
        lower = sum(r["engine_pass_rate"] < r["matlab_pass_rate"] for r in judged)
        higher = sum(r["engine_pass_rate"] > r["matlab_pass_rate"] for r in judged)
        equal = len(judged) - lower - higher
        parts = []
        if lower:
            parts.append(f"lower than the twin's on {lower} (the engine the more conservative there)")
        if higher:
            parts.append(f"higher on {higher} (the MATLAB twin the more conservative there)")
        if equal:
            parts.append(f"equal on {equal}")
        out.append(f"Of the {len(judged)} judged metrics that both sides report, the engine's pass rate is " + ", ".join(parts) + ".")
    return out


def pass_pct(p):
    """A pass rate as the ledger prints it: floored at one decimal, so a campaign any run failed never reads 100 %
    (1106 of 1109 is 99.7 %, not "100 %"); 100 % only when every run passed."""
    if p is None:
        return "—"
    if p >= 1:
        return "100 %"
    tenths = min(math.floor(round(1000 * p, 6)), 999)
    return f"{tenths / 10:.1f} %"


def campaign_ledger(announce=False):
    """results/ENGINE_CAMPAIGNS.md: every campaign, engine vs MATLAB twin, requirement metrics.
    `announce`: say its own steps (when it is the command, not the last step of `campaign`)."""
    S = Steps("engine.py", "campaign-ledger", show=announce)
    S(1)
    fmt = lambda x: "—" if x is None else (f"{x:.4g}" if isinstance(x, (int, float)) else str(x))
    pr = pass_pct
    L = ["# Monte Carlo and edge-case campaigns: Rust engine vs MATLAB twin", "",
         "Owner: Agastya. `tools/engine.py campaign` flies every campaign of `campaigns/*.toml` on the Rust engine",
         "(POP in the loop, C flight software behind the byte HAL) with the draws of `asils.campaign.draw`:",
         "the same dispersions, bounds, run count and per-run seeds (seed + 7919 k). Edge campaigns put each",
         "dispersion at its low and high bound one at a time, then, for each judged requirement, every dispersion at the corner the seeded search found adverse for it (A9, tools/sensitivity.py).", "",
         "Two differences are by design and are named, not hidden: the random streams (Mersenne twister vs",
         "SplitMix64 / Python) so MC realisations differ and only distributions compare; and the flight software",
         "on the engine keeps the NOMINAL (ground-calibrated) inertia while the plant is dispersed, whereas the",
         "MATLAB twin's control laws read the dispersed inertia.", ""]
    head_end = len(L)
    allrows = []
    for cid in sorted(p.stem for p in CAMP.glob("*.json")):
        e, m = ENG / "campaigns" / cid / "summary.json", TWIN / cid / "summary.json"
        if not e.exists():
            continue
        E = json.loads(e.read_text())
        M = json.loads(m.read_text()) if m.exists() else {"stats": []}
        ms = {s["id"]: s for s in (M["stats"] if isinstance(M["stats"], list) else [M["stats"]])}
        C = json.loads((CAMP / f"{cid}.json").read_text())
        L += [f"## {cid} — {C['scenario']} on {C['case']} ({C.get('type', 'montecarlo')}, {E['runs']} runs)", "", C.get("what", ""), "",
              f"Seed {C['seed']}, a stream of its own (A16). " + pedigree_sentence(cid, C), "",
              "| metric | req | MATLAB mean ± std [min, max] | MATLAB pass | engine mean ± std [min, max] | engine pass |", "|---|---:|---|---:|---|---:|"]
        for s in E["stats"]:
            t = ms.get(s["id"], {})
            if s.get("req") is None and s["id"] not in ("power_mean", "detumble_time", "wheel_momentum_peak"):
                continue
            mm = lambda z: "—" if z.get("mean") is None else f"{z['mean']:.4g} ± {z.get('std', 0):.3g} [{z['min']:.4g}, {z['max']:.4g}]"
            L.append(f"| {s['id']} ({s['unit']}) | {fmt(s.get('req'))} | {mm(t) if t else '—'} | {pr(t.get('pass_rate')) if t else '—'} | {mm(s)} | {pr(s.get('pass_rate'))} |")
            allrows.append({"campaign": cid, "metric": s["id"], "req": s.get("req"), "matlab_runs": M.get("runs") if t else None, "engine_runs": E["runs"],
                            "matlab_pass_rate": t.get("pass_rate"), "engine_pass_rate": s.get("pass_rate"),
                            "matlab_mean": t.get("mean"), "engine_mean": s.get("mean"), "matlab_std": t.get("std"), "engine_std": s.get("std")})
        if E.get("interpretations"):
            L += ["", "ECSS-E-ST-60-10C interpretations of the error metrics (engine): temporal = the statistic in each run, worst run;",
                  "ensemble = the quantile across runs at each instant, worst instant; mixed = the quantile of every sample pooled.", "",
                  "| metric | statistic | runs | temporal | ensemble | mixed |", "|---|---|---:|---:|---:|---:|"]
            for x in E["interpretations"]:
                L.append(f"| {x['id']} | {x['statistic']} | {x['runs']} | {fmt(x['temporal'])} | {fmt(x['ensemble'])} | {fmt(x['mixed'])} |")
        if E.get("type") == "edge":
            req_ids = [s["id"] for s in E["stats"] if s.get("req") is not None]
            L += ["", "Edge runs (requirement metrics; run 2j-1 low / 2j high bound of dispersion j, run 2n + j the searched adverse corner of the j-th judged requirement):", "",
                  "| run | case | " + " | ".join(f"{i} MATLAB / engine" for i in req_ids) + " |", "|---|---|" + "---|" * len(req_ids)]
            kinds = [x["kind"] for x in (C["dispersions"] if isinstance(C["dispersions"], list) else [C["dispersions"]])]
            for r in E["per_run"]:
                k = r["k"]
                j = (k + 1) // 2
                lab = f"{kinds[j - 1]} {'high' if k % 2 == 0 else 'low'}" if j <= len(kinds) else f"adverse for {(r.get('draws') or {}).get('adverse_for', 'a requirement')}"
                cells = []
                for i in req_ids:
                    ev = next((x.get("value") for x in r["metrics"] if x["id"] == i), None)
                    mv = ms.get(i, {}).get("values", [None] * k)
                    mv = mv[k - 1] if len(mv) >= k else None
                    cells.append(f"{fmt(mv)} / {fmt(ev)}")
                L.append(f"| {k} | {lab} | " + " | ".join(cells) + " |")
        L.append("")
    L[head_end:head_end] = comparison_sentence(allrows) + [""]
    two = OUT / "engine_twosample.json"
    if two.exists():            # the two-sample campaign (tools/engine_twosample.py), when it has been flown
        import engine_twosample
        L += engine_twosample.section(json.loads(two.read_text()))
    OUT.mkdir(exist_ok=True)
    S(2)
    write_text(OUT / "engine_campaigns.json", json.dumps(allrows, indent=1))
    write_text(OUT / "ENGINE_CAMPAIGNS.md", "\n".join(L) + "\n")
    print("wrote results/ENGINE_CAMPAIGNS.md")
