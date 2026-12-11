#!/usr/bin/env python3
"""The credibility of the models the simulator flies (S13.13: docs/S13_INVENTORY.md T3/A13; decision DR-vv-007, owner
question 6, the developer's proposed default, unsigned), in the manner of NASA-STD-7009B.

    python3 tools/credibility.py            read the evidence, write results/CREDIBILITY.json and results/CREDIBILITY.md
    python3 tools/credibility.py --check    read the evidence and hold the committed table to it; writes nothing, exit 1
                                            when the table is stale (tools/check_all.py)

Each model is assessed on five factors, verification, validation, input pedigree, uncertainty and robustness, each a
level from 0 to 4; the overall level is the minimum. Every level is the design's (vv_credibility, module credibility,
asked through the engine: adcs design call) from counts this tool reads from the repository's evidence files, and only
from them: the outside-reference ledger (docs/references.toml), the independent referents (results/referents.json,
S13.12), the twin's parity (results/engine_parity.json), the campaigns, the parts and products, the cases and the
decision records (their sources and signatures), the pointing budget (S13.6), the convergence of the Monte Carlo
campaigns (results/stat_regression.json, S13.10), the sensitivity screening (results/sensitivity.json, S13.9) and the
attribution of failing runs (results/attribution.json, S13.10). Which evidence belongs to which model is MODELS below:
the developer's table, unsigned, stated so it can be read and changed. A factor whose evidence file is missing, or whose
model names an evidence row the file does not have, is refused by name and the overall with it: refuse, never guess.
Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import json
import sys
import tomllib

from common import ROOT, case_rows, write_text
from design_call import call

OUT_JSON = ROOT / "results" / "CREDIBILITY.json"
OUT_MD = ROOT / "results" / "CREDIBILITY.md"
FACTORS = ["verification", "validation", "pedigree", "uncertainty", "robustness"]
CASES = ["ais_3u", "ais_img_3u"]
FILES = {
    "references": "docs/references.toml",
    "referents": "results/referents.json",
    "parity": "results/engine_parity.json",
    "campaigns": "matlab_sils/data/campaigns",
    "scenarios": "matlab_sils/data/scenarios",
    "products": "matlab_sils/data/products",
    "parts": "matlab_sils/data/parts",
    "cases": "matlab_sils/cases",
    "decisions": "design/decisions",
    "budget": "results/pointing_budget.json",
    "convergence": "results/stat_regression.json",
    "sensitivity": "results/sensitivity.json",
    "attribution": "results/attribution.json",
    "stated": "matlab_sils/data/stated.json",
}
# The evidence each factor reads (a missing file refuses the factor by name).
NEEDS = {"verification": ["references", "parity"], "validation": ["referents", "parity"],
         "pedigree": ["references", "campaigns", "products", "parts", "cases", "decisions"],
         "uncertainty": ["campaigns", "scenarios", "products", "parts", "budget", "convergence", "referents", "stated"],
         "robustness": ["sensitivity", "attribution"]}
SCALE = {
    "verification": {0: "no checked outside reference and no second implementation", 1: "only the twin agrees (the same author's second implementation)",
                     2: "at least one outside-reference row checked (docs/references.toml)", 3: "every outside-reference row checked and the twin agrees",
                     4: "numerical error bounded for the use (never read: no evidence of the kind)"},
    "validation": {0: "nothing agrees", 1: "only the twin agrees: no independent referent (agreement with oneself is no validation)",
                   2: "an independent referent agrees within its bound (results/referents.json)", 3: "measured data of the real system agree (VAL 1, VAL 2)",
                   4: "the real system in its operating environment (never read)"},
    "pedigree": {0: "no input known", 1: "an input unsourced, unconfirmed, synthetic or unsigned", 2: "every input traceable to a source",
                 3: "inputs agree with measured data (never read)", 4: "(never read)"},
    "uncertainty": {0: "no uncertainty characterised", 1: "only a referent measured the model's error", 2: "an input dispersed, or a quantified term of the pointing budget",
                    3: "an input dispersed in Monte Carlo campaigns whose claimed percentiles settled (S13.10)", 4: "numerical and model-form uncertainty propagated together (never read)"},
    "robustness": {0: "no sensitivity known", 1: "an input only named as the driver of a failing run (S13.10)", 2: "Morris screening ranks an input (S13.9)",
                   3: "Morris ranks it and the Sobol indices were flown", 4: "(never read)"},
}

OREKIT = "engine/crates/adcs-pop/tests/orekit_reference.rs::"
BASILISK = "engine/crates/adcs-sim-core/tests/basilisk_reference.rs::"
SENSORS = ["gyro", "magnetometer", "sun_sensor", "coarse_sun_sensor", "star_tracker", "earth_sensor", "gnss"]
# The developer's table (S13.13, unsigned): for each model, its outside-reference rows (refs), its independent referents
# (tests of results/referents.json) and the blocked referents that would have covered it, the dispersions and the part
# kinds that are its uncertain inputs (and `drawn`: a stated switch and spread of the design that draws an input from every
# run's seed), the case keys, published data sets and decision records that are its inputs, and
# the pointing budget's terms that quantify its error.
MODELS = [
    {"id": "orbit_propagator", "label": "Orbit propagator", "what": "POP: the EGM2008 20x20 field and the orbit integrators",
     "refs": ["egm2008", "integrators", "orbit_propagation"],
     "referents": [OREKIT + "the_forces_one_at_a_time_are_orekits_to_1e_12", OREKIT + "a_seven_day_orbit_follows_orekit_within_100_m_along_track"],
     "blocked": ["VAL 1"], "dispersions": ["alt_km", "arg_lat_deg", "ltan_h"], "parts": [],
     "case_keys": ["orbit.alt", "orbit.inc", "orbit.ecc", "orbit.ltan"], "data": ["egm2008"],
     "decisions": ["DR-env-006", "DR-env-009", "DR-env-011"], "budget": []},
    {"id": "frames_time", "label": "Frames and time", "what": "time scales, GCRF to ITRF (IAU 2006/2000A), the EOP and their tidal terms",
     "refs": ["time_frames", "env_frames_flown", "env_earth_frames", "env_eop", "env_tidal_eop", "env_time_scales"],
     "referents": [OREKIT + "gcrf_to_itrf_is_orekits_within_a_milliarcsecond"],
     "blocked": ["VAL 5 (frame reduction)"], "dispersions": ["epoch_days"], "parts": [],
     "case_keys": ["mission.epoch"], "data": ["env_eop"], "decisions": ["DR-env-002"], "budget": []},
    {"id": "atmosphere_drag", "label": "Atmosphere and drag", "what": "DTM2020 and JB2008 densities, the space weather, the gas-surface drag",
     "refs": ["atmosphere", "env_static_density", "env_dtm2020", "env_jb2008", "env_space_weather", "env_drag"],
     "referents": [OREKIT + "the_cannonball_drag_on_a_shared_density_is_orekits_to_1e_12"],
     "blocked": ["VAL 2", "VAL 6 (DTM2020)"], "dispersions": ["solar_flux", "kp", "accommodation"], "parts": [],
     "case_keys": ["surface.afr", "surface.cpa", "surface.cd"], "data": ["env_space_weather"],
     "decisions": ["DR-env-003", "DR-env-004", "DR-env-007", "DR-env-008"], "budget": []},
    {"id": "sun_moon_srp", "label": "Sun, Moon, SRP and shadow", "what": "DE440 and the fast Sun and Moon, the third body, SRP, albedo and IR, the eclipse",
     "refs": ["env_sun_moon_fast", "env_sun_onboard", "env_de440", "env_srp", "env_albedo_ir", "env_eclipse"],
     "referents": [], "blocked": ["TS12-OREKIT (third body, SRP, solid tides)", "VAL 6 (DE440 to Horizons)"],
     "dispersions": ["reflectivity"], "parts": [], "case_keys": ["surface.asun", "surface.cps", "surface.refl"],
     "data": ["env_de440"], "decisions": ["DR-env-010"], "budget": []},
    {"id": "magnetic_field", "label": "Magnetic field", "what": "IGRF-14, the truth to degree 13 and the onboard to degree 10; the field error",
     "refs": ["igrf14", "env_dipole"], "referents": [], "blocked": ["TS12-BSK (SPICE, the WMM field)"],
     "note": "Basilisk's B-dot scenario compares the field in a centred dipole only (results/referents.json, within 1 nT), not the flown IGRF-14; it is counted for the coils' loop, not for this model",
     "dispersions": [], "drawn": [["env_field_error_on", "env_field_crustal_rms"]], "parts": [], "case_keys": [], "data": ["igrf14"],
     "decisions": ["DR-env-001", "DR-env-005"], "budget": []},
    {"id": "attitude_dynamics", "label": "Attitude dynamics", "what": "the rigid body with rotors and its integration, the gravity-gradient torque",
     "refs": ["plant", "gravity_gradient"],
     "referents": [BASILISK + "a_torque_free_body_follows_basilisk", BASILISK + "a_gravity_gradient_libration_follows_basilisk"],
     "blocked": ["TS12-42"], "dispersions": ["inertia", "inertia_products", "cm_offset", "mass", "initial_error_deg", "initial_rate_deg_s"],
     "parts": [], "case_keys": ["mass.m", "mass.imax", "mass.iint", "mass.imin", "mission.w0"], "data": [],
     "decisions": ["DR-vv-002"], "budget": []},
    {"id": "magnetorquers", "label": "Magnetorquers and B-dot", "what": "the coils' torque m x B and the B-dot detumble",
     "refs": ["bdot_gain"], "referents": [BASILISK + "a_bdot_detumble_in_a_centred_dipole_follows_basilisk"], "blocked": [],
     "dispersions": ["residual_dipole"], "parts": ["coil_tile"], "case_keys": ["magnetic.dres"], "data": [],
     "decisions": [], "budget": []},
    {"id": "reaction_wheels", "label": "Reaction wheels", "what": "the wheels' torque, friction and momentum, their jitter",
     "refs": ["plant"], "referents": [BASILISK + "a_wheel_pd_hold_follows_basilisk"], "blocked": [],
     "dispersions": [], "parts": ["reaction_wheel"], "case_keys": [], "data": [], "decisions": ["DR-act-001"], "budget": ["gp_4"]},
    {"id": "momentum_thrusters", "label": "CMG, VSCMG, fluid ring, thrusters", "what": "the other momentum devices and the cold-gas thrusters",
     "refs": [], "referents": [], "blocked": ["TS12-42"],
     "dispersions": [], "parts": ["cmg", "vscmg", "magneto_fluidic_panel", "rcs"], "case_keys": [], "data": [],
     "decisions": ["DR-act-002", "DR-risk-001"], "budget": ["gp_4"]},
    {"id": "sensors", "label": "Sensors", "what": "gyro, magnetometer, Sun sensors, star tracker, Earth sensor, GNSS",
     "refs": [], "referents": [], "blocked": [], "dispersions": [], "parts": SENSORS, "case_keys": [], "data": [],
     "decisions": ["DR-sens-001"], "budget": ["gp_0"]},
    {"id": "estimator", "label": "Estimator", "what": "QUEST, TRIAD and the multiplicative EKF with its gates",
     "refs": ["quest", "triad", "mekf"], "referents": [], "blocked": [], "dispersions": [], "parts": [], "case_keys": [],
     "data": [], "decisions": ["DR-nav-001", "DR-nav-002"], "budget": ["gp_0"]},
    {"id": "control_guidance", "label": "Control and guidance", "what": "the guidance frames, the pointing laws (PID, LQR, sliding mode) and the magnetic pointing laws",
     "refs": ["guidance", "lqr", "magnetorquer_laws"], "referents": [], "blocked": [], "dispersions": [], "parts": [],
     "case_keys": [], "data": [], "decisions": ["DR-ctl-001", "DR-gdn-001"], "budget": ["gp_1"]},
]


def _json(p):
    return json.loads(p.read_text(encoding="utf-8"))


def gather(root=ROOT):
    """The evidence, as read from the files (FILES); a file that is not there is None and named in `missing`."""
    ev, missing = {}, {}

    def have(key):
        p = root / FILES[key]
        if not p.exists():
            missing[key] = FILES[key]
            return None
        return p

    p = have("references")
    ev["references"] = {r["id"]: r for r in tomllib.loads(p.read_text(encoding="utf-8"))["ref"]} if p else None
    for key in ("referents", "parity", "budget", "sensitivity", "attribution", "stated"):
        p = have(key)
        ev[key] = _json(p) if p else None
    p = have("convergence")
    ev["convergence"] = _json(p).get("convergence") if p else None
    for key in ("campaigns", "scenarios", "products", "parts"):
        p = have(key)
        ev[key] = {q.stem: _json(q) for q in sorted(p.glob("*.json"))} if p else None
    p = have("decisions")
    ev["decisions"] = {q.stem: tomllib.loads(q.read_text(encoding="utf-8")) for q in sorted(p.glob("DR-*.toml"))} if p else None
    p = have("cases")
    ev["cases"] = {c: {r["key"].strip(): r for r in case_rows(c)} for c in CASES} if p else None
    ev["missing"] = missing
    return ev


def _lvl(name, *args):
    return int(call(f"credibility::{name}", *args)[0])


def _refuse(ev, factor):
    gone = [FILES[k] for k in NEEDS[factor] if ev.get(k) is None]
    return f"{', '.join(gone)} missing" if gone else None


def _twin(ev):
    rows = [r for r in ev["parity"] or [] if r.get("agree") is not None]
    n = sum(1 for r in rows if r["agree"])
    return n > 0, f"results/engine_parity.json: the engine's verdict agrees with the twin's on {n} of {len(rows)} judged metrics (the same author's second implementation)"


def _fitted(ev, kinds, campaigns_only, montecarlo_only=False):
    """{part id: [campaign or product ids]} of the parts of these kinds fitted on a product (flown by a campaign, when
    campaigns_only)."""
    out = {}
    if campaigns_only:
        for cid, C in ev["campaigns"].items():
            if montecarlo_only and C.get("type") != "montecarlo":
                continue
            S = (ev["scenarios"] or {}).get(C.get("scenario"), {})
            P = ev["products"].get(S.get("product"), {})
            for f in P.get("fill", []):
                if ev["parts"].get(f["part"], {}).get("kind") in kinds:
                    out.setdefault(f["part"], []).append(cid)
    else:
        for pid, P in ev["products"].items():
            for f in P.get("fill", []):
                if ev["parts"].get(f["part"], {}).get("kind") in kinds:
                    out.setdefault(f["part"], []).append(pid)
    return out


def _part_dispersed(part):
    """The part's dispersions with a spread (a sigma above 0, or lo below hi)."""
    out = []
    for k, d in sorted((part.get("dispersion") or {}).items()):
        if (isinstance(d.get("sigma"), (int, float)) and d["sigma"] > 0) or (isinstance(d.get("lo"), (int, float)) and isinstance(d.get("hi"), (int, float)) and d["hi"] > d["lo"]):
            out.append(k)
    return out


def verification(ev, m):
    rows, missing = [], []
    for i in m["refs"]:
        r = ev["references"].get(i)
        if r is None:
            missing.append(i)
        else:
            rows.append(r)
    if missing:
        return None, {}, [], f"docs/references.toml has no row {', '.join(missing)}"
    checked = [r["id"] for r in rows if r["status"] == "checked"]
    owed = [r["id"] for r in rows if r["status"] != "checked"]
    twin, twin_text = _twin(ev)
    evidence = [f"docs/references.toml {r['id']}: {r['status']}" + (f" ({r['test']})" if r.get("test") else "") for r in rows]
    if not rows:
        evidence.append("docs/references.toml: no row names this model")
    evidence.append(twin_text)
    return _lvl("cred_verification", len(checked), len(owed), twin), {"checked": checked, "owed": owed, "parity": twin}, evidence, None


def validation(ev, m):
    comps = {c["test"]: c for c in ev["referents"].get("comparisons", [])}
    blocked = {b["item"]: b for b in ev["referents"].get("blocked", [])}
    agree, measured, disagree, absent, evidence = [], [], [], [], []
    for t in m["referents"]:
        c = comps.get(t)
        if c is None:
            absent.append(t)
            evidence.append(f"results/referents.json: no comparison {t} (no independent referent counted)")
        elif c["verdict"] == "pass":
            (measured if any(v in c["item"] for v in ("VAL 1", "VAL 2")) else agree).append(t)
            evidence.append(f"results/referents.json {c['item']} ({c['referent']}): {c['what']}: pass ({c['measured']})")
        else:
            disagree.append(t)
            evidence.append(f"results/referents.json {c['item']} ({c['referent']}): {c['what']}: {c['verdict']} ({c['measured']}); lifts no level")
    for b in m["blocked"]:
        if b in blocked:
            evidence.append(f"results/referents.json blocked {b} ({blocked[b]['referent']}): {blocked[b]['why']}")
    if not m["referents"]:
        evidence.append("no independent referent compares this model")
    if m.get("note"):
        evidence.append(m["note"])
    twin, twin_text = _twin(ev)
    evidence.append(twin_text)
    inputs = {"referents": list(m["referents"]), "agree": agree, "measured": measured, "disagree": disagree, "absent": absent, "twin": twin}
    return _lvl("cred_validation", len(agree), len(measured), twin), inputs, evidence, None


def pedigree(ev, m):
    import engine_campaigns
    sourced, unsourced, unconfirmed, evidence, missing = [], [], [], [], []
    for i in m["data"]:
        r = ev["references"].get(i)
        if r is None:
            missing.append(f"docs/references.toml row {i}")
        elif r["status"] == "checked":
            sourced.append(f"data {i}")
            evidence.append(f"data {i}: {r['reference'][:160]} (docs/references.toml, checked)")
        else:
            unconfirmed.append(f"data {i}")
            evidence.append(f"data {i}: its ledger row is owed (docs/references.toml)")
    for k in m["case_keys"]:
        seen = False
        for case, rows in ev["cases"].items():
            r = rows.get(k)
            if r is None:
                continue
            seen = True
            if not r["value"].strip():
                continue
            note = r["note"].strip()
            if "UNCONFIRMED" in note or not note:
                unconfirmed.append(f"{case} {k}")
                evidence.append(f"case {case} {k} = {r['value'].strip()}: {'UNCONFIRMED' if note else 'no note says where it comes from'}")
            else:
                sourced.append(f"{case} {k}")
        if not seen:
            missing.append(f"case key {k}")
    stated_by = [x for x in sourced if not x.startswith("data ")]
    if stated_by:
        evidence.append(f"case values with a stated source: {', '.join(stated_by)}")
    for kind in m["dispersions"]:
        srcs = [d["source"] for C in ev["campaigns"].values() for d in engine_campaigns.pedigree(C) if d["kind"] == kind]
        if not srcs:
            continue
        if any(s is None for s in srcs):
            unsourced.append(f"dispersion {kind}")
        else:
            sourced.append(f"dispersion {kind}")
    nd = [x[len("dispersion "):] for x in unsourced if x.startswith("dispersion ")]
    if nd:
        evidence.append(f"dispersions with no stated source in the campaigns (S13.4, DR-vv-008): {', '.join(nd)}")
    for pid in sorted(_fitted(ev, m["parts"], campaigns_only=False)):
        P = ev["parts"][pid]
        if P.get("status") == "synthetic" or not P.get("source"):
            unconfirmed.append(f"part {pid}")
        else:
            sourced.append(f"part {pid}")
        ds = sorted(k for k, d in (P.get("dispersion") or {}).items() if not (isinstance(d, dict) and d.get("source")))
        unsourced += [f"part {pid} {k}" for k in ds]
        evidence.append(f"part {pid} ({P.get('kind')}): status {P.get('status')}, source {P.get('source')}" + (f"; dispersions with no source: {', '.join(ds)}" if ds else ""))
    for d in m["decisions"]:
        rec = ev["decisions"].get(d)
        if rec is None:
            missing.append(f"design/decisions/{d}.toml")
        elif rec.get("signature"):
            sourced.append(d)
            evidence.append(f"{d} ({rec['title']}): signed")
        else:
            unconfirmed.append(d)
            evidence.append(f"{d} ({rec['title']}): {rec.get('status')}, unsigned")
    if missing:
        return None, {}, [], f"no {', '.join(missing)}"
    inputs = {"sourced": len(sourced), "unsourced": len(unsourced), "unconfirmed": len(unconfirmed)}
    return _lvl("cred_pedigree", len(sourced), len(unsourced), len(unconfirmed)), inputs, evidence, None


def uncertainty(ev, m):
    evidence = []
    mc = {cid: C for cid, C in ev["campaigns"].items() if C.get("type") == "montecarlo"}
    kinds = sorted({d["kind"] for C in mc.values() for d in C.get("dispersions", []) if d["kind"] in m["dispersions"]})
    camps = {cid for cid, C in mc.items() if any(d["kind"] in m["dispersions"] for d in C.get("dispersions", []))}
    if kinds:
        evidence.append(f"dispersed in the Monte Carlo campaigns: {', '.join(kinds)} ({', '.join(sorted(camps))})")
    parts = []
    for pid, cids in sorted(_fitted(ev, m["parts"], campaigns_only=True, montecarlo_only=True).items()):
        ks = _part_dispersed(ev["parts"][pid])
        if ks:
            parts += [f"{pid} {k}" for k in ks]
            camps |= set(cids)
            evidence.append(f"part {pid} drawn in every run of {', '.join(sorted(set(cids)))}: {', '.join(ks)}")
    drawn = []
    stated = ev["stated"].get("value", {})
    for on, spread in m.get("drawn", []):
        a, b = stated.get(on), stated.get(spread)
        if isinstance(a, (int, float)) and a and isinstance(b, (int, float)) and b > 0:
            drawn.append(on)
            camps |= set(mc)
            evidence.append(f"matlab_sils/data/stated.json: {on} = {a:g}, {spread} = {b:g}: drawn from the seed of every run, so in every Monte Carlo campaign")
        else:
            evidence.append(f"matlab_sils/data/stated.json: {on} = {a}, {spread} = {b}: not drawn")
    dispersed = len(kinds) + len(parts) + len(drawn)
    rows = [r for r in ev["convergence"] if r["campaign"] in camps]
    settled = [r for r in rows if r.get("settled_from", 0) > 0]
    converged = bool(rows) and len(settled) == len(rows)
    if camps:
        evidence.append(f"results/stat_regression.json: {len(settled)} of {len(rows)} claimed percentiles of those campaigns settle inside their bootstrap interval"
                        + ("" if rows else " (none claimed)"))
    budgeted = []
    for t in m["budget"]:
        vals = [r["scenario"] for r in ev["budget"] if isinstance((r.get("terms_deg") or {}).get(t), (int, float))]
        if vals:
            budgeted.append(t)
            evidence.append(f"results/pointing_budget.json: {t} quantified in {len(vals)} of {len(ev['budget'])} scenarios")
        else:
            evidence.append(f"results/pointing_budget.json: {t} not stated in any scenario")
    comps = {c["test"] for c in ev["referents"].get("comparisons", [])}
    measured = any(t in comps for t in m["referents"])
    if measured:
        evidence.append("a referent measured the model's error (results/referents.json)")
    if not evidence:
        evidence.append("no input of the model is dispersed, no budget term quantifies it, no referent measured it")
    inputs = {"dispersed": dispersed, "budgeted": bool(budgeted), "converged": converged, "measured": measured}
    return _lvl("cred_uncertainty", dispersed, bool(budgeted), converged, measured), inputs, evidence, None


def robustness(ev, m):
    ranked, sobol, evidence = set(), 0, []
    for s in ev["sensitivity"].get("studies", []):
        mine = [k for k in s["factors"] if k in m["dispersions"]]
        if not mine:
            continue
        for mid, mm in sorted(s["morris"]["metrics"].items()):
            for k, x in zip(s["factors"], mm["mu_star"]):
                if k in m["dispersions"] and isinstance(x, (int, float)) and x > 0:
                    ranked.add(k)
        if s.get("sobol", {}).get("flown"):
            sobol += 1
        evidence.append(f"results/sensitivity.json {s['campaign']}: Morris ranks {', '.join(k for k in mine if k in ranked) or 'none'} of {', '.join(mine)}; Sobol "
                        + ("flown" if s.get("sobol", {}).get("flown") else "owed, not flown"))
    drivers = set()
    for c in ev["attribution"].get("campaigns", []):
        for a in c.get("attributed", []):
            for x in a.get("metrics", {}).values():
                drivers |= {d for d in x.get("drivers", []) if d in m["dispersions"]}
    if drivers:
        evidence.append(f"results/attribution.json: drivers of failing runs: {', '.join(sorted(drivers))}")
    if not evidence:
        evidence.append("no sensitivity study or attribution names an input of the model" + (" (its inputs are the parts' errors, not the campaigns' dispersions)" if m["parts"] else ""))
    inputs = {"ranked": sorted(ranked), "sobol": sobol, "attributed": sorted(drivers)}
    return _lvl("cred_robustness", len(ranked), sobol, len(drivers)), inputs, evidence, None


ASSESS = {"verification": verification, "validation": validation, "pedigree": pedigree, "uncertainty": uncertainty, "robustness": robustness}


def assess(ev):
    """The table: each model's five factors (level, the counts the rule took, the evidence, or the refusal) and overall."""
    models = []
    for m in MODELS:
        fs = {}
        for f in FACTORS:
            why = _refuse(ev, f)
            if why:
                fs[f] = {"level": None, "refused": f"refused: {why}", "inputs": {}, "evidence": []}
                continue
            level, inputs, evidence, refused = ASSESS[f](ev, m)
            fs[f] = {"level": level, "inputs": inputs, "evidence": evidence} | ({"refused": f"refused: {refused}"} if refused else {})
        levels = [fs[f]["level"] for f in FACTORS]
        if None in levels:
            overall = {"level": None, "limited_by": [], "refused": "refused: " + ", ".join(f for f in FACTORS if fs[f]["level"] is None) + " cannot be read"}
        else:
            lo = _lvl("cred_overall", *levels)
            overall = {"level": lo, "limited_by": [f for f in FACTORS if fs[f]["level"] == lo]}
        models.append({"id": m["id"], "label": m["label"], "what": m["what"], "factors": fs, "overall": overall})
    return {"schema": "trinetra-credibility/1", "owner": "Agastya", "decision": "DR-vv-007", "rule": "vv_credibility (module credibility)",
            "factors": FACTORS, "scale": {f: {str(k): v for k, v in SCALE[f].items()} for f in FACTORS},
            "evidence_files": FILES, "missing": ev.get("missing", {}), "models": models}


def _cell(x):
    return "refused" if x is None else str(x)


def page(doc):
    L = ["# Credibility of the models (S13.13, T3/A13)", "",
         "Owner: Agastya. `python3 tools/credibility.py`. Each model the simulator flies, on the five factors of NASA-STD-7009B, "
         "each a level from 0 to 4 read from the repository's evidence only (the files below); the overall level is the minimum "
         "factor. The levels are the design's (vv_credibility, module credibility); the reading of the standard's scale and which "
         "evidence belongs to which model (tools/credibility.py MODELS) are the developer's, unsigned (DR-vv-007, proposed). "
         "No validation level above 1 without an independent referent: the twin is the same author's. A comparison that fails its "
         "bound lifts nothing. A level the evidence cannot show is refused by name, never guessed.", "",
         "| model | verification | validation | pedigree | uncertainty | robustness | overall | limited by |",
         "|---|---:|---:|---:|---:|---:|---:|---|"]
    for m in doc["models"]:
        f = m["factors"]
        L.append(f"| {m['id']} | " + " | ".join(_cell(f[k]["level"]) for k in FACTORS)
                 + f" | **{_cell(m['overall']['level'])}** | {', '.join(m['overall']['limited_by']) or m['overall'].get('refused', '')} |")
    L += ["", "## The scale (the developer's reading, unsigned)", "", "| factor | 0 | 1 | 2 | 3 | 4 |", "|---|---|---|---|---|---|"]
    for k in FACTORS:
        L.append(f"| {k} | " + " | ".join(doc["scale"][k][str(i)] for i in range(5)) + " |")
    refused = [(m["id"], k, m["factors"][k]["refused"]) for m in doc["models"] for k in FACTORS if m["factors"][k].get("refused")]
    L += ["", "## Refused", ""]
    L += [f"- {a} {b}: {c}" for a, b, c in refused] or ["None: every level was read from the evidence."]
    L += ["", "## The evidence, model by model", ""]
    for m in doc["models"]:
        L += [f"### {m['id']}: {m['label']}", "", f"{m['what']}. Overall **{_cell(m['overall']['level'])}**"
              + (f", limited by {', '.join(m['overall']['limited_by'])}." if m['overall']['limited_by'] else f" ({m['overall'].get('refused')})."), ""]
        for k in FACTORS:
            x = m["factors"][k]
            L.append(f"- **{k} {_cell(x['level'])}**" + (f" ({x['refused']})" if x.get("refused") else "") + ": " + "; ".join(x["evidence"]))
        L.append("")
    L += ["## Evidence files", ""] + [f"- `{v}`" for v in doc["evidence_files"].values()]
    if doc["missing"]:
        L += ["", "Missing: " + ", ".join(f"`{v}`" for v in doc["missing"].values())]
    L += ["", "Copyright (c) 2026 Agastya. All rights reserved.", ""]
    return "\n".join(L)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true", help="hold the committed table to the evidence; write nothing")
    a = ap.parse_args()
    doc = assess(gather())
    text = json.dumps(doc, indent=1, ensure_ascii=False) + "\n"
    if a.check:
        stale = [p.relative_to(ROOT).as_posix() for p, t in ((OUT_JSON, text), (OUT_MD, page(doc)))
                 if not p.exists() or p.read_text(encoding="utf-8") != t]
        if stale:
            print(f"credibility: {', '.join(stale)} stale against the evidence: python3 tools/credibility.py", file=sys.stderr)
            return 1
        print(f"credibility: {len(doc['models'])} models, the table is the evidence's")
        return 0
    write_text(OUT_JSON, text)
    write_text(OUT_MD, page(doc))
    for m in doc["models"]:
        print(f"{m['id']:20s} " + " ".join(f"{k[:4]} {_cell(m['factors'][k]['level'])}" for k in FACTORS) + f"  overall {_cell(m['overall']['level'])}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
