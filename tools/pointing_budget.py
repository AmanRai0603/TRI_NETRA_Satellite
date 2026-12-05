#!/usr/bin/env python3
"""The absolute pointing error budget of each fine-pointing scenario (SPEC rows gp_0 to gp_5,
ECSS-E-ST-60-10C): what the flown loop shows, what the parts and the case state, and whether the
budget closes against the case's req.ape; and, where the case states req.rpe and its window, the RPE row.

    gp_0 knowledge   the flown AKE (line of sight, p99.73)
    gp_1 control     the flown APE with the knowledge removed in quadrature (inferred, reported, not added)
    gp_2 alignment   payload to star-tracker alignment: the product's `payload_alignment_rad`      bias
    gp_3 thermal     thermal distortion between payload and sensors: the case's `pointing.et`      periodic
    gp_4 jitter      the engine's rotor-imbalance jitter (gp_4's method, last orbit)               periodic
    gp_5 total       the flown APE (random) and gp_2 to gp_4 by their classes

The flown APE already contains knowledge and control (and what the loop flies of the star tracker's
mount bias and latency, the onboard orbit, the aberration of starlight and the onboard nutation), so
gp_0 and gp_1 are not added again. The terms add by their class (S13.6, DR-pnt-001, ECSS-E-HB-60-10A):
biases linearly, random terms in quadrature, periodic terms at their peak, the three summed. The
flown APE and AKE are the scenario's Monte Carlo campaign's (its stored summary, by the interpretation
the requirement is read by) where a campaign flew the scenario, else this one run; the page says which.
A term nobody states is "not stated", named with what would state it (DR-pnt-002: the developer
proposes no allocation), and a budget with one is "incomplete": it never closes on a guess.

The terms, the classes, the total, the room and the verdicts are pnt's methods (gp_0, gp_1, gp_2, gp_5,
l3_pnt_row_09: design/revisions/S13.6/pntbudget.pc), generated into the engine: this tool flies each
scenario, names the run's metrics the budget takes, and asks the engine for the budget
(`adcs results budget`).

    python3 tools/pointing_budget.py            fly each scenario once, write results/POINTING_BUDGET.md

Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import pathlib
import subprocess
import sys
import tempfile

from common import ROOT, case_rows, write_json, write_text

ENGINE = ROOT / "engine" / "target" / "release" / "adcs"
SCEN = ROOT / "matlab_sils" / "data" / "scenarios"
# the scenarios that judge req.ape on a star-tracker product
SCENARIOS = ["fine_hold_img", "fine_hold_rw_rcs", "fine_hold_cmg", "fine_hold_fmr", "fine_hold_fmr_rcs", "fine_hold_vscmg", "target_img"]
JITTER = {"id": "budget_jitter", "kind": "jitter", "window": "last_orbit",
          "diagnostic": "the jitter term of the pointing budget (gp_4)"}


# what the loop flies of the contributors ECSS-E-ST-60-10C lists beside the five rows: each sits in the flown APE (not added
# again), with its class and the model that flies it
FLOWN = [("star tracker mount bias", "bias", "each head's mount bias and misalignment drawn once, less the calibrated residual (sens: design/revisions/S12.5b/sttracker.pc st_new; product.rs fit_sensor)"),
         ("star tracker time tag", "random", "the attitude the frame saw the part's latency ago (sttracker.pc st_delayed)"),
         ("ephemeris", "random", "the guidance's reference from the onboard orbit, the metric's from the truth orbit (kpichannels.pc kpi_reference)"),
         ("aberration of starlight", "bias", "the stars aberrated by the spacecraft's velocity, taken out onboard (DR-nav-001; starcat.pc st_aberrate, estimation.pc)"),
         ("nutation", "periodic", "the onboard IAU 2006/2000B frames against the truth's (fsw/pseudocode/02_time_frames_models.pc)")]
RPE_STAT = {"": "p99.73", "99.73": "p99.73", "95": "p95"}


def rpe_metric(case):
    """The RPE metric the run must fly for the case's RPE row: its requirement req.rpe over the window the case states
    (meta.window.req.rpe, seconds), at the statistic of req.rpe's level; None when either is not stated (the engine names
    which). A window that is no positive number, or a level the metrics have no statistic for, is refused by name."""
    by = {r["key"].strip(): r for r in case_rows(case)}
    req, win = (by.get("req.rpe") or {}).get("value", "").strip(), (by.get("meta.window.req.rpe") or {}).get("value", "").strip()
    if not req or not win:
        return None
    try:
        w = float(win)
    except ValueError:
        w = float("nan")
    if not w > 0 or w == float("inf"):
        raise SystemExit(f"pointing_budget: case {case} row meta.window.req.rpe = {win!r}: the RPE window is a number of seconds above 0")
    level = (by["req.rpe"].get("level") or "").strip()
    if level not in RPE_STAT:
        raise SystemExit(f"pointing_budget: case {case} row req.rpe level {level!r}: the RPE row flies p99.73 (level 99.73 or blank) or p95 (95)")
    return {"id": "budget_rpe", "kind": "rpe_los", "delta_s": w, "statistic": RPE_STAT[level], "window": "last_orbit",
            "diagnostic": "the RPE row of the pointing budget, over the window the case states"}


def fly(sid, out):
    """One run of the scenario with the jitter term (and the RPE row's metric, when the case states one) added to its
    metrics; its folder."""
    s = json.loads((SCEN / f"{sid}.json").read_text())
    rpe = rpe_metric(s["case"])
    s["metrics"] = list(s.get("metrics", [])) + [JITTER] + ([rpe] if rpe else [])
    f = out / f"{sid}.json"
    f.write_text(json.dumps(s))
    r = subprocess.run([str(ENGINE), "run", str(f), "--case", s["case"], "-q", "--out", str(out / sid)], capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit(f"pointing_budget: {sid} did not fly: {r.stderr.strip() or r.stdout.strip()}")
    return out / sid


def campaign_flown(summaries, scenario, case, metrics, rows):
    """The flown term from the scenario's Monte Carlo campaign (DR-pnt-001: from a campaign, not one run): the stored campaign
    summaries of this scenario and case that are a sample (an edge campaign flies corners), and of each the APE's and AKE's
    value by the interpretation its requirement is read by (engine_campaigns.level_for: the case's, else the design's default;
    each run's worst is the temporal value); the campaign with the largest APE when several flew it. None when none did.
    {campaign, runs, interpretation, ape_deg, ake_deg}."""
    import engine_campaigns as EC
    pick = lambda kind: next((m for m in metrics if m.get("kind") == kind and m.get("requirement")), None)
    ape_m, ake_m = pick("ape_los"), pick("ake_los")
    if ape_m is None:
        return None
    best = None
    for s in summaries:
        if s.get("type") != "montecarlo" or s.get("scenario") != scenario or s.get("case") != case:
            continue
        got = {x["id"]: x for x in s.get("interpretations", [])}
        value = {}
        for key, m in (("ape_deg", ape_m), ("ake_deg", ake_m)):
            if m is None or m["id"] not in got:
                value[key] = None
                continue
            interp = EC.level_for(rows, m)[1]
            interp = "temporal" if interp in ("each_run", "none") else interp
            value[key] = got[m["id"]].get(interp)
            value.setdefault("interpretation", interp)
        if value["ape_deg"] is None:
            continue
        one = {"campaign": s["id"], "runs": s.get("runs"), "interpretation": value["interpretation"], "ape_deg": value["ape_deg"], "ake_deg": value["ake_deg"]}
        if best is None or one["ape_deg"] > best["ape_deg"]:
            best = one
    return best


def row(run, flown=None):
    """The run's budget as the engine gives it (`adcs results budget`): the flown APE and AKE are the run's first computed
    metrics across the boresight at p99.73, or the campaign's (`flown`, campaign_flown) when one flew the scenario; the
    jitter and the RPE the terms added above. The verdict names every term nobody states and what would state it."""
    m = {x["id"]: x.get("value") for x in json.loads((run / "manifest.json").read_text())["metrics"]}
    pick = lambda pre: next((k for k in m if k.startswith(pre) and "p9973" in k and isinstance(m[k], (int, float))), None)
    names = [("--flown", pick("ape_los")), ("--knowledge", pick("ake_los")), ("--jitter", "budget_jitter"),
             ("--rpe", "budget_rpe" if "budget_rpe" in m else None)]
    if flown:
        names += [("--flown-deg", repr(flown["ape_deg"]))] + ([("--knowledge-deg", repr(flown["ake_deg"]))] if flown.get("ake_deg") is not None else [])
    r = subprocess.run([str(ENGINE), "results", "budget", str(run), *[a for k, v in names if v for a in (k, v)]], capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit(f"pointing_budget: the engine gave no budget for {run.name}: {r.stderr.strip() or r.stdout.strip()}")
    b = json.loads(r.stdout)
    if b["verdict"] == "incomplete":
        b["verdict"] = (f"incomplete: {', '.join(u['term'] for u in b['unstated'])} not stated ("
                        + "; ".join(u["what"] for u in b["unstated"]) + ")")
    if b["rpe"]["verdict"] == "incomplete":
        b["rpe"]["verdict"] = "not stated: " + "; ".join(f"{u['term']} ({u['what']})" for u in b["rpe"]["unstated"])
    b["flown_from"] = f"campaign {flown['campaign']} ({flown['runs']} runs, {flown['interpretation']})" if flown else "one run"
    return {k: b[k] for k in ("scenario", "case", "product", "flown_ape_deg", "flown_from", "terms_deg", "classes", "total_deg",
                              "req_ape_deg", "room_gp2_gp3_deg", "verdict", "unstated", "rpe")}


def markdown(rows):
    f = lambda x: "not stated" if x is None else f"{x:.5f}"
    L = ["# Pointing error budget (gp_0 to gp_5)", "",
         "> **Kind:** generated (`python3 tools/pointing_budget.py`): each scenario flown once on today's engine; the flown "
         "APE and AKE are the scenario's Monte Carlo campaign's where one flew it (its stored summary).", "",
         "The flown APE holds knowledge and control together (and what the loop flies of the contributors listed below), so "
         "the total adds to it only what the loop does not fly: payload alignment (gp_2, the product's "
         "`payload_alignment_rad`), thermal distortion (gp_3, the case's `pointing.et`) and rotor jitter (gp_4). The terms add "
         "by their class (S13.6, DR-pnt-001, ECSS-E-HB-60-10A, the developer's proposal, unsigned): biases linearly, random "
         "terms in quadrature, periodic terms at their peak, the three summed; the flown APE is random, gp_2 a bias, gp_3 and "
         "gp_4 periodic, so each adds to the flown APE linearly. gp_0 and gp_1 are reported and not added (gp_1 is inferred "
         "in quadrature, which assumes the two independent). A term nobody states keeps the budget incomplete and is named "
         "with what would state it (DR-pnt-002: the developer proposes no allocation). The room column is what req.ape leaves "
         "for alignment and thermal together, req − APE − gp_4: the allocation those two terms must fit. Degrees, p99.73.", "",
         "| scenario | product | flown from | gp_0 knowledge | gp_1 control (inferred) | flown APE (random) | gp_2 alignment (bias) | "
         "gp_3 thermal (periodic) | gp_4 jitter (periodic) | gp_5 total | req.ape | room for gp_2 + gp_3 | verdict |",
         "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|"]
    for r in rows:
        t = r["terms_deg"]
        L.append(f"| {r['scenario']} | {r['product']} | {r['flown_from']} | {f(t['gp_0'])} | {f(t['gp_1'])} | {f(r['flown_ape_deg'])} | "
                 f"{f(t['gp_2'])} | {f(t['gp_3'])} | {f(t['gp_4'])} | {f(r['total_deg'])} | {f(r['req_ape_deg'])} | "
                 f"{f(r['room_gp2_gp3_deg'])} | {r['verdict']} |")
    L += ["", "## The RPE row", "",
          "A stated relative pointing requirement (req.rpe) and its window (the case's `meta.window.req.rpe`, seconds) give the "
          "flown RPE over that window against it (ECSS-E-ST-60-10C, the window ending at each sample, S13.2); the window is the "
          "owner's, not the scenarios' diagnostic 10 s (DR-pnt-002).", "",
          "| scenario | req.rpe | window [s] | flown RPE | verdict |", "|---|---:|---:|---:|---|"]
    for r in rows:
        p = r["rpe"]
        L.append(f"| {r['scenario']} | {f(p['req_rpe_deg'])} | {'not stated' if p['window_s'] is None else p['window_s']} | "
                 f"{f(p['flown_rpe_deg'])} | {p['verdict']} |")
    L += ["", "## In the flown APE, not added again", "", "| contributor | class | how the loop flies it |", "|---|---|---|"]
    L += [f"| {n} | {c} | {how} |" for n, c, how in FLOWN]
    return "\n".join(L) + "\n"


def main(argv=None):
    if not ENGINE.exists():
        raise SystemExit(f"pointing_budget: no engine at {ENGINE} (cd engine && cargo build --release)")
    import engine_fresh
    import trace
    engine_fresh.exit_if_stale(ENGINE)
    summaries = trace.campaigns()
    rows = []
    with tempfile.TemporaryDirectory() as tmp:
        for sid in SCENARIOS:
            s = json.loads((SCEN / f"{sid}.json").read_text())
            flown = campaign_flown(summaries, sid, s["case"], s.get("metrics", []), case_rows(s["case"]))
            rows.append(row(fly(sid, pathlib.Path(tmp)), flown))
    write_text(ROOT / "results" / "POINTING_BUDGET.md", markdown(rows))
    write_json(ROOT / "results" / "pointing_budget.json", rows, indent=1)
    for r in rows:
        print(f"{r['scenario']:18s} {r['verdict']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
