#!/usr/bin/env python3
"""The requirements traceability matrix: every requirement a case states, what checks it, and
what the latest stored result says.

A stated requirement (a `req.*` row of a case with a value) is checked in one of four ways:
  flight   a scenario flown on that case judges a metric against it (requirement = "req.x");
           the latest stored run of that scenario gives the value and the verdict, unless a Monte Carlo campaign
           flew the scenario: then the verdict is the campaign's over its runs, at the level the requirement is
           read by (S13.3, A10: 20 of 24 runs is not "met")
  design   the design loop's selection keeps the selected family's budget within it
           (req.mass, req.vol: store/pipeline/<case>/selection.json)
  modes    the design loop flies each mission mode with the selected family and judges the
           mode's metrics (catalogue/modes) against the case: store/pipeline/<case>/selection.json
  profile  the reference slew: a slew scenario commands mission.sangle in no more than req.slew
           (its success is then judged by req.settle and req.ape in the same scenario)
A stated requirement with none of these is owed, and named. Every shipped metric is decided:
it judges (a requirement or a scenario limit) or says why it only reports (diagnostic).

    python3 tools/trace.py           write results/TRACEABILITY.md and results/traceability.json
    python3 tools/trace.py --check   refuse (exit 1) an undecided metric, a requirement key the case
                                     does not have, or a stated requirement nothing checks

A refusal the owner keeps open by name (docs/OPEN_FINDINGS.toml, check "trace", tools/open_findings.py) is still printed
as REFUSED, with the entry beside it, and does not fail --check; a requirement not met that an entry names is still
"not met" in the matrix, with the entry beside it. An entry that names nothing trace finds (stale) fails --check.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import json
import math
import sys

import open_findings
import verdict
from common import ROOT, case_rows, write_json, write_text

DATA = ROOT / "matlab_sils" / "data"
STORE = ROOT / "matlab_sils" / "store"
DESIGN = {"req.mass": "mass_kg", "req.vol": "volume_L"}


def cases():
    return sorted(p.stem for p in (ROOT / "matlab_sils" / "cases").glob("*.csv") if p.stem != "case_template")


def scenarios():
    return [json.loads(p.read_text()) for p in sorted((DATA / "scenarios").glob("*.json"))]


def stated(case):
    """Every req.* row of the case: key -> (label, unit, value or None, note)."""
    out = {}
    for r in case_rows(case):
        if r.get("section") == "req":
            v = r.get("value", "").strip()
            out[r["key"]] = (r.get("label", ""), r.get("unit", ""), float(v) if v else None, r.get("note", ""))
    return out


def latest(scenario):
    """The stored run of a scenario (store/results_engine/<id>), its metrics by id and its provenance."""
    p = STORE / "results_engine" / scenario / "manifest.json"
    if not p.exists():
        return None
    m = json.loads(p.read_text())
    ms = m.get("metrics") or []
    return {"metrics": {x["id"]: x for x in (ms if isinstance(ms, list) else [ms])}, "created": m.get("created_utc", ""),
            "engine_source": m.get("engine_source")}


CAMPAIGNS = STORE / "results_engine" / "campaigns"


def campaigns():
    """The stored Monte Carlo campaigns' summaries (an edge campaign flies corners, not a sample: it states no probability)."""
    out = []
    for f in sorted(CAMPAIGNS.glob("*/summary.json")):
        s = json.loads(f.read_text())
        if s.get("type") == "montecarlo" and s.get("per_run"):
            out.append(s)
    return out


def campaign_verdict(s, metric_id, rows, sense="<="):
    """The verdict of a requirement over a campaign's runs (A10), not over one nominal run: the design's (verdict.py), at the level
    and by the interpretation the requirement is read by (engine_campaigns.level_for: the case's, else the design's default for the
    metric's kind) and the confidence the case states, else the design's. A run with no pass for the metric (it did not fly, or
    has no value) is a failure. {answer, text, lower, upper, n, k, level, interpretation, campaign}."""
    import engine_campaigns as EC
    import evaluate
    got = [next((m for m in r.get("metrics", []) if m["id"] == metric_id), None) for r in s["per_run"]]
    meta = next(m for m in got if m)
    p, interp = EC.level_for(rows, {"id": metric_id, "kind": meta.get("kind", "none"), "requirement": meta.get("req_key")})
    g = EC.confidence_for(rows, meta.get("req_key"))
    n, k = len(got), sum(1 for m in got if m and m.get("pass") == 1)
    if interp in ("ensemble", "mixed"):
        row = next((i for i in s.get("interpretations", []) if i["id"] == metric_id), {})
        v = evaluate.judge([m.get("value") if m else None for m in got], meta.get("req"), sense, p, True, interp, row.get(interp), g)
        v = dict(v, n=n, k=k)
    else:
        v = verdict.verdict(n, k, 0.0 if interp == "each_run" else p, g)
    return dict(v, level=p, interpretation=interp, campaign=s["id"])


def modes():
    return {p.stem: json.loads(p.read_text()) for p in sorted((DATA / "modes").glob("*.json"))}


_sel = {}


def selected(case):
    """The design loop's selected family for the case (its budget and each mode's flown metrics), or None."""
    if case not in _sel:
        p = STORE / "pipeline" / case / "selection.json"
        sel = json.loads(p.read_text()) if p.exists() else None
        _sel[case] = dict(sel["families"][sel["selected"]], id=sel["selected"]) if sel and sel.get("selected") in sel.get("families", {}) else None
    return _sel[case]


def mission(case, key):
    for r in case_rows(case):
        if r.get("key") == key and r.get("value", "").strip():
            return float(r["value"])
    return None


def build():
    scen = scenarios()
    undecided, unknown_key = [], []
    for s in scen:
        for m in s.get("metrics", []):
            judges = "requirement" in m or "limit" in m
            if not judges and not str(m.get("diagnostic", "")).strip():
                undecided.append(f"{s['id']}/{m['id']}")
    rows = []
    camps = campaigns()
    for case in cases():
        reqs = stated(case)
        rows_of_case = case_rows(case)
        levels = {r["key"]: r.get("level") for r in case_rows(case) if r.get("section") == "req"}
        on = [s for s in scen if s.get("case") == case]
        for s in on:
            for m in s.get("metrics", []):
                if "requirement" in m and m["requirement"] not in reqs:
                    unknown_key.append(f"{s['id']}/{m['id']}: {m['requirement']}")
        for key, (label, unit, value, note) in reqs.items():
            row = {"case": case, "key": key, "label": label, "unit": unit, "value": value,
                   "unconfirmed": "UNCONFIRMED" in note, "flight": [], "design": None, "modes": [], "profile": []}
            if value is None:
                row["status"] = "not stated"
                rows.append(row)
                continue
            for s in on:
                for m in s.get("metrics", []):
                    if m.get("requirement") != key:
                        continue
                    run = latest(s["id"])
                    got = run["metrics"].get(m["id"]) if run else None
                    row["flight"].append({"scenario": s["id"], "metric": m["id"], "value": got.get("value") if got else None,
                                          "pass": got.get("pass") if got else None, "run": run["created"] if run else None})
            if key in DESIGN and selected(case):
                v = selected(case).get("budget", {}).get(DESIGN[key])
                row["design"] = {"family": selected(case)["id"], "value": v, "pass": None if v is None else int(v <= value)}
            for mode, mdef in modes().items():
                for m in mdef.get("metrics", []):
                    if m.get("requirement") != key:
                        continue
                    got = selected(case).get("modes", {}).get(mode, {}).get("metrics", {}).get(m["id"]) if selected(case) else None
                    ok = None if got is None else int(got >= value if m.get("sense") == "min" else got <= value)
                    row["modes"].append({"mode": mode, "metric": m["id"], "value": got, "pass": ok})
            if key == "req.slew":
                ang = mission(case, "mission.sangle")
                for s in on:
                    g = s.get("fsw", {}).get("guidance", {})
                    if g.get("kind") == "slew" and ang is not None and g.get("roll_deg") == ang:
                        row["profile"].append({"scenario": s["id"], "angle_deg": ang, "T_s": g.get("T_s"), "pass": int(g.get("T_s", math.inf) <= value)})
            # a requirement a campaign samples is judged over the campaign's runs, at its level (A10); a scenario with no campaign is
            # judged by its one stored run. A flown run whose metric has no value is a failure (A1), not a run still to fly
            row["campaigns"] = []
            for f in row["flight"]:
                sc = next(x for x in on if x["id"] == f["scenario"])
                sense = ">=" if next(m for m in sc["metrics"] if m["id"] == f["metric"]).get("sense") == "min" else "<="
                for c in camps:
                    if c.get("scenario") == f["scenario"] and c.get("case") == case and any(
                            m["id"] == f["metric"] for r in c["per_run"] for m in r.get("metrics", [])):
                        v = campaign_verdict(c, f["metric"], rows_of_case, sense)
                        row["campaigns"].append({"scenario": f["scenario"], "metric": f["metric"], **v})
                        f["campaign"] = c["id"]
            runs = [0 if f["pass"] is None and f["run"] else f["pass"] for f in row["flight"] if "campaign" not in f]
            fixed = ([row["design"]["pass"]] if row["design"] else []) + [m["pass"] for m in row["modes"]] + [p["pass"] for p in row["profile"]]
            verdicts = runs + fixed
            if not verdicts and not row["campaigns"]:
                row["status"] = "owed: nothing checks it"
            elif any(v is None for v in verdicts):
                row["status"] = "not yet flown"
            else:
                # the design's verdict (tools/verdict.py) of the runs flown against the level the case states; a budget, a mode's
                # metric and a profile are each one value, held to the limit
                v = verdict.verdict(len(runs), sum(1 for r in runs if r == 1), verdict.level(None, levels.get(key))) if runs else None
                cf = [c for c in row["campaigns"] if c["answer"] == "fail"]
                cn = [c for c in row["campaigns"] if c["answer"] not in ("pass", "fail")]
                single_bad = (v is not None and v["answer"] == "fail") or any(x != 1 for x in fixed)
                single_nd = v is not None and v["answer"] == "not demonstrated"

                def said(c):
                    return f"{c['campaign']} / {c['metric']}: {c['k']} of {c['n']} runs, {c['text']}"
                if cf or single_bad:
                    parts = [said(c) for c in cf] + ([f"{sum(1 for x in verdicts if x != 1)} of {len(verdicts)}"] if single_bad else [])
                    row["status"] = f"not met ({'; '.join(parts)})"
                elif cn or single_nd:
                    row["status"] = "not demonstrated (" + "; ".join([said(c) for c in cn] + ([v["text"]] if single_nd else [])) + ")"
                else:
                    row["status"] = "met"
                row["verdict"] = v
            rows.append(row)
    diag = [{"scenario": s["id"], "metric": m["id"], "why": m["diagnostic"]} for s in scen for m in s.get("metrics", []) if "diagnostic" in m]
    return {"rows": rows, "undecided": undecided, "unknown_key": unknown_key, "diagnostics": diag,
            "counts": {"metrics": sum(len(s.get("metrics", [])) for s in scen), "judged": sum(1 for s in scen for m in s.get("metrics", []) if "requirement" in m or "limit" in m),
                       "diagnostic": len(diag)}}


def fmt(v):
    return "—" if v is None else (f"{v:.4g}" if isinstance(v, float) else str(v))


def verdict_text(r):
    """The words a register entry names a requirement's verdict by: "<case> <key>: <status>"."""
    return f"{r['case']} {r['key']}: {r['status']}"


def judged(t, register=None):
    """The problems and the not-met verdicts against the open-findings register (open_findings.judge)."""
    nm = [verdict_text(r) for r in t["rows"] if r["status"].startswith("not met")]
    return open_findings.judge("trace", problems(t), register, verdicts=nm)


def markdown(t, register=None):
    c = t["counts"]
    opened = judged(t, register)["open"]
    by_row = {(r["case"], r["key"]): opened.get(verdict_text(r)) or opened.get(f"stated requirement nothing checks: {r['case']} {r['key']}")
              for r in t["rows"]}
    stated_rows = [r for r in t["rows"] if r["status"] != "not stated"]
    owed = [r for r in stated_rows if r["status"].startswith("owed")]
    L = ["# Requirements traceability", "",
         f"> **Answer first.** {len(stated_rows)} stated requirements across {len(cases())} cases; "
         f"{sum(1 for r in stated_rows if r['status'] == 'met')} met, "
         f"{sum(1 for r in stated_rows if r['status'].startswith('not met'))} not met, "
         f"{sum(1 for r in stated_rows if r['status'] == 'not yet flown')} not yet flown, {len(owed)} with nothing checking them. "
         f"Of {c['metrics']} shipped metrics, {c['judged']} judge and {c['diagnostic']} report with a stated reason.", "",
         "> **Kind:** generated (`python3 tools/trace.py`) · **Source:** the cases, the scenarios, the latest stored runs, the design loop's selection", "",
         "A requirement marked † is UNCONFIRMED in its case (a plan value a person has not confirmed). "
         "A status followed by *(open: …)* is a verdict the owner keeps open by name at a release (`docs/OPEN_FINDINGS.toml`); "
         "the verdict is as computed.", ""]
    for case in cases():
        L += [f"## {case}", "", "| requirement | value | checked by | latest | status |", "|---|---|---|---|---|"]
        for r in [r for r in t["rows"] if r["case"] == case]:
            if r["status"] == "not stated":
                continue
            by, got = [], []
            for f in r["flight"]:
                by.append(f"flight `{f['scenario']}` / {f['metric']}")
                got.append(f"{fmt(f['value'])} {'✅' if f['pass'] == 1 else '❌' if f['pass'] == 0 else '·'}")
            if r["design"]:
                d = r["design"]
                by.append(f"design: selected `{d['family']}` budget")
                got.append(f"{fmt(d['value'])} {'✅' if d['pass'] == 1 else '❌' if d['pass'] == 0 else '·'}")
            for m in r["modes"]:
                by.append(f"design loop: {m['mode']} / {m['metric']}")
                got.append(f"{fmt(m['value'])} {'✅' if m['pass'] == 1 else '❌' if m['pass'] == 0 else '·'}")
            for c in r.get("campaigns", []):
                by.append(f"campaign `{c['campaign']}` / {c['metric']} ({c['interpretation']}, level {fmt(c['level'])})")
                got.append(f"{c['k']} of {c['n']} runs {'✅' if c['answer'] == 'pass' else '❌' if c['answer'] == 'fail' else '·'}")
            for p in r["profile"]:
                by.append(f"profile `{p['scenario']}`: {fmt(p['angle_deg'])}° in {fmt(p['T_s'])} s")
                got.append("✅" if p["pass"] == 1 else "❌")
            L.append(f"| {r['label']} (`{r['key']}`){' †' if r['unconfirmed'] else ''} | {fmt(r['value'])} {r['unit']} | "
                     f"{'<br>'.join(by) or '—'} | {'<br>'.join(got) or '—'} | {r['status']}"
                     + (f" ({open_findings.note(by_row[(r['case'], r['key'])])})" if by_row.get((r["case"], r["key"])) else "") + " |")
        blank = [r["key"] for r in t["rows"] if r["case"] == case and r["status"] == "not stated"]
        L += ["", f"Not stated by the case (nothing to check): {', '.join(f'`{k}`' for k in blank) or 'none'}.", ""]
    L += ["## Metrics that report without judging", "", "| scenario | metric | why |", "|---|---|---|"]
    L += [f"| `{d['scenario']}` | {d['metric']} | {d['why']} |" for d in t["diagnostics"]]
    return "\n".join(L) + "\n"


def problems(t):
    bad = [f"metric decides nothing (give a requirement, a limit, or diagnostic = \"why\"): {x}" for x in t["undecided"]]
    bad += [f"requirement the case does not have: {x}" for x in t["unknown_key"]]
    bad += [f"stated requirement nothing checks: {r['case']} {r['key']}" for r in t["rows"] if r["status"].startswith("owed")]
    return bad


def check(t, register=None):
    """--check's lines and exit status: every problem printed REFUSED (with the entry that keeps it open, if one does), every
    stale entry named; 1 when a problem is not kept open or an entry is stale."""
    j = judged(t, register)
    bad = problems(t)
    lines = [f"REFUSED {b}" + (f" ({open_findings.note(j['open'][b])})" if b in j["open"] else "") for b in bad]
    lines += [f"NOTED {v} ({open_findings.note(e)})" for v, e in j["open"].items() if v not in bad]
    lines += [open_findings.stale_line(e) for e in j["stale"]]
    kept = sum(1 for b in bad if b in j["open"])
    lines.append(f"trace: {len(t['rows'])} requirement rows, {t['counts']['metrics']} metrics, {len(bad)} problem(s)"
                 + (f", {kept} kept open by the owner's word" if kept else "") + (f", {len(j['stale'])} stale open finding(s)" if j["stale"] else ""))
    return lines, 0 if j["ok"] else 1


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="refuse undecided metrics and unchecked requirements; write nothing")
    a = ap.parse_args(argv)
    t = build()
    bad = problems(t)
    if a.check:
        lines, status = check(t)
        print("\n".join(lines))
        return status
    write_text(ROOT / "results" / "TRACEABILITY.md", markdown(t))
    write_json(ROOT / "results" / "traceability.json", t, indent=1)
    for b in bad:
        print("owed:", b)
    return 0


if __name__ == "__main__":
    sys.exit(main())
