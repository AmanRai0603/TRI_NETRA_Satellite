// variation.js -- TRI-NETRA, a variation of a case and its impact (docs/S8_INVENTORY.md S8.7; decision D4, DR-app-004; docs/PLAN_2_0.md S8
// "See the impact"). A variation is a case file (<id>.tncase, the schema's case format): it names its base case and the design it was
// made on, and holds only the values and ranges it changes, kept as --set lines. It never edits the design.
//
// Each line is one of three things, said by name, never guessed:
//   a row of the base case       (orbit.alt, req.ape, ...)   its value and its range; the closures, the budgets and the run take it
//   a stated node of the design  (kpi_verdict_confidence)    its value; the closures take it, the run does not (the engine flies the
//                                                             design's stated values) and says so
//   a run setting                (engine.<name>, fsw.<name>, time.<name>, ...)   `adcs run --set`; the run only
// Anything else is refused by name.
//
// Its impact, against the design as it is: the health map (health.js, the same code as Explore, Health) worked out on the design and on
// the design with the variation's rows in it, closure by closure and node by node; the budgets (system.js, the same lines as System) the
// same way; and, once flown in the installed app beside its base (same seed, same duration), each KPI of the two runs and the budget lines
// a soft-OILS run gives (the flown power and pointing, the flight software's CPU and deadline) read from the two runs.
//
//   checkVariation(model, v)                      { lines, problems }       (model: see.js loadDesign)
//   variationBytes(SQL, model, v, { by, at })     the .tncase's bytes, or VariationRefused
//   readVariation(SQL, bytes, name)               { id, base, label, scenario, note, design, by, at, lines }, or VariationRefused
//   impact(model, v, { bundle, scenario, runs })  { lines, closures, nodes, adcs, budgets, scenario, kpis, design }
//   scenariosOf(model, caseId)                    the design's scenarios that fly the case: its own first, then the others whose product
//                                                 fits its class (D3, B1; scenario_match.js)
//   flownOf(model, v)                             { caseLines, set, changes, notFlown }: what a run takes of it, as the installed
//                                                 application's POST /v1/variation/run takes it (S8.15b: the page's engine flies it)
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readDesign, health } from "./health.js";
import { budgetLines, VERDICTS } from "./system.js";
import { checkBytes, newFileBytes } from "./tnfile.js";
import { scenariosFor, fitsWhy, productClasses, withClasses, caseClass } from "./scenario_match.js";

/** What a variation cannot be, said by name. */
export class VariationRefused extends Error {}

export const SETTING_SECTIONS = ["engine", "fsw", "time", "initial", "environment", "faults", "metrics"];
const SETTINGS_WORDS = SETTING_SECTIONS.map((s) => `${s}.<name>`).join(", ");
const ID = /^[A-Za-z0-9_.-]{1,128}$/;
const NUM = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
const isNum = (s) => s !== null && s !== undefined && NUM.test(String(s).trim()) && Number.isFinite(Number(s));
const blank = (s) => s === null || s === undefined || String(s).trim() === "";
const str = (s) => (s === null || s === undefined ? "" : String(s).trim());
export const KIND_WORDS = { case: "case row", node: "stated node", setting: "run setting" };
const KIND_OF_WORD = Object.fromEntries(Object.entries(KIND_WORDS).map(([k, w]) => [w, k]));
export const ACTS = {
  case: "the closures, the budgets and the run (a row of the case)",
  node: "the closures (not the run: the engine flies the design's stated value)",
  setting: "the run only",
};
const OILS = (c) => `matlab_sils/store/pipeline/${c}/soft_oils.json`;

function hdOf(m) { if (!m.hd) m.hd = readDesign(m.db); return m.hd; }

function rowsOf(db, sql, params = []) {
  const st = db.prepare(sql);
  try { st.bind(params); const out = []; while (st.step()) out.push(st.get()); return out; } finally { st.free(); }
}

/** The design's scenarios that fly a case: [{ id, case, product, classes, label }] (its engine inputs, data/scenarios/*.json), the case's
 *  own first, then the others whose product fits its class (D3, B1). */
export function scenariosOf(m, caseId) {
  if (!m.scenarioList) {
    m.scenarioList = [];
    let rows = [];
    try { rows = rowsOf(m.db, "SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE 'data/scenarios/%.json' ORDER BY \"path\""); } catch (e) { rows = []; }
    for (const [p, body] of rows) {
      try {
        const j = JSON.parse(typeof body === "string" ? body : new TextDecoder().decode(body));
        m.scenarioList.push({ id: p.slice("data/scenarios/".length, -".json".length), case: j.case || "", product: j.product || "", label: j.label || "" });
      } catch (e) { /* a scenario that is not JSON is not offered */ }
    }
    m.scenarioList = withClasses(m.scenarioList, productClasses(m.db));
  }
  const { own, fits } = scenariosFor(m.scenarioList, caseId, caseClass(m.cases && m.cases.get(caseId)));
  return [...own, ...fits];
}

/** One line as the variation holds it, checked against the open design: the normalised line, or a refusal by name. */
function checkLine(m, base, rows, ln) {
  const key = str(ln.key), value = str(ln.value), lo = str(ln.lo), hi = str(ln.hi);
  if (!key) throw new VariationRefused("a line names no key");
  if (!value && !lo && !hi) throw new VariationRefused(`${key} changes nothing: give a value, or a range (low and high), or both`);
  const row = rows.find((r) => r.key === key);
  const text = (v, l, x) => `${key}${v ? `=${v}` : ""}${l || x ? ` [${l}, ${x}]` : ""}`;
  if (row) {
    if (key.startsWith("meta.")) throw new VariationRefused(`${key}: a variation changes values and ranges, not what the case is (its meta rows)`);
    const numeric = isNum(row.value) || blank(row.value);
    if (value && numeric && !isNum(value)) throw new VariationRefused(`${key} = "${value}": not a number (the case states ${blank(row.value) ? "no value" : row.value}${row.unit ? ` ${row.unit}` : ""})`);
    for (const [w, x] of [["low end", lo], ["high end", hi]]) if (x && !isNum(x)) throw new VariationRefused(`${key}: the ${w} "${x}" is not a number`);
    const L = lo || str(row.lo), H = hi || str(row.hi), V = value || str(row.value);
    if (isNum(L) && isNum(H) && Number(L) > Number(H)) throw new VariationRefused(`${key}: the low end ${L} is above the high end ${H}`);
    if (isNum(V) && ((isNum(L) && Number(V) < Number(L)) || (isNum(H) && Number(V) > Number(H)))) {
      throw new VariationRefused(`${key} = ${V} is outside its range [${L || "no low end"}, ${H || "no high end"}]`);
    }
    return { key, value, lo, hi, kind: "case", section: row.section || "", label: row.label || "", unit: row.unit || "", node: row.node || "",
      was: { value: str(row.value), lo: str(row.lo), hi: str(row.hi) }, acts: ACTS.case, line: text(value, lo || (hi ? L : ""), hi || (lo ? H : "")) };
  }
  const declared = rows.find((r) => r.node === key);
  if (declared) throw new VariationRefused(`${key} is stated by the case's row ${declared.key}: change ${declared.key} instead`);
  const hd = hdOf(m);
  const n = hd.nodes.get(key);
  if (n) {
    if (n.behaviour !== "stated" || !("value.number" in n.content)) {
      throw new VariationRefused(`${key} is a node of the design but not a stated number (${"value.list" in n.content ? "a stated list" : `its behaviour is ${n.behaviour || "none"}`}): a variation changes a stated value or a case row`);
    }
    if (lo || hi) throw new VariationRefused(`${key} is a stated node of the design: a variation changes its value only (its range is its engineer's, in its node file)`);
    if (!isNum(value)) throw new VariationRefused(`${key} = "${value}": not a number (the design states ${n.content["value.number"]}${n.content["output.unit"] ? ` ${n.content["output.unit"]}` : ""})`);
    return { key, value, lo: "", hi: "", kind: "node", section: "node", label: n.label || "", unit: n.content["output.unit"] || "", node: key,
      was: { value: str(n.content["value.number"]), lo: "", hi: "" }, acts: ACTS.node, line: text(value, "", "") };
  }
  const parts = key.split(".");
  if (parts.length >= 2 && SETTING_SECTIONS.includes(parts[0])) {
    if (!parts.every((p) => /^[A-Za-z0-9_]+$/.test(p))) throw new VariationRefused(`${key}: a run setting is dotted names (letters, digits, _), such as fsw.bdot_gain_scale`);
    if (lo || hi) throw new VariationRefused(`${key} is a run setting: it has a value, not a range (sweep it in Run to try a range)`);
    return { key, value, lo: "", hi: "", kind: "setting", section: parts[0], label: "", unit: "", node: "", was: null, acts: ACTS.setting, line: text(value, "", "") };
  }
  throw new VariationRefused(`${key} is not a row of the case ${base}, a stated node of the design, nor a run setting (${SETTINGS_WORDS})`);
}

/** A variation checked against the open design: { lines (normalised), problems (by name) }. */
export function checkVariation(m, v) {
  const problems = [];
  const id = str(v.id), base = str(v.base), scenario = str(v.scenario);
  if (!ID.test(id) || id.startsWith(".")) problems.push(`${JSON.stringify(id)} is not an id: use letters, digits, _ - and . only (it names the file, <id>.tncase)`);
  else if (m.cases.has(id)) problems.push(`${id} is a case of the design: a variation is named apart from its base`);
  if (base === "case_template") problems.push("case_template is the case template, not a case to vary");
  else if (!m.cases.has(base)) problems.push(`no case ${base || "(none named)"} in the design`);
  if (problems.length) return { lines: [], problems };
  const hdRows = m.cases.get(base);
  if (scenario) {
    const known = scenariosOf(m, base);
    if (m.scenarioList.length && !known.some((s) => s.id === scenario)) {
      const other = m.scenarioList.find((s) => s.id === scenario);
      problems.push(other ? (fitsWhy(other, base, caseClass(hdRows)) || `the scenario ${scenario} does not fly the case ${base}`) : `no scenario ${scenario} in the design`);
    }
  }
  const lines = [], seen = new Set();
  if (!(v.lines || []).length) problems.push("the variation changes nothing: give at least one line");
  for (const ln of v.lines || []) {
    const key = str(ln.key);
    if (seen.has(key)) { problems.push(`${key} is given twice`); continue; }
    seen.add(key);
    try { lines.push(checkLine(m, base, hdRows, ln)); } catch (e) { if (e instanceof VariationRefused) problems.push(e.message); else throw e; }
  }
  return { lines, problems };
}

const nowUtc = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

/** The .tncase of a variation: its meta (with the design it was made on), its case_info, one case_line per change, its --set lines kept whole. */
export function variationBytes(SQL, m, v, { by = "", at = null } = {}) {
  const { lines, problems } = checkVariation(m, v);
  if (problems.length) throw new VariationRefused(problems.join("; "));
  const id = str(v.id), fp = (m.meta && m.meta.inputs_fingerprint) || "";
  return newFileBytes(SQL, "case", id, (db) => {
    db.run("INSERT INTO meta VALUES (?, ?)", ["made_on_design", fp]);
    db.run("INSERT INTO case_info VALUES (?, ?, ?, ?, ?, ?)", [id, str(v.base), str(v.label), str(v.scenario), "", str(v.note)]);
    lines.forEach((l, i) => db.run("INSERT INTO case_line VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [i + 1, l.section, l.key, l.label, l.unit, l.value, l.lo, l.hi, "", KIND_WORDS[l.kind], l.node, l.line]));
    db.run("INSERT INTO case_source VALUES (?, ?, ?)", [`${id}.set`, "set", lines.map((l) => l.line).join("\n") + "\n"]);
    db.run("INSERT INTO revision VALUES (?, ?, ?, ?)", [1, at || nowUtc(), by, `made from ${str(v.base)} on design ${fp || "(no fingerprint)"}`]);
  });
}

/** A variation's file, read: refused by name when it is not a case file or is a base case. */
export function readVariation(SQL, bytes, name = "the file") {
  const r = checkBytes(SQL, bytes, { name, expectKind: "case" });
  try {
    if (r.problems.length) throw new VariationRefused(r.problems.join("; "));
    const info = rowsOf(r.db, 'SELECT "id", "base", "label", "scenario", "note" FROM case_info');
    if (info.length !== 1) throw new VariationRefused(`${name}: ${info.length} cases in it, not one`);
    const [id, base, label, scenario, note] = info[0].map(str);
    if (!base) throw new VariationRefused(`${name} is a base case (it names no case it varies), not a variation`);
    const lines = rowsOf(r.db, 'SELECT "key", "value", "lo", "hi", "note" FROM case_line ORDER BY "ord"')
      .map(([key, value, lo, hi, kind]) => ({ key: str(key), value: str(value), lo: str(lo), hi: str(hi), kind: KIND_OF_WORD[str(kind)] || "" }));
    const rev = rowsOf(r.db, 'SELECT "at", "by" FROM revision ORDER BY "n" DESC LIMIT 1')[0] || ["", ""];
    return { id, base, label, scenario, note, design: str(r.meta.made_on_design), at: str(rev[0]), by: str(rev[1]), lines };
  } finally { if (r.db) r.db.close(); }
}

/** The model of health.js with the variation's case rows and stated nodes in it (the design itself is not touched). */
function applied(hd, base, lines) {
  const cases = new Map(hd.cases), nodes = new Map(hd.nodes);
  const byKey = new Map(lines.filter((l) => l.kind === "case" && l.value).map((l) => [l.key, l.value]));
  cases.set(base, hd.cases.get(base).map((r) => (byKey.has(r.key) ? { ...r, value: byKey.get(r.key) } : r)));
  for (const l of lines.filter((x) => x.kind === "node")) { const n = nodes.get(l.key); nodes.set(l.key, { ...n, content: { ...n.content, "value.number": l.value } }); }
  return { ...hd, cases, nodes };
}

/** The see.js model with the variation's case rows (values and ranges) in it, for the budget view. */
function appliedModel(m, base, lines) {
  const cases = new Map(m.cases);
  const by = new Map(lines.filter((l) => l.kind === "case").map((l) => [l.key, l]));
  cases.set(base, m.cases.get(base).map((r) => {
    const l = by.get(r.key);
    return l ? { ...r, value: l.value || r.value, lo: l.lo || r.lo, hi: l.hi || r.hi } : r;
  }));
  return { ...m, cases };
}

/** The evidence with a flown soft-OILS run in the place of the case's own (the budget's flown lines then read that run). */
function withRun(bundle, base, run) {
  if (!run || !run.manifest || !run.manifest.oils) return bundle;
  const files = { ...((bundle && bundle.files) || {}) };
  files[OILS(base)] = { oils: { metrics: run.manifest.metrics || [], oils: run.manifest.oils } };
  return { ...(bundle || {}), files };
}

/** The fields of one CSV line, quotes taken off ("" is one quote): trinetra-app's variation::csv_split. */
export function csvSplit(line) {
  const out = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q && c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
    else if (c === '"') q = !q;
    else if (!q && c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}
/** One CSV line, a field quoted only when it must be: variation::csv_join. */
export const csvJoin = (f) => f.map((x) => (/[,"\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(",");

/** What a run takes of a variation, as the installed application's POST /v1/variation/run takes it (trinetra-app variation::derive):
 *  `caseLines`, the base case's lines (design_case.line, in order) with the variation's rows in them (null when no row changes), the
 *  run settings (`set`, as `adcs run --set`), and what the run does not take (a stated node: the engine flies the design's stated
 *  value), each by name. Refused by name when the variation is not one the open design can take. */
export function flownOf(m, v) {
  const { lines, problems } = checkVariation(m, v);
  if (problems.length) throw new VariationRefused(problems.join("; "));
  const base = str(v.base);
  const rows = rowsOf(m.db, 'SELECT "key", "line" FROM design_case WHERE "case_id" = ? ORDER BY "ord"', [base]);
  const by = new Map(lines.filter((l) => l.kind === "case").map((l) => [l.key, l]));
  const changes = [];
  const caseLines = rows.map(([key, line]) => {
    const l = by.get(str(key));
    if (!l) return line;
    const f = csvSplit(line);
    while (f.length < 9) f.push("");
    const was = { value: f[4], lo: f[5], hi: f[6] };
    [f[4], f[5], f[6]] = [l.value || f[4], l.lo || f[5], l.hi || f[6]];
    changes.push({ key: l.key, value: f[4], lo: f[5], hi: f[6], was });
    return csvJoin(f);
  });
  const set = Object.fromEntries(lines.filter((l) => l.kind === "setting").map((l) => [l.key, l.value]));
  const notFlown = lines.filter((l) => l.kind === "node").map((l) => ({ key: l.key,
    why: `${l.key} is neither a row of the case ${base} nor a run setting, so it acts on the closures, not the run: the engine flies the design's stated values` }));
  return { caseLines: changes.length ? caseLines : null, set, changes, notFlown };
}

const sameNum = (a, b) => (a === null || a === undefined ? b === null || b === undefined : a === b);
const pick = (L) => (L ? { value: L.value, valueText: L.valueText, limit: L.limit, limitText: L.limitText, margin: L.margin, marginText: L.marginText,
  verdict: VERDICTS[L.verdict] ? VERDICTS[L.verdict][0] : L.verdict, source: L.source, why: L.why } : null);

/** The KPIs of the base run and the variation's run, side by side. */
function kpis(runs) {
  if (!runs || !runs.base || !runs.variation) return [];
  const mb = runs.base.manifest.metrics || [], mv = runs.variation.manifest.metrics || [];
  const ids = [...new Set([...mb.map((x) => x.id), ...mv.map((x) => x.id)])];
  const num = (x) => typeof x === "number" && Number.isFinite(x);
  return ids.map((id) => {
    const b = mb.find((x) => x.id === id) || {}, v = mv.find((x) => x.id === id) || {};
    const bv = num(b.value) ? b.value : null, vv = num(v.value) ? v.value : null;
    const bp = b.pass === undefined ? null : b.pass, vp = v.pass === undefined ? null : v.pass;
    return { id, unit: v.unit || b.unit || "", req: num(v.req) ? v.req : num(b.req) ? b.req : null, reqBefore: num(b.req) ? b.req : null,
      before: { value: bv, pass: bp }, after: { value: vv, pass: vp }, change: bv !== null && vv !== null ? vv - bv : null,
      moved: !sameNum(bv, vv) || bp !== vp };
  });
}

/** The impact of a variation against the design as it is. Refused by name when the variation is not one this design can take. */
export function impact(m, v, { bundle = null, scenario = "", runs = null } = {}) {
  const { lines, problems } = checkVariation(m, v);
  if (problems.length) throw new VariationRefused(problems.join("; "));
  const base = str(v.base);
  const hd = hdOf(m);
  const hb = health(hd, base, bundle), ha = health(applied(hd, base, lines), base, bundle);
  const cb = new Map(hb.closures.map((c) => [c.id, c]));
  const side = (c) => (c ? { answer: c.answer, verdict: c.verdict, why: c.why, range: c.range } : null);
  const closures = ha.closures.map((c) => {
    const b = cb.get(c.id);
    return { id: c.id, kpi: c.kpi, before: side(b), after: side(c), moved: !b || b.answer !== c.answer || b.verdict !== c.verdict || b.why !== c.why };
  });
  const nb = new Map(hb.nodes.map((n) => [n.id, n]));
  const nodes = ha.nodes.filter((n) => { const b = nb.get(n.id); return !b || b.health !== n.health || b.value !== n.value; })
    .map((n) => { const b = nb.get(n.id) || {}; return { id: n.id, label: n.label, group: n.group, before: { value: b.value, health: b.health }, after: { value: n.value, health: n.health } }; });
  // the budgets: the case's limits as the variation states them; the flown lines from the two runs when both flew in soft OILS
  const both = runs && runs.base && runs.variation && runs.base.manifest.oils && runs.variation.manifest.oils;
  const scen = str(scenario) || str(v.scenario);
  const lb = budgetLines(m, base, both ? withRun(bundle, base, runs.base) : bundle, scen);
  const la = budgetLines(appliedModel(m, base, lines), base, both ? withRun(bundle, base, runs.variation) : bundle, lb.scenario);
  const bb = new Map(lb.lines.map((L) => [L.id, L]));
  const named = (p, run, who) => { if (p && both && String(p.source).startsWith(OILS(base))) p.source = `the run ${run.run} (soft OILS, ${who})`; return p; };
  const budgets = la.lines.map((L) => {
    const B = bb.get(L.id);
    const before = named(pick(B), runs && runs.base, "the base"), after = named(pick(L), runs && runs.variation, "this variation");
    return { id: L.id, group: L.group, label: L.label, unit: L.unit, node: L.node, before, after,
      moved: !B || !sameNum(B.value, L.value) || !sameNum(B.limit, L.limit) || !sameNum(B.margin, L.margin) || B.verdict !== L.verdict };
  });
  const open = (m.meta && m.meta.inputs_fingerprint) || "";
  return { lines, closures, nodes, adcs: { before: hb.adcs, after: ha.adcs }, budgets, scenario: lb.scenario, kpis: kpis(runs),
    flownInOils: !!both, design: { madeOn: str(v.design), open, same: !str(v.design) || str(v.design) === open } };
}
