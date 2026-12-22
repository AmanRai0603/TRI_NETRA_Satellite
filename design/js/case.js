// case.js -- TRI-NETRA 3.0.0, stage C5 (docs/PLAN_3_0.md §5 C5): the Case screen, one case end to end, top to bottom (the owner's
// answer for C5: the full chain):
//   1. the case     its lines as the case states them (mission, orbit, mass, the requirements...), each with the node that declares it
//   2. the product  the design loop's choice of family (its selection), and the catalogue's products of the case's class, each part
//                   linked to its sheet on the Catalogue screen
//   3. the budgets  System's lines (system.js budgetLines): value, limit, margin and verdict, from the runs and budget files
//   4. the closures each requirement against the value achieved, as the Health view works them out (health.js, through see.js healthOf)
//   5. the health   the ADCS's worst health for the case, and each group's
//   6. the scenarios the case's own scenarios, then those whose product fits its class (scenario_match.js, decision D3), with Run and
//                   Visualise
// Nothing is worked out here that those modules do not already work out; this screen puts their answers for one case in one place.
// What the runs give is in the evidence (the installed application serves it; from file:// it is opened as a file), and without it
// each such value says so by name, as System and Health do.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, fileButton, choice, banner, badge, section, table, kv } from "./tn_ui.js";
import { budgetLines, VERDICTS, NO_EVIDENCE } from "./system.js";
import { healthOf, healthBadge } from "./see.js";
import { scenariosFor, productClasses, withClasses, caseClass } from "./scenario_match.js";
import { readCatalogue } from "./catalogue.js";

export const SCREEN = { id: "case", label: "Case", workstream: "C",
  what: "One case end to end: its lines, the product and parts, the budgets, the closures, the health and the scenarios that fly it." };

const DASH = "—";
const NOT_STATED = "not stated";
const stated = (v) => v !== null && v !== undefined && String(v).trim() !== "";
const RANGE_WORDS = { whole: "closes for the whole range", part: "closes for part of the range", fails: "fails for all of it", blocked: "blocked" };
export const STEPS = [["lines", "1. The case"], ["product", "2. The product and its parts"], ["budgets", "3. The budgets"],
  ["closures", "4. The closures"], ["health", "5. The health"], ["scenarios", "6. The scenarios that fly it"]];

function text(body) { return typeof body === "string" ? body : new TextDecoder().decode(body); }

/** The design's scenarios, each with the classes of its product. */
export function scenariosOfDesign(db) {
  const out = [];
  try {
    const st = db.prepare("SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE 'data/scenarios/%.json' ORDER BY \"path\"");
    try {
      while (st.step()) {
        const [path, body] = st.get();
        try {
          const s = JSON.parse(text(body));
          if (s && typeof s === "object") out.push({ ...s, id: s.id || path.replace(/^.*\//, "").replace(/\.json$/, "") });
        } catch (e) { /* a scenario that is not JSON is not offered */ }
      }
    } finally { st.free(); }
  } catch (e) { return out; }
  return withClasses(out, productClasses(db));
}

/** The design loop's selection for the case, from the evidence, or null. */
export function selectionOf(bundle, caseId) {
  const f = bundle && bundle.files ? bundle.files[`matlab_sils/store/pipeline/${caseId}/selection.json`] : null;
  return f && typeof f === "object" ? f : null;
}

export function view(ctx) {
  const m = ctx.design;
  if (!m || !m.db) return h("div", { "data-testid": "screen-case" }, section(SCREEN.label, h("p", {}, SCREEN.what),
    banner("info", "No design is open.", "Open a design above first: one of its cases is shown here end to end.")));
  const ids = [...m.cases.keys()].filter((c) => c !== "case_template");
  const root = h("div", { class: "tn-stack", "data-testid": "screen-case" });
  if (!ids.length) { fill(root, banner("info", "No case in this design.", "A case is shown end to end: this design holds none.")); return root; }
  const st = m.state || (m.state = {});
  const handed = ctx.handed && ctx.handed.to === "case" ? ctx.handed : null;
  if (handed && ids.includes(handed.case)) st.caseScreen = handed.case;
  if (!ids.includes(st.caseScreen)) st.caseScreen = ids[0];
  if (!m.catalogue) m.catalogue = readCatalogue(m.db);
  if (!m.caseScenarios) m.caseScenarios = scenariosOfDesign(m.db);
  const go = ctx.go;
  const nodeLink = (n) => (n && m.nodes.has(n) ? button(n, () => go(n), { kind: "quiet", testid: `case-node-${n}`, title: `Open ${n}: ${m.nodes.get(n).label}` }) : (n ? h("code", {}, n) : DASH));
  const body = h("div", { class: "tn-stack" });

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

  function linesStep(caseId, rows) {
    const n = rows.filter((r) => stated(r.value)).length;
    const req = rows.filter((r) => r.section === "req");
    const nreq = req.filter((r) => stated(r.value)).length;
    return h("div", {},
      h("p", { "data-testid": "case-lines-count" }, `${rows.length} lines, ${n} stated and ${rows.length - n} not stated. Of the ${req.length} requirements, ${nreq} are stated and ${req.length - nreq} are not.`),
      table([
        { label: "Section", render: (l) => l.section || DASH }, { label: "Key", mono: true, render: (l) => h("span", { "data-testid": "case-line", "data-key": l.key }, l.key) },
        { label: "Line", render: (l) => l.label || DASH },
        { label: "Value", render: (l) => h("span", { "data-testid": `case-line-${l.key}` }, stated(l.value) ? String(l.value) : NOT_STATED) },
        { label: "Unit", render: (l) => l.unit || DASH }, { label: "Declared by", render: (l) => (l.node ? nodeLink(l.node) : DASH) },
      ], rows, { testid: "case-lines" }));
  }

  function productStep(caseId, rows, bundle) {
    const cls = caseClass(rows);
    const sel = selectionOf(bundle, caseId);
    const cat = m.catalogue;
    const out = [];
    if (sel) {
      const fam = (sel.families || {})[sel.selected] || {};
      out.push(kv([["The design loop chose", h("span", { "data-testid": "case-selected" }, `${sel.selected || NOT_STATED}${fam.label ? ` — ${fam.label}` : ""}`)],
        ["Its status", h("span", { "data-testid": "case-selection-status" }, sel.status || NOT_STATED)], ["The product it sized", h("code", {}, fam.product || NOT_STATED)],
        ["Feasible", fam.feasible === true ? badge("yes", "ok") : fam.feasible === false ? badge("no", "warn") : NOT_STATED],
        ["What stands in its way", (fam.gaps || []).length ? h("ul", { "data-testid": "case-selection-gaps" }, fam.gaps.map((g) => h("li", {}, g))) : "nothing"],
        ["Read from", h("code", {}, `matlab_sils/store/pipeline/${caseId}/selection.json`)]]));
      out.push(table([
        { label: "Family", mono: true, render: (r) => h("span", { "data-testid": "case-family", "data-family": r.id }, r.id) },
        { label: "What it is", render: (r) => r.label || DASH },
        { label: "Feasible", render: (r) => (r.feasible === true ? badge("yes", "ok") : r.feasible === false ? badge("no", "warn") : NOT_STATED) },
        { label: "Gaps", render: (r) => String((r.gaps || []).length) }, { label: "", render: (r) => (r.id === sel.selected ? badge("chosen", "info") : "") },
      ], Object.entries(sel.families || {}).map(([id, f]) => ({ id, ...f })), { testid: "case-families", empty: "The selection names no family." }));
    } else {
      out.push(banner("info", "The design loop's choice is not shown.", `${NO_EVIDENCE}: the selection (matlab_sils/store/pipeline/${caseId}/selection.json) is one of the runs. The catalogue's products of the case's class are below.`));
    }
    const prods = [...cat.products.values()].filter((p) => cls && (p.classes || []).includes(cls));
    const partButton = (pn) => (cat.parts.has(pn)
      ? button(pn, () => ctx.handoff("catalogue", { kind: "parts", id: pn }), { kind: "quiet", testid: "case-part", title: `Open the sheet of ${pn} on the Catalogue screen` })
      : h("span", {}, `${pn} (not in the catalogue) `));
    out.push(h("p", { class: "tn-help", "data-testid": "case-products-count" }, cls
      ? `${prods.length} of the catalogue's ${cat.products.size} products fit the case's class, ${cls}.`
      : `The case states no class (meta.class), so no product is matched to it.`));
    out.push(table([
      { label: "Product", render: (p) => h("span", { "data-testid": "case-product", "data-id": p._id }, button(p._id, () => ctx.handoff("catalogue", { kind: "products", id: p._id }), { kind: "quiet", title: `Open the sheet of ${p._id}` })) },
      { label: "Family", render: (p) => h("span", {}, p.family || NOT_STATED, " ", sel && p.family === sel.selected ? badge("the family chosen", "info") : null) },
      { label: "What it is", render: (p) => p.label || DASH },
      { label: "Parts", render: (p) => h("span", {}, (p.fill || []).filter((f) => f.part).map((f) => h("span", {}, `${f.slot}: `, partButton(f.part)))) },
    ], prods, { testid: "case-products", empty: "No product of the catalogue fits this case." }));
    return h("div", {}, out);
  }

  function budgetsStep(caseId, bundle) {
    const { lines, scenarios, scenario } = budgetLines(m, caseId, bundle, st.caseScenario);
    st.caseScenario = scenario;
    const pick = choice("Scenario", scenarios.length ? scenarios.map((i) => [i, i]) : [["", "(none in the evidence)"]], { value: scenario, testid: "case-budget-scenario", disabled: !scenarios.length,
      help: "The scenario the pointing budget and the loop margins are read for; the rest are the case's.", onChange: (v) => { st.caseScenario = v; draw(); } });
    const cell = (l, col, content) => h("span", { "data-testid": `case-budget-${l.id}-${col}` }, content);
    return h("div", {}, pick.el, table([
      { label: "Group", render: (l) => l.group }, { label: "Line", render: (l) => h("span", { "data-testid": "case-budget", "data-id": l.id }, l.label) },
      { label: "Value", render: (l) => cell(l, "value", l.valueText) }, { label: "Limit", render: (l) => cell(l, "limit", l.limitText) },
      { label: "Margin", render: (l) => cell(l, "margin", l.marginText) },
      { label: "Verdict", render: (l) => { const [w, k] = VERDICTS[l.verdict]; return h("span", { "data-testid": `case-budget-${l.id}-verdict`, "data-verdict": l.verdict }, badge(w, k)); } },
      { label: "From", render: (l) => h("span", {}, l.source, " ", l.node && m.nodes.has(l.node) ? nodeLink(l.node) : null) },
    ], lines, { testid: "case-budgets" }));
  }

  function closuresStep(r) {
    return table([
      { label: "Closure", render: (c) => h("span", { "data-testid": "case-closure", "data-id": c.id, "data-verdict": c.verdict || "", "data-answer": c.answer || "" }, nodeLink(c.id)) },
      { label: "What it judges", render: (c) => c.kpi || DASH }, { label: "Requirement", render: (c) => nodeLink(c.requirement) },
      { label: "Achieved by", render: (c) => nodeLink(c.achieved) }, { label: "By", render: (c) => c.by || DASH },
      { label: "Answer", render: (c) => c.answer || DASH }, { label: "Over its range", render: (c) => h("span", { "data-testid": `case-closure-${c.id}-verdict` }, RANGE_WORDS[c.verdict] || c.verdict || DASH) },
      { label: "Why", render: (c) => c.range || c.why || DASH },
    ], r.closures, { testid: "case-closures", empty: "No closure is declared for this case." });
  }

  function healthStep(r) {
    return h("div", {},
      h("p", { "data-testid": "case-health-adcs", "data-health": r.adcs }, "The ADCS for this case: ", healthBadge(r.adcs)),
      table([
        { label: "Group", render: (g) => h("span", { "data-testid": "case-health-group", "data-group": g.group, "data-health": g.health }, g.group) },
        { label: "Health", render: (g) => healthBadge(g.health) },
        { label: "Nodes by health", render: (g) => Object.entries(g.count).map(([k, n]) => `${n} ${k}`).join(", ") },
      ], r.groups, { testid: "case-health-groups" }),
      h("p", { class: "tn-help" }, "Each node's health, and the trace from a closure to its cause, are on Explore's Health tab."));
  }

  function scenariosStep(caseId, rows) {
    const cls = caseClass(rows);
    const { own, fits } = scenariosFor(m.caseScenarios, caseId, cls);
    const all = [...own.map((s) => ({ s, own: true })), ...fits.map((s) => ({ s, own: false }))];
    return h("div", {},
      h("p", { "data-testid": "case-scenarios-count" }, `${own.length} scenarios are made for ${caseId}; ${fits.length} more fit it (their product fits ${cls || "no class"}).`),
      table([
        { label: "Scenario", render: (x) => h("span", { "data-testid": "case-scenario", "data-id": x.s.id, "data-own": x.own ? "1" : "0" }, x.s.id) },
        { label: "What it flies", render: (x) => x.s.label || DASH },
        { label: "Made for", render: (x) => (x.own ? "this case" : x.s.case || DASH) },
        { label: "", render: (x) => h("span", {}, button("Run", () => ctx.handoff("explore", { scenario: x.s.id, case: caseId }), { kind: "quiet", testid: "case-run", title: `Fly ${x.s.id} on ${caseId}: Explore opens` }),
          button("Visualise", () => ctx.handoff("visualise", { scenario: x.s.id, case: caseId }), { kind: "quiet", testid: "case-visualise", title: `See ${x.s.id} in 2D and 3D` })) },
      ], all, { testid: "case-scenarios", empty: "No scenario flies this case." }));
  }

  function draw() {
    const caseId = st.caseScreen;
    const rows = m.cases.get(caseId) || [];
    const bundle = m.evidence.bundle;
    const title = (rows.find((r) => r.key === "meta.title") || {}).value || "";
    const pick = choice("Case", ids.map((i) => [i, i]), { value: caseId, testid: "case-pick",
      help: "The case shown end to end, from its lines to the scenarios that fly it.", onChange: (v) => { st.caseScreen = v; st.caseScenario = ""; draw(); } });
    const ev = bundle
      ? banner("ok", "Run evidence loaded.", `From ${m.evidence.from || "the evidence files"}: ${Object.keys(bundle.files).length} files.`)
      : banner("info", "No run evidence.", `The design loop's choice, the budgets' values and the closures that need a run are in the runs, which the design database does not hold: the installed application serves them, or open the evidence files. Until then each says '${NO_EVIDENCE}', by name.`);
    const got = healthOf(m, caseId);
    const step = (id, el) => section(STEPS.find(([k]) => k === id)[1], el);
    fill(body, h("div", { class: "tn-stack" }, pick.el, title ? h("p", { "data-testid": "case-title" }, title) : null),
      h("div", { class: "tn-stack" }, fileButton("Open evidence files…", loadFile, { accept: ".json", testid: "case-evidence-file" }), ev),
      step("lines", h("div", { "data-testid": "case-step-lines" }, linesStep(caseId, rows))),
      step("product", h("div", { "data-testid": "case-step-product" }, productStep(caseId, rows, bundle))),
      step("budgets", h("div", { "data-testid": "case-step-budgets" }, budgetsStep(caseId, bundle))),
      step("closures", h("div", { "data-testid": "case-step-closures" }, got.error ? banner("error", "The closures cannot be worked out.", got.error) : closuresStep(got.result))),
      step("health", h("div", { "data-testid": "case-step-health" }, got.error ? banner("error", "The health cannot be worked out.", got.error) : healthStep(got.result))),
      step("scenarios", h("div", { "data-testid": "case-step-scenarios" }, scenariosStep(caseId, rows))));
  }
  fill(root, h("h1", {}, "Case, end to end"), body);
  draw();
  // the installed app's runs may arrive after this is drawn (the shell keeps its fetch as m.evidenceWaiting): draw again then
  if (!m.evidence.bundle && m.evidenceWaiting) m.evidenceWaiting.then(() => { if (m.evidence.bundle && root.isConnected) draw(); });
  return root;
}
