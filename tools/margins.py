#!/usr/bin/env python3
"""Node margins: the gain, phase, modulus and delay margins of each mode's closed loop (S13.7, T1; DR-ctl-002).

    python3 tools/margins.py [scenario ...]        -> results/MARGINS.json, results/MARGINS.md

The margins are the design's (node ctl_margin_loops, module margins, generated into the engine's adcs-design): this tool keeps
no relation of its own. It reads each scenario, builds the flight software's configuration blob (`adcs params`, as
tools/floquet.py does), decodes it, and asks the engine (`adcs design call margins::...`, tools/design_call.py) for each
mode's loop, axis by axis. A mode with no linear loop, or outside the four DR-ctl-002 names, is reported by name with the
reason and no number. The magnetic pointing loops (nadir_mtq) are the Floquet certificate's (tools/floquet.py): the stored
certificate's multipliers are quoted, not computed here. Margins are reported, never judged or tuned: the repository states
no limit for any of them.
Copyright (c) 2026 Agastya. All rights reserved.
"""
import json
import math
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from common import ROOT, write_text
from design_call import call, take

sys.path.insert(0, str(ROOT / "tools"))
import engine as E                                     # noqa: E402
import fswcfg                                          # noqa: E402

MS = ROOT / "matlab_sils"
OUT = ROOT / "results"
SCEN = MS / "data" / "scenarios"
# a scenario's mode words: the loop each is, by DR-ctl-002's names
ATTITUDE = {"nadir_fine": "fine hold", "target_fine": "fine hold", "sun_fine": "fine hold", "slew_fine": "slew"}
LAW = ["pid", "lqr", "smc"]
BDOT = ["bdot_gyro", "bdot_mag", "bdot_bangbang", "genbdot_l1"]
MTQ_LAW = ["mtq_pd", "mtq_lqr", "mtq_smc", "mtq_rate_damp", "mtq_lovera2004", "mtq_celani2015", "mtq_avanzini2021",
           "mtq_celani2026", "mtq_tango2013"]
STATUS = {0: "margins", 1: "no margin", 2: "no unit gain in the swept band", 3: "no linear loop"}
FIELDS = ["status", "wc_rad_s", "pm_deg", "dm_s", "wpc_rad_s", "gm_up_db", "gm_low_db", "modulus_margin", "w_modulus_rad_s"]


def blob(scenario, case, tmp):
    """The flight software's parameters a scenario boots with, decoded (`adcs params`)."""
    out = Path(tmp) / "boot.bin"
    r = subprocess.run([str(E.BIN), "params", str(SCEN / f"{scenario}.json"), "--case", str(MS / "cases" / f"{case}.csv"), "--out", str(out)],
                       cwd=MS, capture_output=True, text=True, env={**os.environ})
    if r.returncode:
        raise SystemExit(f"margins: {scenario}: adcs params failed: {r.stderr.strip()[-500:]}")
    return fswcfg.decode(out.read_bytes())


def loop(n, j, kp, ki, kd, tf, td, sample):
    """The design's margins of one loop, as a record (nan and inf as None: no value, no such margin)."""
    flat = call("margins::mg_margins", n, j, kp, ki, kd, tf, td)
    v = take(flat, *[1] * 9)
    rec = dict(zip(FIELDS, [None if (isinstance(x, float) and not math.isfinite(x)) else x for x in v]))
    rec["status"] = int(v[0])
    rec["status_word"] = STATUS[rec["status"]]
    rec["dm_ticks"] = None if rec["dm_s"] is None else rec["dm_s"]/sample      # in samples of the loop
    return rec


def mode_loops(mode, P, floquet):
    """One mode's loops, by axis, or the reason it has none."""
    if mode == "detumble":
        law = int(P["bdot_law"])
        status, gain, td = take(call("margins::mg_detumble_loop", law, P["bdot_k"], P["mtq_period"], P["mtq_meas"]), 1, 1, 1)
        if int(status) != 0:
            return {"loop": "detumble", "law": BDOT[law], "none": f"{STATUS[int(status)]}: {BDOT[law]} is not a linear law (a relay, or a gain in other units)"}
        return {"loop": "detumble", "law": BDOT[law], "rate loop": True, "gain_N_m_s": gain, "delay_s": td, "sample_s": P["mtq_period"],
                "axes": [dict(axis="xyz"[a], inertia=P["J"][a][a], **loop(1, P["J"][a][a], gain, 0.0, 0.0, 0.0, td, P["mtq_period"])) for a in range(3)]}
    if mode in ATTITUDE:
        law = int(P["rw_law"])
        td = call("margins::mg_rotor_delay", P["rw_dt"])[0]
        axes = []
        for a in range(3):
            kp, ki, kd = call("margins::mg_attitude_gains", law, a, P["rw_Kp"], P["rw_Ki"], P["rw_Kd"], P["rw_Klqr"], P["rw_lambda"],
                              P["rw_phi"], P["rw_Gs"], P["J"])
            axes.append(dict(axis="xyz"[a], inertia=P["J"][a][a], kp=kp, ki=ki, kd=kd, **loop(2, P["J"][a][a], kp, ki, kd, P["rate_lpf_s"], td, P["rw_dt"])))
        return {"loop": ATTITUDE[mode], "law": LAW[law], "rate_filter_s": P["rate_lpf_s"], "delay_s": td, "sample_s": P["rw_dt"], "axes": axes}
    if mode == "nadir_mtq":
        law = MTQ_LAW[int(P["mtq_law"])]
        row = next((x for x in (floquet or {}).get("laws", []) if x["law"] == law), None)
        if row is None:
            return {"loop": "nadir hold (magnetic)", "law": law, "none": "the Floquet certificate holds no multipliers for this law (tools/floquet.py)"}
        return {"loop": "nadir hold (magnetic)", "law": law, "floquet": {"max_mu": row["max_mu"], "certified": row["certified"], "dispatched": row["dispatched"],
                                                                           "source": "matlab_sils/store/pipeline/<case>/floquet.json (S7.15b, kept)"}}
    return {"loop": mode, "none": "outside DR-ctl-002's four modes (detumble, nadir hold, fine hold, slew): no attitude loop closed on a margin here"}


def modes_of(sc):
    f = sc.get("fsw", {})
    out = [f.get("start_mode")]
    for m in [f.get("auto_next")] + [s.get("mode") for s in f.get("schedule", [])]:
        if m and m not in out:
            out.append(m)
    return [m for m in out if m]


def run(names):
    names = names or sorted(p.stem for p in SCEN.glob("*.json"))
    res = {}
    with tempfile.TemporaryDirectory() as tmp:
        for s in names:
            sc = json.loads((SCEN / f"{s}.json").read_text())
            case = sc["case"]
            fq = MS / "store" / "pipeline" / case / "floquet.json"
            floquet = json.loads(fq.read_text()) if fq.is_file() else None
            P = blob(s, case, tmp)
            res[s] = {"case": case, "modes": {m: mode_loops(m, P, floquet) for m in modes_of(sc)}}
    return res


def fmt(x, nd=3):
    return "-" if x is None else f"{x:.{nd}g}"


def report(res):
    lines = ["# Margins of each mode's closed loop (S13.7, T1, DR-ctl-002)", "",
             "Written by `tools/margins.py`; the relations are the design's (ctl_margin_loops). Each row is one axis of the linearised loop",
             "L(s) = (kp + ki/s + kd s/(tf s + 1)) e^(-s Td) / (J s^n) (n = 2 an attitude loop, n = 1 the detumble's rate loop); Td is one",
             "sample and the hold's half sample; tf the rate filter's lag. Margins are reported, never judged or tuned: the repository",
             "states no limit for any of them. The developer's, unsigned. A '-' is no such margin (no phase crossover, or none to report).", "",
             "| scenario | mode (law) | axis | J kg m2 | wc rad/s | PM deg | delay margin s (samples) | GM up dB | GM down dB | modulus margin | status |",
             "|---|---|---|---|---|---|---|---|---|---|---|"]
    other = []
    for s, r in res.items():
        for m, d in r["modes"].items():
            if "axes" in d:
                for a in d["axes"]:
                    lines.append(f"| {s} | {m} ({d['law']}) | {a['axis']} | {fmt(a['inertia'])} | {fmt(a['wc_rad_s'])} | {fmt(a['pm_deg'])} | {fmt(a['dm_s'])} ({fmt(a['dm_ticks'])}) | "
                                 f"{fmt(a['gm_up_db'])} | {fmt(a['gm_low_db'])} | {fmt(a['modulus_margin'])} | {a['status_word']} |")
            elif "floquet" in d:
                other.append(f"- {s}, {m} ({d['law']}): Floquet, max |mu| {d['floquet']['max_mu']:.4f}, "
                             f"{'certified' if d['floquet']['certified'] else 'not certified'} (the stored certificate)")
            else:
                other.append(f"- {s}, {m}: {d['none']}")
    lines += ["", "## Modes with no margin row", ""] + sorted(set(other))
    return "\n".join(lines) + "\n"


def main(argv):
    res = run(argv)
    if not argv:
        write_text(OUT / "MARGINS.json", json.dumps(res, indent=1, sort_keys=True) + "\n")
        write_text(OUT / "MARGINS.md", report(res))
    for s, r in res.items():
        for m, d in r["modes"].items():
            ax = d.get("axes")
            print(s, m, d.get("law", ""), "" if not ax else "; ".join(f"{a['axis']}: PM {fmt(a['pm_deg'])} deg, dm {fmt(a['dm_s'])} s, {a['status_word']}" for a in ax),
                  "" if ax else (d.get("none") or f"Floquet max|mu| {d['floquet']['max_mu']:.4f}"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
