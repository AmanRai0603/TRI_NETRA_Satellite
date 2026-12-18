// system.js -- TRI-NETRA, the System workspace's budgets (docs/S8_INVENTORY.md S8.8; docs/PLAN_2_0.md S8 "System"): every ADCS budget of one
// case in one view, each line with its value, its limit, the margin, a verdict in words and where it comes from.
//
//   mass, power, volume    the design loop's selection of the case (matlab_sils/store/pipeline/<case>/selection.json), the budget of the family it chose
//   pointing               results/pointing_budget.json (tools/pointing_budget.py: the design's gp_0..gp_5 methods, asked of the engine), per scenario;
//                          and the flown APE and AKE of the case's soft-OILS run
//   loop margins           results/MARGINS.json (tools/margins.py, floquet.py): delay, phase, gain and modulus margins, reported and not judged
//   flight software        the case's soft-OILS run (matlab_sils/store/pipeline/<case>/soft_oils.json): CPU load, deadline margin, overruns;
//                          stack, flash and RAM are not measured by anything that keeps its result, and say so by name
//   the declared loop      the loops of the opened design (meta `loops`, and each node's own), and what the design loop reached
//
// Nothing here works a budget out: a value is read from the design's own method's output (the files above, as the tools wrote them),
// a limit from the case's requirement rows (req.mass, req.pavg, req.ppk, req.vol, req.ape, req.ake) of the opened design. The only
// arithmetic is limit minus value. A value or limit the evidence does not hold is shown by name ("no limit stated", "not measured",
// "evidence not in the opened design"), never as a number made up. The evidence is the bundle the Health view uses
// (tools/evidence_files.py bundle; the installed application serves it at /v1/evidence).
//
//   budgetLines(model, caseId, bundle, scenario)   { lines, scenarios, scenario }
//   systemView(model, { go, screen })              the whole workspace
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, fileButton, choice, banner, badge, section, table } from "./tn_ui.js";

const DASH = "—";
export const NO_EVIDENCE = "evidence not in the opened design";
const fmt = (v) => String(Number(Number(v).toPrecision(6)));
const num = (v) => typeof v === "number" && Number.isFinite(v);
const slug = (s) => String(s).replace(/[^A-Za-z0-9_]+/g, "_");

/** The words of each verdict, and the colour that goes with the word. */
export const VERDICTS = {
  within: ["within the limit", "ok"], over: ["over the limit", "error"], nolimit: ["no limit stated", "info"],
  reported: ["reported, not judged", "info"], notmeasured: ["not measured", "warn"], notstated: ["not stated", "warn"],
  incomplete: ["incomplete", "warn"], noevidence: [NO_EVIDENCE, "warn"], refused: ["refused", "error"],
  certified: ["certified", "ok"], notcertified: ["not certified", "warn"], converged: ["converged", "ok"], notconverged: ["did not converge", "warn"],
  declared: ["declared", "ok"], notolerance: ["declared, tolerance not stated", "warn"], undefined: ["not defined", "info"],
};

/** The case's requirement row `key` in the unit the budget is in: { value, text, node } or { none: why } or { refused: why }. */
function limitOf(m, caseId, key, unit) {
  const row = (m.cases.get(caseId) || []).find((r) => r.key === key);
  if (!row) return { none: `${key} is not a row of the case ${caseId}`, key };
  const node = row.node && m.nodes.has(row.node) ? row.node : null;
  if (row.value === null || row.value === undefined || String(row.value).trim() === "") return { none: `${key} has no value in the case ${caseId}`, key, node };
  const v = Number(row.value);
  if (!Number.isFinite(v)) return { refused: `${key} of the case ${caseId} is "${row.value}", which is not a number`, key, node };
  if (row.unit !== unit) return { refused: `${key} of the case ${caseId} is stated in ${row.unit || "no unit"}, not in ${unit}: it is not compared`, key, node };
  return { value: v, key, node, unit };
}

/** One line of the view. `value` null with `missing` ("notstated", "notmeasured", "noevidence", "undefined") says why by name. */
function line(o) {
  const L = { id: o.id, group: o.group, label: o.label, unit: o.unit || "", value: null, valueText: "", limit: null, limitText: "", margin: null, marginText: DASH,
    verdict: "", why: o.why || "", source: o.source || "", node: o.node || null };
  const lim = o.limit || null;
  if (num(o.value)) { L.value = o.value; L.valueText = `${fmt(o.value)}${o.unit ? ` ${o.unit}` : ""}`; } else { L.valueText = o.valueText || VERDICTS[o.missing || "notmeasured"][0]; }
  if (o.limitText) { L.limitText = o.limitText; if (num(o.limitValue)) L.limit = o.limitValue; }
  else if (lim && num(lim.value)) { L.limit = lim.value; L.limitText = `${o.dir === "min" ? "at least" : "at most"} ${fmt(lim.value)}${o.unit ? ` ${o.unit}` : ""}`; }
  else if (lim && lim.refused) L.limitText = `refused: ${lim.refused}`;
  else if (lim && lim.none) L.limitText = `no limit stated (${lim.none})`;
  else L.limitText = o.noLimit || "no limit stated";
  if (lim && lim.node && !L.node) L.node = lim.node;
  if (o.verdict) L.verdict = o.verdict;
  else if (!num(o.value)) L.verdict = o.missing || "notmeasured";
  else if (lim && lim.refused) L.verdict = "refused";
  else if (L.limit === null) L.verdict = o.reported ? "reported" : "nolimit";
  else {
    L.margin = o.dir === "min" ? o.value - L.limit : L.limit - o.value;
    L.marginText = `${fmt(L.margin)}${o.unit ? ` ${o.unit}` : ""}`;
    L.verdict = L.margin >= 0 ? "within" : "over";
  }
  return L;
}

const minOf = (axes, k) => { const v = axes.map((a) => a[k]).filter(num); return v.length ? Math.min(...v) : null; };

/** Every line of the budget view of one case, for one scenario (the pointing budget and the loop margins are the scenario's). */
export function budgetLines(m, caseId, bundle, scenario) {
  const files = bundle && bundle.files ? bundle.files : null;
  const miss = files ? "notmeasured" : "noevidence";
  const pipe = (f) => `matlab_sils/store/pipeline/${caseId}/${f}`;
  const SEL = pipe("selection.json"), OILS = pipe("soft_oils.json"), PB = "results/pointing_budget.json", MG = "results/MARGINS.json";
  const sel = files && files[SEL];
  const ledger = files && files[OILS];
  const pb = ((files && files[PB]) || []).filter((e) => e.case === caseId);
  const mg = Object.entries((files && files[MG]) || {}).filter(([, v]) => v && v.case === caseId).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const scenarios = [...new Set([...pb.map((e) => e.scenario), ...mg.map(([k]) => k)])];
  if (!scenarios.includes(scenario)) scenario = scenarios[0] || "";
  const L = [];
  const reason = (what, file) => (files ? `${file} has no ${what} for the case ${caseId}` : NO_EVIDENCE);

  // ---- mass, power, volume: the design loop's budget of the family it chose
  const fam = sel && sel.families && sel.families[sel.selected];
  const bud = fam && fam.budget;
  const selSrc = `${SEL} (the design loop's choice${sel ? `, family ${sel.selected}, ${sel.status}` : ""})`;
  const rows = [["mass", "ADCS mass", "mass_kg", "req.mass", "Kilogram", "kg"], ["power_avg", "ADCS orbit-average power", "power_W", "req.pavg", "Watt", "W"],
    ["volume", "ADCS volume", "volume_L", "req.vol", "Litre", "L"]];
  for (const [id, label, k, req, unit, u] of rows) {
    L.push(line({ id, group: "Mass, power and volume", label, unit: u, value: bud ? bud[k] : null, missing: miss, limit: limitOf(m, caseId, req, unit), source: selSrc,
      why: bud ? "" : reason("selection", SEL) }));
  }

  // ---- the soft-OILS run: the flown power and pointing, the flight software's CPU and deadline
  const run = ledger && ledger.oils;
  const metric = (id) => ((run && run.metrics) || []).find((x) => x.id === id);
  const runSrc = `${OILS} (the case's soft-OILS run${run && run.oils ? `, ${run.oils.time_base}, ${run.oils.ticks} ticks` : ""})`;
  const flown = (id, group, label, mid, req, unit, u, node) => {
    const x = metric(mid);
    L.push(line({ id, group, label, unit: u, value: x ? x.value : null, missing: miss, limit: limitOf(m, caseId, req, unit), source: runSrc, node, why: x ? "" : reason(mid, OILS) }));
  };
  flown("power_flown_avg", "Mass, power and volume", "ADCS orbit-average power, flown in soft OILS", "power_mean", "req.pavg", "Watt", "W", null);
  flown("power_flown_peak", "Mass, power and volume", "ADCS peak power, flown in soft OILS", "power_peak", "req.ppk", "Watt", "W", null);

  // ---- pointing
  const G = "Pointing";
  flown("pt_oils_ape", G, "APE flown in soft OILS (line of sight, p99.73)", "ape_los_p9973", "req.ape", "Degree", "deg", "p1k_0");
  flown("pt_oils_ake", G, "AKE flown in soft OILS (line of sight, p99.73)", "ake_los_p9973", "req.ake", "Degree", "deg", "p1k_1");
  const e = pb.find((x) => x.scenario === scenario);
  if (!e) {
    L.push(line({ id: "pt_none", group: G, label: `Pointing budget gp_0 to gp_5, scenario ${scenario || DASH}`, missing: miss, source: PB, node: "gp_5",
      why: files ? `${PB} has no pointing budget for ${scenario ? `the scenario ${scenario}` : `the case ${caseId}`} (tools/pointing_budget.py judges the star-tracker cases' fine-pointing scenarios)` : NO_EVIDENCE }));
  } else {
    let ape = limitOf(m, caseId, "req.ape", "Degree");
    if (num(ape.value) && num(e.req_ape_deg) && ape.value !== e.req_ape_deg) ape = { refused: `the case states req.ape ${fmt(ape.value)} deg, the budget was made against ${fmt(e.req_ape_deg)} deg: run tools/pointing_budget.py again`, key: "req.ape", node: ape.node };
    const ake = limitOf(m, caseId, "req.ake", "Degree");
    const src = `${PB} (scenario ${e.scenario}, product ${e.product}; flown ${e.flown_from})`;
    const unstated = (t) => ((e.unstated || []).find((x) => x.term === t) || {}).what || "";
    const term = (id, gp, label, cls, lim) => L.push(line({ id, group: G, label: `${gp} ${label}${cls ? ` (${cls})` : ""}`, unit: "deg", value: e.terms_deg[gp], missing: "notstated", limit: lim, source: src, node: gp,
      noLimit: "no limit stated (the requirement is on the sum)", why: e.terms_deg[gp] === null ? unstated(gp) : "" }));
    term("pt_gp_0", "gp_0", "knowledge (the flown AKE)", "", ake);
    term("pt_gp_1", "gp_1", "control (inferred, reported, not added)", "", null);
    L.push(line({ id: "pt_flown", group: G, label: "Flown APE alone (random)", unit: "deg", value: e.flown_ape_deg, missing: "notstated", limit: ape, source: src, node: "gp_5" }));
    term("pt_gp_2", "gp_2", "payload alignment", e.classes.gp_2, null);
    term("pt_gp_3", "gp_3", "thermal distortion", e.classes.gp_3, null);
    term("pt_gp_4", "gp_4", "jitter", e.classes.gp_4, null);
    const incomplete = e.total_deg === null || e.total_deg === undefined;
    L.push(line({ id: "pt_total", group: G, label: "APE budget total gp_5 (flown APE and gp_2 to gp_4 by their classes)", unit: "deg", value: e.total_deg, missing: "incomplete", limit: ape, source: src, node: "gp_5",
      why: incomplete ? e.verdict : e.verdict }));
    const r = e.rpe || {};
    L.push(line({ id: "pt_rpe", group: G, label: "Relative pointing error (RPE)", unit: "deg", value: r.flown_rpe_deg, missing: "notstated", limit: limitOf(m, caseId, "req.rpe", "Degree"), source: `${src}, its rpe part`, node: "p1k_2", why: r.verdict || "" }));
  }

  // ---- loop margins of the scenario: reported, never judged
  const GM = "Loop margins";
  const MGN = "ctl_margin_loops";
  const entry = mg.find(([k]) => k === scenario);
  if (!entry) {
    L.push(line({ id: "mg_none", group: GM, label: `Loop margins, scenario ${scenario || DASH}`, missing: miss, source: MG, node: MGN, why: reason("loop margins", MG) }));
  } else {
    for (const [mode, x] of Object.entries(entry[1].modes || {})) {
      const src = `${MG} (scenario ${entry[0]}, mode ${mode}, loop ${x.loop || DASH}${x.law ? `, law ${x.law}` : ""})`;
      const mid = slug(mode);
      if (x.axes) {
        const ax = x.axes;
        const ms = [["dm", "Delay margin", "dm_s", "s"], ["pm", "Phase margin", "pm_deg", "deg"], ["gml", "Gain margin, lowest", "gm_low_db", "dB"], ["gmu", "Gain margin, upper", "gm_up_db", "dB"],
          ["mod", "Modulus margin", "modulus_margin", ""]];
        for (const [k, name, f, u] of ms) {
          const v = minOf(ax, f);
          L.push(line({ id: `mg_${mid}_${k}`, group: GM, label: `${name}, worst axis, ${mode}`, unit: u, value: v, missing: "undefined", source: src, node: MGN, reported: true,
            noLimit: "no limit stated (loop margins are reported, not judged)", why: v === null ? `${f} is not defined for any axis of this loop` : "" }));
        }
      } else if (x.floquet) {
        L.push(line({ id: `mg_${mid}_floquet`, group: GM, label: `Floquet multiplier, largest, ${mode}`, value: x.floquet.max_mu, missing: "undefined", source: `${src}; ${x.floquet.source || ""}`, node: MGN,
          noLimit: "no limit stated (loop margins are reported, not judged)", verdict: x.floquet.certified ? "certified" : "notcertified" }));
      } else {
        L.push(line({ id: `mg_${mid}_none`, group: GM, label: `Loop margins, ${mode}`, missing: "undefined", source: src, node: MGN, why: x.none || "no linear loop" }));
      }
    }
  }

  // ---- the flight software in soft OILS
  const F = "Flight software";
  const t = run && run.oils;
  const ft = (id, label, v, extra) => L.push(line({ id, group: F, label, value: t ? v : null, missing: miss, source: runSrc, why: t ? "" : reason("soft-OILS run", OILS), ...extra }));
  ft("fsw_cpu_mean", "CPU load, mean", t && t.cpu_load_mean, { unit: "", node: "gx_1", noLimit: "no limit stated (the case has no CPU requirement row)" });
  ft("fsw_cpu_max", "CPU load, highest", t && t.cpu_load_max, { unit: "", node: "gx_1", noLimit: "no limit stated (the case has no CPU requirement row)" });
  ft("fsw_deadline", "Margin to the tick deadline, worst case", t && t.worst_case_margin_s, { unit: "s", dir: "min", node: "l3_oils_row_03",
    limit: { value: 0 }, limitText: t ? `at least 0 s: every tick finishes by its deadline of ${t.deadline_s} s` : "at least 0 s: every tick finishes by its deadline", limitValue: 0 });
  ft("fsw_overruns", "Ticks past their deadline", t && t.overruns, { unit: "", dir: "max", node: "l3_oils_row_03", limit: { value: 0 }, limitText: "at most 0", limitValue: 0 });
  const STACK = "tools/fsw_stack.py";
  L.push(line({ id: "fsw_stack", group: F, label: "Flight software stack, deepest path", missing: "notmeasured", node: "l3_fsw_row_08", source: STACK,
    why: `${STACK} works it out from a firmware build and keeps no result: it is not in the evidence. Run it to read the deepest path against the stack link.ld reserves.` }));
  L.push(line({ id: "fsw_flash", group: F, label: "Flight software flash (code and constants)", missing: "notmeasured", source: "fsw/Makefile, fsw/targets/qemu-mps2/link.ld",
    why: "the flight build writes no map or size output, so no flash figure exists; the link script's regions are the emulator's, not a flight computer's" }));
  L.push(line({ id: "fsw_ram", group: F, label: "Flight software RAM (data, bss and stack)", missing: "notmeasured", source: "fsw/Makefile, fsw/targets/qemu-mps2/link.ld",
    why: "the flight build writes no map or size output, so no RAM figure exists; the link script's regions are the emulator's, not a flight computer's" }));

  // ---- the declared loop
  const D = "The declared loop";
  const lp = sel && sel.converged !== undefined;
  L.push(line({ id: "design_loop", group: D, label: "The design loop (sizing, mass and inertia, demand)", unit: "iterations", value: lp ? sel.iterations : null, missing: miss, source: selSrc,
    limitText: "no iteration limit stated", node: "gb", verdict: lp ? (sel.converged ? "converged" : "notconverged") : undefined, why: lp ? "" : reason("selection", SEL) }));
  for (const l of m.loops) {
    L.push(line({ id: `loop_${slug(l.block)}_${slug(l.id)}`, group: D, label: `Loop ${l.id} settles ${(l.settles || []).join(", ") || DASH}`, missing: "notstated", source: `the opened design: loop ${l.id} of ${l.block}`, node: l.block,
      value: null, valueText: "declared", limitText: l.tolerance === null || l.tolerance === undefined || l.tolerance === "" ? "no tolerance stated" : `tolerance ${l.tolerance}`, verdict: l.tolerance === null || l.tolerance === undefined || l.tolerance === "" ? "notolerance" : "declared",
      why: `${l.note || "no note"}; ${l.max ? `at most ${l.max} iterations` : "no iteration limit stated"}` }));
  }
  let refusedCycles = [];
  try { refusedCycles = JSON.parse(m.meta.cycles_refused || "[]"); } catch (err) { refusedCycles = []; }
  refusedCycles.forEach((c, i) => L.push(line({ id: `cycle_${i}`, group: D, label: "A cycle with no declared loop", missing: "refused", source: "the opened design: cycles_refused", verdict: "refused", why: typeof c === "string" ? c : JSON.stringify(c) })));
  for (const x of L) if (x.verdict === undefined || x.verdict === "") x.verdict = "notmeasured";
  return { lines: L, scenarios, scenario };
}

/** The workspace: a case, a scenario, the evidence, then every line in groups. */
export function systemView(m, { go, screen }) {
  const ids = [...m.cases.keys()].filter((c) => c !== "case_template");
  if (!ids.length) return banner("info", "No case in this design.", "The budgets are read for a case: this design holds none.");
  const st = m.state;
  if (!ids.includes(st.systemCase)) st.systemCase = ids[0];
  screen("system");
  const body = h("div", { "data-testid": "system" });
  function draw() {
    const caseId = st.systemCase;
    const bundle = m.evidence.bundle;
    const { lines, scenarios, scenario } = budgetLines(m, caseId, bundle, st.systemScenario);
    st.systemScenario = scenario;
    const pickCase = choice("Case", ids.map((i) => [i, i]), { value: caseId, testid: "system-case",
      help: "The case whose budgets are shown: its requirements are the limits, and its runs are the values.", onChange: (v) => { st.systemCase = v; st.systemScenario = ""; draw(); } });
    const pickScenario = choice("Scenario", scenarios.length ? scenarios.map((i) => [i, i]) : [["", "(none in the evidence)"]], { value: scenario, testid: "system-scenario", disabled: !scenarios.length,
      help: "The scenario the pointing budget and the loop margins are read for; mass, power, volume, the flight software and the loop are the case's.", onChange: (v) => { st.systemScenario = v; draw(); } });
    const loadFile = async (files) => {
      const f = files[0];
      try {
        const j = JSON.parse(await f.text());
        if (!j || typeof j !== "object" || !j.files || typeof j.files !== "object") throw new Error("it is not an evidence file: it has no files");
        m.evidence = { bundle: j, from: f.name };
        m.healthCache.clear();
        draw();
      } catch (err) { fill(body, banner("error", "Not opened.", `${f.name}: ${err.message}`)); }
    };
    const open = h("div", { class: "tn-stack" }, fileButton("Open evidence files…", loadFile, { accept: ".json", testid: "system-evidence-file" }),
      h("p", { class: "tn-help" }, "The runs and budgets that give each value, as python3 tools/evidence_files.py bundle CASE writes them; the installed application serves them itself."));
    const ev = bundle
      ? banner("ok", "Evidence loaded.", `From ${m.evidence.from || "the evidence files"}: ${Object.keys(bundle.files).length} files.`)
      : banner("info", "No evidence.", `The values are in the runs and budget files, which the design database does not hold: the installed application serves them, or open the evidence files. Until then every value says '${NO_EVIDENCE}', by name; the limits are the case's own.`);
    const groups = [];
    for (const l of lines) { if (!groups.length || groups[groups.length - 1][0] !== l.group) groups.push([l.group, []]); groups[groups.length - 1][1].push(l); }
    const nodeButton = (n) => (n && m.nodes.has(n) ? button(n, () => go(n), { kind: "quiet", testid: `sys-node-${n}`, title: `Open ${n}: ${m.nodes.get(n).label}` }) : null);
    const cell = (l, col, content) => h("span", { "data-testid": `sys-${l.id}-${col}` }, content);
    const columns = [
      { label: "Line", render: (l) => h("span", { "data-testid": `sys-${l.id}` }, l.label, l.why ? h("div", { class: "tn-help", "data-testid": `sys-${l.id}-why` }, l.why) : null) },
      { label: "Value", render: (l) => cell(l, "value", l.valueText) },
      { label: "Limit", render: (l) => cell(l, "limit", l.limitText) },
      { label: "Margin", render: (l) => cell(l, "margin", l.marginText) },
      { label: "Verdict", render: (l) => { const [w, k] = VERDICTS[l.verdict]; return h("span", { "data-testid": `sys-${l.id}-verdict` }, badge(w, k)); } },
      { label: "Source", render: (l) => h("span", { "data-testid": `sys-${l.id}-source` }, l.source, " ", nodeButton(l.node)) },
    ];
    fill(body, h("div", { class: "tn-stack" }, pickCase.el, pickScenario.el), open, ev,
      ...groups.map(([g, ls], i) => section(g, table(columns, ls, i === 0 ? { testid: "system-lines" } : { testid: `system-table-${slug(g)}` }))));
  }
  draw();
  return body;
}
