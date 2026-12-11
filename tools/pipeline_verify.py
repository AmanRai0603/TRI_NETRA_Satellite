"""The loop's verification nodes: select, faults (single faults counted in selection), dispatch, Monte Carlo, robustness, the Floquet certificate, every solution family's mission, soft OILS.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "tools"))
import json, math, os, shutil, subprocess, time
import engine as E
from common import write_bytes, write_text
from design_call import Buf, call, orbit_period as design_period, take
from pipeline_base import BIN, LAMBDA_MAX, MS, P, PIPE, ROOT, SCALE_MAX, SLOT, UP, cls, jl_, split_alg, usable, write
from pipeline_design import EVENT_BUFS, PARTS, events, node_key


MASS_LIMITS = ("mass", "malloc")
NO_ELECTRONICS = "budget: mass_kg not closed: electronics, harness and brackets not stated"


def node_select(case, res, sizing, modes, families, faults=None):
    """Score every family on the modes and the budget, count the fault campaign when there is one
    (node faults; select.fault_policy), and pick by the registry's rule (select_pick)."""
    req = sizing["demand"]["req"]
    out = {}
    for fa in families:
        acts = fa["actuators"] if isinstance(fa["actuators"], list) else [fa["actuators"]]
        bud = sizing["families"][fa["id"]]
        per_mode, gaps, over = {}, [], []
        for M in modes:
            cands = [r for (m, oid), r in res.items() if m == M["id"] and usable(next(x for x in M["options"] if x["id"] == oid), acts)]
            cands.sort(key=lambda z: (not z["feasible"], len(z["failing"]), z["objective"] if z["objective"] is not None else math.inf))
            best = cands[0] if cands else None
            per_mode[M["id"]] = best and {"option": best["option"], "alg": best["alg"], "feasible": best["feasible"], "failing": best["failing"],
                                          "objective": best["objective"], "objective_id": best["objective_id"], "algorithms": best["algorithms"],
                                          "metrics": best["metrics"], "violation": best.get("violation", {})}
            if not best or not best["feasible"]:
                gaps.append(f"{M['id']}: " + (", ".join(f"{a} ({b})" for a, b in best["failing"].items()) if best else "no option"))
        # the case's requirements, then what the platform allocates (resources.*), each when stated
        for key, name in (("mass", "mass_kg"), ("vol", "volume_L"), ("malloc", "mass_kg"), ("valloc", "volume_L"), ("palloc", "power_W"), ("ppk", "power_peak_W")):
            lim = req.get(key)
            if lim is not None and bud[name] > lim:
                over.append(bud[name] / lim - 1 if lim > 0 else 10.0)
                gaps.append(f"budget: {name} {bud[name]:.3g} > {lim:g}" + (f" (resources.{key})" if key.endswith("alloc") else ""))
        # S12.13 (Y3): the mass budget closes only with the electronics, harness and brackets stated by a datasheet; a sizing that
        # says "not stated" (null) cannot be called inside a stated mass limit (a stored sizing from before S12.13 has no such key)
        if "electronics_harness_kg" in bud and bud["electronics_harness_kg"] is None and any(req.get(k) is not None for k in MASS_LIMITS):
            gaps.append(NO_ELECTRONICS)
        out[fa["id"]] = {"role": fa["role"], "simplicity": fa.get("simplicity", 9), "label": fa["label"], "feasible": not gaps, "gaps": gaps,
                         "modes": per_mode, "budget": {k: bud[k] for k in ("mass_kg", "power_W", "volume_L") + (("electronics_harness_kg",) if "electronics_harness_kg" in bud else ())}, "product": bud["product"],
                         "budget_over": over}
    return select_pick(case, out, faults)


FAULT_PREFIX = "fault: "
NO_OPTION = 10.0        # the shortfall of a mode no option flies, or of a metric with no finite value (as node assess)


def fault_over(rec):
    """Each failed single fault's shortfall: its worst failing metric over the seeds, value/req - 1."""
    out = []
    for x in (rec or {}).get("faults", []):
        if not x.get("flown") or x.get("pass") is not False:
            continue
        w = 0.0
        for ms in x.get("metrics", {}).values():
            for m in ms:
                if m["id"] in x["failing"]:
                    v, q = m.get("value"), m.get("req")
                    w = max(w, (v / q - 1) if isinstance(v, (int, float)) and isinstance(q, (int, float)) and q > 0 and math.isfinite(v) else NO_OPTION)
        out.append(w)
    return out


def shortfall(v, policy):
    """How far a family is from feasible: the sum of its relative overshoots (value/req - 1) over the
    failing mode requirements, the budget lines it exceeds and, under fault_policy gap, the single
    faults it does not survive. A missing mode counts NO_OPTION."""
    viol = lambda pm: pm.get("violation") or {m: NO_OPTION for m in pm["failing"]}    # a record from before violations were kept
    tot = sum(sum(viol(pm).values()) if pm else NO_OPTION for pm in v["modes"].values() if not (pm and pm["feasible"]))
    tot += sum(v.get("budget_over", []))
    return tot + (sum(v.get("fault_over", [])) if policy == "gap" else 0.0)


def select_pick(case, out, faults=None, policy=None):
    """Count the fault campaign, then rank. out: each family's scores and its gaps from the modes and
    the budget (a fault gap from an earlier count is dropped first, so a stored selection can be
    counted again). faults: node faults' record, or None before the campaign has flown.

    select.fault_policy (nodes.json): "gap" -- a fault the family does not survive is a gap like any
    other, so the family is not feasible; "rank" -- fault gaps leave feasibility alone and lead both
    rankings (fewest failed faults first). A family of a role the campaign flies that has no fault
    record is refused, never counted as surviving."""
    sp = P("select")
    policy = policy or sp["fault_policy"]
    if policy not in ("gap", "rank"):
        raise SystemExit(f"select: fault_policy {policy!r}: 'gap' or 'rank'")
    roles = P("faults")["roles"]
    for f, v in out.items():
        base = [g for g in v["gaps"] if not g.startswith(FAULT_PREFIX)]
        fg = []
        if faults is not None and v["role"] in roles:
            rec = faults["families"].get(f)
            if rec is None:
                raise SystemExit(f"select: {case}/{f}: the fault campaign flies role {v['role']} but has no record of this family")
            fg = list(rec["gaps"])
            v["fault_over"] = fault_over(rec)
        v["fault_gaps"] = fg
        v["gaps"] = base + (fg if policy == "gap" else [])
        v["feasible"] = not v["gaps"]
        v["shortfall"] = 0.0 if v["feasible"] else round(shortfall(v, policy), 6)
        v.pop("rank", None)
    lead = (lambda f: (len(out[f]["fault_gaps"]),)) if policy == "rank" else (lambda f: ())
    rank_f = lambda f: lead(f) + tuple(out[f]["simplicity"] if k == "simplicity" else out[f]["budget"][k] for k in sp["rank_feasible"])
    rank_i = lambda f: lead(f) + tuple(len(out[f]["gaps"]) if k == "gap_count" else shortfall(out[f], policy) if k == "shortfall" else out[f]["budget"][k] for k in sp["rank_infeasible"])

    def pick_of(role):
        fs = [f for f in out if out[f]["role"] == role]
        feas = sorted((f for f in fs if out[f]["feasible"]), key=rank_f)
        if feas:
            return feas[0], "feasible", feas
        return (min(fs, key=rank_i) if fs else None), "closest (not feasible)", []

    pick, status, ranked = pick_of(sp["select_role"])
    bench, bstatus, branked = pick_of(sp["compare_role"])
    for i, f in enumerate(ranked):
        out[f]["rank"] = i + 1
    for i, f in enumerate(branked):
        out[f]["rank"] = i + 1
    rule = f"least {', then '.join(sp['rank_feasible'])} among feasible {sp['select_role']} families"
    if faults is not None:
        rule += ("; a single fault the family does not survive is a gap (select.fault_policy gap)" if policy == "gap"
                 else "; fewest failed single faults first, a fault gap does not make a family infeasible (select.fault_policy rank)")
    return {"case": case, "selected": pick, "status": status, "benchmark": bench, "benchmark_status": bstatus,
            "rule": rule, "fault_policy": policy if faults is not None else None, "families": out}


# ---------------------------------------------------------------- node faults (B2.6)
FAULT_KINDS = ("rotor_fail", "gimbal_stuck", "st_head_fail", "coil_fail", "gyro_bias_step", "gps_outage", "rcs_valve_fail", "mag_fail")


def units(fill):
    """What a product carries, counted as the engine counts it (adcs-sim product.rs): the units a
    single fault can name."""
    n = {"coils": 0, "rotors": 0, "gimbals": 0, "st_heads": 0, "gyros": 0, "gnss": 0, "magnetometers": 0, "rcs_couples": 0}
    for x in fill:
        sl = x["slot"]
        if sl == "coils":
            n["coils"] += len(x["axes_body"])
        elif sl in ("wheels", "rings"):
            n["rotors"] += len(x["axes_body"])
        elif sl in ("cmg", "vscmg"):
            n["rotors"] += len(x["spin_axes_body"])
            n["gimbals"] += len(x["gimbal_axes_body"])
        elif sl == "star_tracker":
            n["st_heads"] += len(x["boresights_body"]) if "boresights_body" in x else 1
        elif sl == "gyro":
            n["gyros"] += 1
        elif sl == "gnss":
            n["gnss"] += 1
        elif sl == "magnetometer":
            n["magnetometers"] += 1
        elif sl == "rcs":
            n["rcs_couples"] += 6           # the engine models 12 thrusters, six couples
    return n


def fault_set(fill, spec, t_s):
    """The single faults of the set (nodes.json faults.set) the product can carry, each injected at
    t_s; a fault whose unit count is below its min_units is skipped and says why. A kind the engine
    does not inject, a unit name that is not one, or an index the product does not have is refused.
    Returns (faults to fly, skipped)."""
    have = units(fill)
    fly, skipped = [], []
    for f in spec:
        if f["kind"] not in FAULT_KINDS:
            raise SystemExit(f"faults: kind {f['kind']!r} is not a fault the engine injects ({', '.join(FAULT_KINDS)})")
        if f["needs"] not in have:
            raise SystemExit(f"faults: {f['kind']} needs {f['needs']!r}, not a unit ({', '.join(have)})")
        need = f.get("min_units", 1)
        if have[f["needs"]] < need:
            skipped.append({"kind": f["kind"], "flown": False, "skipped": f"{have[f['needs']]} {f['needs']}, needs {need}"})
            continue
        if "index" in f and not 1 <= f["index"] <= have[f["needs"]]:
            raise SystemExit(f"faults: {f['kind']} index {f['index']}: the product has {f['needs']} 1 to {have[f['needs']]}")
        x = {k: v for k, v in f.items() if k not in ("needs", "min_units", "duration_s")}
        x["t_s"] = float(t_s)
        if "duration_s" in f:
            x["end_s"] = float(t_s + f["duration_s"])
        fly.append(x)
    return fly, skipped


def fault_verdict(nominal, faulted):
    """The pass rule (nodes.json faults.rules): on every seed, every requirement metric that passes in
    the fault-free run still passes under the fault; a faulted run that does not fly fails. nominal,
    faulted: {seed: [metrics] or None when the run did not fly}. A seed whose fault-free run did not
    fly cannot be judged and fails the fault. Returns (passes, failing ids, ids that fail without the
    fault too)."""
    failing, also = [], []
    for sd, nm in nominal.items():
        fm = faulted.get(sd)
        if nm is None:
            failing.append("fault-free run did not fly")
            continue
        if fm is None:
            failing.append("did not fly")
            continue
        fv = {m["id"]: m.get("pass") for m in fm}
        for m in nm:
            if m.get("pass") == 1 and fv.get(m["id"]) != 1:
                failing.append(m["id"])
            elif m.get("pass") == 0:
                also.append(m["id"])
    dedup = lambda xs: list(dict.fromkeys(xs))
    return not failing, dedup(failing), dedup(also)


def fault_gaps(rec):
    """One gap per single fault the family does not survive: "fault: <kind>: <failing metrics>"."""
    return [f"{FAULT_PREFIX}{x['kind']}: {', '.join(x['failing'])}" for x in rec["faults"] if x.get("flown") and not x["pass"]]


def orbit_period(case):
    """The case's orbit period: env_case_orbit's, asked of the engine (design_call.orbit_period)."""
    return design_period(E.case_value(case, "orbit.alt"))


def node_faults(case, sel, sized, modes, build, jobs, seeds=None, base=None):
    """Node faults: every family of the campaign's roles flies its mission (mission_scenario: its best
    option and algorithms per mode) once fault-free and once per single fault its product can carry,
    each fault injected lead_orbits before the requirement window (the mission's last half orbit)
    opens. Runs are cached like the matrix's."""
    import concurrent.futures as cf
    from pipeline_base import CACHE, case_bytes, sha
    from pipeline_design import product_blob, run_job
    FP = P("faults")
    seeds = seeds or FP["seeds"]
    T = orbit_period(case)
    base = base or PIPE / case / "faults"
    creq = case_bytes(case)
    out, runs = {}, []

    def job(fam, s_, tag, prod, parts):
        sp = base / fam / f"{tag}.json"
        write(sp, s_)
        keys = {}
        for sd in seeds:
            k = sha(s_, prod, parts, sd, "c", build, creq)
            keys[sd] = k
            runs.append((k, sp, case, sd, "c", sized))
        return keys

    for f, F in sel["families"].items():
        if F["role"] not in FP["roles"]:
            continue
        scen = mission_scenario(case, sel, f, modes)[0]
        t_f = round(scen["time"]["duration_s"] - (0.5 + FP["lead_orbits"]) * T)
        prod, parts = product_blob(sized, scen["product"])
        fly, skipped = fault_set(prod["fill"], FP["set"], t_f)
        rec = {"product": scen["product"], "units": units(prod["fill"]), "t_s": t_f, "faults": [],
               "_nominal": job(f, scen, "nominal", prod, parts)}
        for x in fly:
            s_ = dict(scen, id=f"{scen['id']}__fault_{x['kind']}", faults=[x])
            rec["faults"].append({**x, "flown": True, "_keys": job(f, s_, x["kind"], prod, parts)})
        rec["faults"] += skipped
        out[f] = rec
    todo = list({r[0]: r for r in runs if not (CACHE / r[0] / "manifest.json").exists()}.values())
    t0 = time.time()
    with cf.ProcessPoolExecutor(jobs) as ex:
        for k, rc, txt in ex.map(run_job, todo):
            if rc:
                print(f"  [FAIL] fault run {k}: {txt.splitlines()[-1] if txt else ''}")

    def man(k):
        q = CACHE / k / "manifest.json"
        return json.loads(q.read_text())["metrics"] if q.exists() else None
    for f, rec in out.items():
        nom = {sd: man(k) for sd, k in rec.pop("_nominal").items()}
        rec["nominal"] = {str(sd): m for sd, m in nom.items()}
        for x in rec["faults"]:
            if x.get("flown"):
                fm = {sd: man(k) for sd, k in x.pop("_keys").items()}
                x["pass"], x["failing"], x["also_fails_without_fault"] = fault_verdict(nom, fm)
                x["metrics"] = {str(sd): m for sd, m in fm.items()}
        rec["gaps"] = fault_gaps(rec)
        flown = [x for x in rec["faults"] if x.get("flown")]
        print(f"  faults: {f}: {sum(x['pass'] for x in flown)}/{len(flown)} single faults survived" + "".join(f"; {g}" for g in rec["gaps"]))
    res = {"case": case, "seeds": seeds, "lead_orbits": FP["lead_orbits"], "set": FP["set"], "roles": FP["roles"],
           "rule": "on every seed, every requirement metric that passes fault-free still passes under the fault", "families": out}
    write(base.parent / "faults.json", res)
    print(f"  faults: {len(runs)} runs ({len(todo)} flown) in {time.time() - t0:.0f} s")
    return res


def mission_scenario(case, sel, fam, modes):
    """The family's mission (detumble -> Sun acquisition -> nadir by schedule) with its best option and
    algorithms per mode from select: the scenario node dispatch packages and node faults injects into."""
    F = sel["families"][fam]
    meth = {m: F["modes"][m]["option"] for m in F["modes"] if F["modes"][m]}
    Mby = {M["id"]: M for M in modes}
    opt = lambda m: next(o for o in Mby[m]["options"] if o["id"] == meth[m])
    algs, dt = {}, 0.2
    tune = {}
    for m in meth:
        algs.update({k: v for k, v in (F["modes"][m].get("algorithms") or {}).items() if k in (SLOT.get((m, meth[m])),)})
        if m in ("sun_acquisition", "nadir_pointing"):          # the mission flies these two: their tuned gains
            tune.update(split_alg(F["modes"][m].get("alg"))[1])
        dt = min(dt, opt(m)["dt_s"])
    det, acq, fine = opt("detumble"), opt("sun_acquisition"), opt("nadir_pointing")
    T = orbit_period(case)
    # a coils-only nadir starts from the Sun spin: the despin and the magnetic capture take about two orbits
    DP = P("dispatch"); coils = "coils_only" if fine["fsw_mode"] == "nadir_mtq" else "rotors"
    scen = {"schema": "adcs-scenario/1", "id": f"dispatch_{case}_{fam}", "case": case, "product": f"SZ-{case}-{fam}",
            "label": f"{case} — dispatched {fam}: {det['fsw_mode']} -> {acq['fsw_mode']} (auto) -> {fine['fsw_mode']} (schedule)",
            "time": {"duration_s": round((DP["nadir_at_orbits"] + DP["nadir_orbits"][coils]) * T), "dt_s": dt, "record_dt_s": 1.0},
            "initial": {"attitude": {"kind": "random"}, "rate": {"kind": "random_direction", "magnitude_deg_s": "case:mission.w0"}},
            "fsw": {"start_mode": det["fsw_mode"], "auto_next": acq["fsw_mode"], "guidance": {"kind": "nadir"}, "algorithms": algs,
                    "schedule": [{"t_s": round(DP["nadir_at_orbits"] * T), "mode": fine["fsw_mode"]}],
                    "rcs_dump": 1.0 if fine.get("dump") == "rcs" else 0.0, **({"dump_gain": 0.03} if fine["actuator"] == "fmr" else {}), **tune},
            "metrics": [{"id": "detumble_time", "kind": "time_to_rate", "rate_threshold_deg_s": 0.5, "hold_s": 600.0, "end_at_mode_exit": True, "requirement": "req.detumble"},
                        {"id": "ape_los_p9973", "kind": "ape_los", "window": "last_half_orbit", "statistic": "p99.73", "requirement": "req.ape"},
                        {"id": "ake_los_p9973", "kind": "ake_los", "window": "last_half_orbit", "statistic": "p99.73", "requirement": "req.ake"},
                        {"id": "power_mean", "kind": "power_mean", "requirement": "req.pavg", "window": "all"},
                        {"id": "power_peak", "kind": "power_peak", "window": "all"},
                        {"id": "propellant", "kind": "propellant", "window": "all"}]}
    return scen, meth, algs, (det, acq, fine)


def node_dispatch(case, sel, sized, modes, build, fam=None):
    """The selected family goes to dist/dispatch/<case>/<family>/converged; any other family (node
    family_missions) is packaged the same way under matlab_sils/store/pipeline/<case>/families/<family>/."""
    fam = fam or sel["selected"]
    chosen = fam == sel["selected"]
    F = sel["families"][fam]
    scen, meth, algs, (det, acq, fine) = mission_scenario(case, sel, fam, modes)
    dd = ROOT / "dist" / "dispatch" / case / fam / "converged" if chosen else PIPE / case / "families" / fam / "package"
    chk = PIPE / case / "dispatch" if chosen else PIPE / case / "families" / fam / "dispatch"
    if dd.exists():
        shutil.rmtree(dd)
    (dd / "fsw").mkdir(parents=True)
    sp = dd / "mission_scenario.json"
    write_text(sp, json.dumps(scen, indent=1))
    for f in ("products", "parts"):
        shutil.copytree(sized / f, dd / "sized" / f)
    write_bytes(dd / "sized" / "sizing.json", (sized / "sizing.json").read_bytes())
    env = dict(os.environ, ADCS_SIZED_DIR=str(sized))
    case_csv = str(MS / "cases" / f"{case}.csv")
    blob = dd / "fsw" / "adcs_fswcfg.bin"
    subprocess.run([str(BIN), "params", str(sp), "--case", case_csv, "--out", str(blob)], cwd=MS, env=env, check=True, capture_output=True)
    import fswcfg
    write_text(dd / "fsw" / "adcs_fswcfg.json", json.dumps(fswcfg.decode(blob.read_bytes()), indent=1))
    res = {}
    for impl in ("c", "rust"):
        out = chk / impl
        p = subprocess.run([str(BIN), "run", str(sp), "--case", case_csv, "--fsw", impl, "--out", str(out), "--quiet"], cwd=MS, env=env, capture_output=True, text=True)
        man = json.loads((out / "manifest.json").read_text()) if p.returncode == 0 else {}
        res[impl] = {"rc": p.returncode, "build_id": man.get("fsw", {}).get("build_id"), "metrics": man.get("metrics"), "mode_log": man.get("mode_log")}
    same = False
    a, b = chk / "c" / "channels.csv", chk / "rust" / "channels.csv"
    if a.exists() and b.exists():
        same = a.read_bytes() == b.read_bytes()
    res["c_equals_rust_bitwise"] = same
    write_text(dd / "engine_check.json", json.dumps(res, indent=1))
    ms = ", ".join(f"{m} = {meth[m]}" for m in meth)
    sens = [f["slot"] for f in json.loads((sized / "products" / f"SZ-{case}-{fam}.json").read_text())["fill"]]
    write_text(dd / "BUILD.md", f"""# Flight configuration: {case} / {fam}

Owner: Agastya. Generated by `tools/pipeline.py` (node `dispatch`) from the converged design loop
(`matlab_sils/store/pipeline/{case}/selection.json`; this family: **{'selected, ' if chosen else 'not selected, '}{'feasible' if F['feasible'] else 'not feasible'}**).
The MATLAB solution pipeline's package for this family is the parent folder.

- `sized/`: the converged sized parts and products (adcs-design), `sizing.json` with the demand and the knobs.
- `fsw/adcs_fswcfg.bin`: the adcs-fswcfg/1 blob the flight software boots from; `fsw/adcs_fswcfg.json` decodes it.
- `mission_scenario.json`: {det['fsw_mode']} at boot, {acq['fsw_mode']} when detumble completes, {fine['fsw_mode']} by schedule at 2 orbits.
- Methods per mode: {ms}. Algorithms chosen by the loop: {json.dumps(algs) if algs else 'registry defaults'}.
- Units fitted: {', '.join(sens)}.

Build: `make -C fsw` (C, libadcs_fsw.a) or `cd fsw-rs && cargo build --release --no-default-features --features cabi
--target thumbv7em-none-eabihf` (Rust, same ABI). C and Rust on the engine, same blob: bit-identical = {same}.
Soft OILS of this configuration: `results/DESIGN_{case}.md`. Real OILS: `adcs run mission_scenario.json --fsw tcp:<obc>:<port> --realtime`.
""")
    print(f"  dispatch: {fam} -> {dd.relative_to(ROOT)} (C = Rust bitwise: {same})")
    return {"family": fam, "selected": chosen, "dir": str(dd.relative_to(ROOT)), "check_dir": str(chk.relative_to(ROOT)), "scenario": str(sp),
            "check": res, "methods": meth, "algorithms": algs}


MC_SEED = 20260929     # the design loop's Monte Carlo seed (each run draws from seed + run)


def case_dispersions(case, defaults=None):
    """The design loop's Monte Carlo dispersions, generated from the case (catalogue/dispersions.toml):
    the orbit draws centred on the case's orbit; the inertia and residual-dipole uncertainty from the
    case's mass.iunc / magnetic.dunc when stated, else the file's defaults. A value the draw cannot
    use is refused by name."""
    import tomllib
    from common import case_values
    import from_design
    D = defaults or tomllib.loads(from_design.text("catalogue/dispersions.toml"))
    cv = case_values(case)
    for k in ("orbit.ltan", "orbit.alt", "magnetic.dres"):
        if k not in cv:
            raise SystemExit(f"mc: case {case} does not state {k}, which its Monte Carlo is centred on")
    iunc = cv.get("mass.iunc", D["inertia_frac"])
    if not 0.0 <= iunc < 1.0:
        raise SystemExit(f"mc: case {case} mass.iunc = {iunc}: a fraction from 0 to below 1")
    dres, dunc = cv["magnetic.dres"], cv.get("magnetic.dunc")
    if dunc is None:
        lo, hi = D["residual_dipole"]
    elif dres > 0.0 and dunc >= 0.0:
        lo, hi = max(0.0, 1.0 - dunc/dres), 1.0 + dunc/dres
    else:
        raise SystemExit(f"mc: case {case} magnetic.dunc = {dunc} A m^2 needs a positive magnetic.dres (it is {dres})")
    out = [{"kind": "inertia", "frac": iunc}, {"kind": "residual_dipole", "lo": lo, "hi": hi},
           {"kind": "ltan_h", "lo": cv["orbit.ltan"] - D["ltan_half_h"], "hi": cv["orbit.ltan"] + D["ltan_half_h"]},
           {"kind": "alt_km", "lo": cv["orbit.alt"] - D["alt_half_km"], "hi": cv["orbit.alt"] + D["alt_half_km"]}]
    return out + [dict(d) for d in D["dispersions"]]


def node_mc(case, disp, sized, runs, jobs, base=None):
    """Monte Carlo of the dispatched mission: dispersions generated from the case (case_dispersions),
    per-run seeds, on the converged product."""
    C = {"id": f"mc_dispatch_{case}", "case": case, "seed": MC_SEED, "runs": runs, "type": "montecarlo",
         "dispersions": case_dispersions(case)}
    base = base or PIPE / case / "mc"
    # a Monte Carlo starts empty: no earlier run is read as this one's; the earlier pass's failing runs are kept beside it (Y6)
    keep_previous_pass(base)
    env_dir = str(sized)
    jobs_ = []
    draws = {}
    for k in range(1, runs + 1):
        sets, d = E.draw(C, k)
        draws[k] = d
        jobs_.append((k, sets, base / f"run_{k:04d}"))

    def one(j):
        k, sets, out = j
        cmd = [str(BIN), "run", disp["scenario"], "--case", str(MS / "cases" / f"{case}.csv"), "--seed", str(C["seed"] + 7919 * k), "--out", str(out), "--quiet"]
        for s in sets:
            cmd += ["--set", s]
        return k, subprocess.run(cmd, cwd=MS, env=dict(os.environ, ADCS_SIZED_DIR=env_dir), capture_output=True, text=True).returncode

    import concurrent.futures as tf
    bad = set()
    with tf.ThreadPoolExecutor(jobs) as ex:
        for k, rc in ex.map(one, jobs_):
            if rc:
                bad.add(k)
                print(f"  [FAIL] mc run {k}")
    rr = []
    for k in range(1, runs + 1):
        f = base / f"run_{k:04d}" / "manifest.json"
        if k in bad or not f.exists():      # a run that failed to fly counts as failed, never dropped
            rr.append({"k": k, "failed": True, "metrics": [], "draws": draws[k]})
        else:
            rr.append({"k": k, "metrics": json.loads(f.read_text())["metrics"], "draws": draws[k]})
    nfail = sum(1 for r in rr if r.get("failed"))
    res = {"schema": "adcs-campaign-result/1", "id": C["id"], "case": case, "runs": len(rr) - nfail, "failed_runs": nfail,
           "dispersions": [d["kind"] for d in C["dispersions"]],
           "stats": E.summarise(rr), "per_run": rr}
    write(base / "summary.json", res)
    print(f"  mc: {len(rr) - nfail}/{runs} runs of the dispatched mission flown, {nfail} failed" + ("" if disp.get("selected", True) else f" ({disp['family']})"))
    return res


CAPTURE = "fsw_param_capture_deg"       # the fine loop's capture angle: the fine class's gross boundary (S13.10, Y6)


def gross_boundary(klass):
    """The value [deg] beyond which a failing run of a performance requirement in degrees is gross, not an authority shortfall
    (S13.10, Y6; looprules' loop_robust_gross): for the fine class the fine loop's capture angle, which the design states
    (beyond it the guidance has left the fine states). The coarse class states none: None, its failures not classed (the
    loop says so; no boundary is invented)."""
    if klass != "fine":
        return None
    v = json.loads((MS / "data" / "stated.json").read_text())["value"].get(CAPTURE)
    if not isinstance(v, (int, float)):
        raise SystemExit(f"robustness: the design states no {CAPTURE}, the fine class's gross boundary (Y6)")
    return float(v)


def failing_values(x):
    """The values of a Monte Carlo row's failing runs (over the requirement, or no number); None when the row carries no
    values to class (every performance requirement is an upper limit)."""
    req, vals = x.get("req"), x.get("values")
    if req is None or vals is None:
        return None
    return [v if isinstance(v, (int, float)) else float("nan") for v in vals
            if not (isinstance(v, (int, float)) and math.isfinite(v) and v <= req)]


def worst_rate(fails, klass):
    """The worst pass rate of the failing requirements of a class (1.0 when none of the class fails)."""
    r = [x["pass_rate"] for x in fails if cls(x["id"]) == klass and isinstance(x.get("pass_rate"), (int, float))]
    return min(r) if r else 1.0


def classify(fails, boundary):
    """(perf_marginal, gross runs, worst gross value, a note): a performance failure in degrees is classed run by run against
    the boundary by the design (loop_robust_gross); one with no values, or in another unit, is not an angle and counts as
    marginal."""
    marginal, gross, worst, note = False, 0, None, ""
    perf = [x for x in fails if cls(x["id"]) == "performance"]
    for x in perf:
        fv = failing_values(x)
        if fv is None or x.get("unit") != "deg":
            marginal = True
            continue
        if boundary is None:
            marginal = True
            note = " (no gross boundary stated for this class: its failures are not classed, Y6)"
            continue
        for v in fv:
            if call("looprules::loop_robust_gross", v, boundary)[0] == 1.0:
                gross += 1
                if worst is None or not math.isfinite(v) or (math.isfinite(worst) and v > worst):
                    worst = v
            else:
                marginal = True
    if not perf:
        marginal = True
    return marginal, gross, worst, note


def node_robust(sel, fails, knobs, history, size=None):
    """Node mc's feedback: the Monte Carlo of the dispatched mission fails a requirement in some
    dispersed run. The selected family's lever for that failure class is moved and the lever that
    works against it is closed, then the loop runs on from these knobs (design_loop_robustness,
    design/looprules.pc, asked through the engine). S13.10 (Y6): a performance failure whose every failing run is gross
    (beyond the class's boundary, gross_boundary) raises no authority; a lever an earlier move closed (node_robust_check) is
    not moved again; with `size` (knobs -> the sizing), each move is sized and one that takes the family over a stated mass
    limit (req.mass, resources.malloc) is blocked and the family reported infeasible with that cause (DR-design-006). The
    moves made are kept in history['_robust_last'] with the worst pass rate of their class, for the next pass's check."""
    k = json.loads(json.dumps(knobs))
    f = sel["selected"]
    changes, blocked = [], []
    kinds = {cls(x["id"]) for x in fails}
    sc = k.get("scale", {})
    num = lambda x: (True, float(x)) if isinstance(x, (int, float)) else (False, float("nan"))
    lam, fs, ms = num(k.get("fmr_lambda")), num(sc.get("fmr")), num(sc.get("mtqp"))
    boundary = gross_boundary(sel.get("class"))
    marginal, n_gross, worst, note = classify(fails, boundary)
    closed = lambda lever: bool(history.get(f"_robust_closed.{lever}"))
    args = ("power" in kinds, "performance" in kinds, "knowledge" in kinds, "fmr" in f, f == "mtq", sel["class"] == "fine",
            lam[0], lam[1], fs[0], fs[1], ms[0], ms[1], bool(k.get("star_tracker")), LAMBDA_MAX, SCALE_MAX, UP,
            marginal, closed("fmr_lambda"), closed("scale.fmr"), closed("scale.mtqp"), closed("star_tracker"),
            *[Buf([0] * 8) for _ in range(EVENT_BUFS)])
    out = take(call("looprules::loop_robust", *args), 1, *["buf"] * EVENT_BUFS)
    moves = []                  # (lever, old value or None, new value, class, the change in words)
    for kind, _i, p, a, b, _c, _f in events(out[1:], int(out[0])):
        part = PARTS[p] if p >= 0 else None
        if kind == "robust_lambda":
            lam0 = k.get("fmr_lambda")
            moves.append(("fmr_lambda", lam0, b, "power",
                          f"robustness ({f}): mean power fails in dispersed runs -> pump with more copper (lambda {(lam0 if lam0 is not None else a):g} -> {b:g} kg/W); lighter-pump lever closed"))
        elif kind == "robust_power":
            blocked.append(f"robustness ({f}): power fails in dispersed runs and no power lever is left")
        elif kind == "robust_authority":
            s0 = k.get("scale", {}).get(part)
            g = f"; {n_gross} gross run(s) beyond {boundary:g} deg named apart, not an authority shortfall (Y6)" if n_gross else ""
            moves.append((f"scale.{part}", s0, b, "performance",
                          f"robustness ({f}): performance fails in dispersed runs -> {part} authority x{(s0 if s0 is not None else 1.0):g} -> x{b:g}{g}{note}"))
        elif kind == "robust_performance":
            if part:
                k.setdefault("scale", {})
            blocked.append(f"robustness ({f}): performance fails in dispersed runs and no authority is left")
        elif kind == "robust_star_tracker":
            moves.append(("star_tracker", k.get("star_tracker"), True, "knowledge", f"robustness ({f}): knowledge fails in dispersed runs -> fit the star tracker"))
        elif kind == "robust_gross":
            blocked.append(f"robustness ({f}): performance fails in dispersed runs only beyond {boundary:g} deg ({n_gross} gross run(s), worst "
                           f"{worst:.4g} deg): a gross failure, not an authority shortfall; no authority asked (Y6)")
        elif kind == "robust_closed_lambda":
            blocked.append(f"robustness ({f}): power fails in dispersed runs and the pump's copper lever was closed when its move did not help (Y6)")
        elif kind == "robust_closed_authority":
            blocked.append(f"robustness ({f}): performance fails in dispersed runs and the {part} authority lever was closed when its move did not help (Y6)")
        elif kind == "robust_closed_star_tracker":
            blocked.append(f"robustness ({f}): knowledge fails in dispersed runs and the star-tracker lever was closed when its move did not help (Y6)")
        else:
            blocked.append(f"robustness ({f}): knowledge fails in dispersed runs with the star tracker fitted")
    req = (sel.get("demand") or {}).get("req") or {}
    limits = [(key, req[key]) for key in ("mass", "malloc") if isinstance(req.get(key), (int, float))]
    done = []
    for lever, old, new, klass, text in moves:
        trial = json.loads(json.dumps(k))
        put(trial, lever, new)
        if size is not None and limits:
            mass = size(trial)["families"][f]["mass_kg"]
            m = mass if isinstance(mass, (int, float)) else float("nan")
            over = [(key, lim) for key, lim in limits if call("looprules::loop_robust_budget", m, lim)[0] == 1.0]
            if over:
                why = "; ".join(f"mass_kg {m:.3g} > {lim:g} ({'req.mass' if key == 'mass' else 'resources.malloc'})" for key, lim in over)
                blocked.append(f"{text}: blocked, it breaks the mass budget ({why}); the family is infeasible with this cause (DR-design-006)")
                fam = (sel.get("families") or {}).get(f)
                if fam is not None:
                    fam["feasible"] = False
                    fam.setdefault("gaps", []).append(f"robustness: the move its Monte Carlo asks ({lever} -> {new}) breaks the mass budget ({why}) (DR-design-006)")
                continue
        k = trial
        changes.append(text)
        if lever == "fmr_lambda":
            history["_lam_up"] = True
            history["_closed_fmr_lambda"] = True
        elif lever.startswith("scale."):
            history[f"_closed_{lever}"] = True
        done.append({"lever": lever, "old": old, "new": new, "class": klass, "rate": worst_rate(fails, klass)})
    if done:
        history["_robust_last"] = done
    return k, changes, blocked


def put(k, lever, value):
    """Set (or, with None, remove) a knob by its lever's name: 'scale.<part>', 'fmr_lambda', 'star_tracker'."""
    if lever.startswith("scale."):
        d, key = k.setdefault("scale", {}), lever.split(".", 1)[1]
    else:
        d, key = k, lever
    if value is None:
        d.pop(key, None)
    else:
        d[key] = value


def node_robust_check(sel, fails, knobs, history):
    """S13.10 (Y6): did the last robustness move help? Each move of history['_robust_last'] is held to the worst pass rate of
    its class's failing requirements now (1.0 when none of the class fails) against the rate before it, by the design's
    loop_robust_helped (no gain is no help); a move that did not help is undone and its lever closed
    (history['_robust_closed.<lever>']). Returns (knobs, the undone moves in words)."""
    last = history.pop("_robust_last", None)
    k = json.loads(json.dumps(knobs))
    undone = []
    for mv in last or []:
        after = worst_rate(fails, mv["class"])
        if call("looprules::loop_robust_helped", mv["rate"], after)[0] == 1.0:
            continue
        put(k, mv["lever"], mv["old"])
        history[f"_robust_closed.{mv['lever']}"] = True
        was = mv["old"] if mv["old"] is not None else "unset"
        undone.append(f"robustness ({sel['selected']}): {mv['lever']} {was} -> {mv['new']} did not help (the worst {mv['class']} "
                      f"pass rate {100 * mv['rate']:.0f} % -> {100 * after:.0f} %): undone, lever closed (Y6)")
    return k, undone


def keep_previous_pass(base):
    """S13.10 (Y6): the previous pass's Monte Carlo is set aside as <name>_pass_<n> beside it before the next pass flies,
    its summary and every failing run kept (with run_0001, its provenance: engine_campaigns.prune_runs), the passing runs'
    folders removed. Returns the folder it was kept in, or None when there was none."""
    if not base.exists():
        return None
    n = 1
    while (base.parent / f"{base.name}_pass_{n}").exists():
        n += 1
    dest = base.parent / f"{base.name}_pass_{n}"
    s = base / "summary.json"
    runs = json.loads(s.read_text()).get("per_run", []) if s.exists() else []
    base.rename(dest)
    from engine_campaigns import prune_runs
    prune_runs(dest, runs)
    return dest


def node_certify(case):
    """Node certify (Celani 2026's method): Floquet multipliers of the coils-only nadir loop, every law."""
    import floquet
    r = floquet.certify(case)
    if r:
        print("  certify: " + ", ".join(f"{x['law']} |mu| {x['max_mu']:.3g}{'*' if x['dispatched'] else ''}" for x in r["laws"]))
    return r


def node_family_missions(case, sel, sized, modes, build, runs, jobs, disp, mc):
    """Every solution family, selected or not, flown as the dispatched mission (C and Rust) and by
    Monte Carlo, so each one's behaviour is on record: the selected one reuses its dispatch and mc."""
    out = {}
    for f, F in sel["families"].items():
        if F["role"] != P("family_missions")["role"]:
            continue
        if f == sel["selected"]:
            d, m = disp, mc
        else:
            d = node_dispatch(case, sel, sized, modes, build, fam=f)
            m = node_mc(case, d, sized, runs, jobs, base=PIPE / case / "families" / f / "mc") if runs else None
        out[f] = {"selected": f == sel["selected"], "feasible": F["feasible"], "gaps": F["gaps"], "fault_gaps": F.get("fault_gaps", []), "budget": F["budget"],
                  "methods": d["methods"], "algorithms": d["algorithms"], "package": d["dir"], "check_dir": d["check_dir"],
                  "c_equals_rust_bitwise": d["check"]["c_equals_rust_bitwise"],
                  "mission": {impl: d["check"][impl]["metrics"] for impl in ("c", "rust")},
                  "mode_log": d["check"]["c"].get("mode_log"),
                  "mc": m and {"runs": m["runs"], "stats": [{k: s_[k] for k in ("id", "req", "mean", "std", "min", "max", "pass_rate", "pass")} for s_ in m["stats"]]}}
    # a family flown here once (when another was selected) and not now leaves no folder behind: the
    # selected one's dispatch and Monte Carlo are the case's own (PIPE/case/dispatch, PIPE/case/mc)
    fam_dir = PIPE / case / "families"
    if fam_dir.is_dir():
        for old in fam_dir.iterdir():
            if old.is_dir() and (old.name not in out or out[old.name]["selected"]):
                shutil.rmtree(old)
    write(PIPE / case / "families.json", out)
    return out


def firmware_fingerprint():
    """The two OBC firmware images the soft-OILS runs boot: a rebuilt image is a new configuration."""
    import hashlib
    h = hashlib.sha256()
    for f in ("obc_qemu.elf", "obc_qemu_rs.elf"):
        p = ROOT / "fsw" / "build" / f
        h.update(p.read_bytes() if p.exists() else b"missing")
    return h.hexdigest()[:16]


def node_soft_oils(case, disp, sized, build):
    key = node_key(disp, sized, build, "soft_oils:" + firmware_fingerprint())
    prev = jl_(PIPE / case / "soft_oils.json")
    # a run that did not complete is never reused: it is flown again
    if prev and prev.get("_key") == key and all(prev.get(m, {}).get("rc") == 0 for m in ("sils", "oils", "oils_rs")):
        print("  soft_oils: unchanged configuration, cached")
        return prev
    out = {"_key": key}
    env = dict(os.environ, ADCS_SIZED_DIR=str(sized))

    def one(job):
        mode, fsw, extra = job
        d = PIPE / case / "soft_oils" / mode
        t0 = time.time()
        p = subprocess.run([str(BIN), "run", disp["scenario"], "--case", str(MS / "cases" / f"{case}.csv"), "--fsw", fsw, "--out", str(d), "--quiet"] + extra,
                           cwd=MS, env=env, capture_output=True, text=True)
        man = json.loads((d / "manifest.json").read_text()) if p.returncode == 0 else {}
        print(f"  soft_oils {mode}: rc {p.returncode} in {time.time() - t0:.0f} s", flush=True)
        return mode, {"rc": p.returncode, "wall_s": time.time() - t0, "metrics": man.get("metrics"), "oils": man.get("oils"), "fsw": man.get("fsw")}

    import concurrent.futures as tf
    with tf.ThreadPoolExecutor(3) as ex:
        for mode, r in ex.map(one, (("sils", "c", []), ("oils", "qemu", ["--oils"]), ("oils_rs", "qemu-rs", ["--oils"]))):
            out[mode] = r
    write(PIPE / case / "soft_oils.json", out)
    return out
