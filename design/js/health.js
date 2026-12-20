// health.js -- every row of the open design evaluated for a case, every KPI closure answered, and the health map
// with each closure's range verdict, tornado and trace to cause, in the page (docs/S8_INVENTORY.md S8.4; decision
// DR-app-001: closures, health and trace run in JavaScript with the pseudocode interpreter, pcode.js).
//
// This is tools/evaluate.py and tools/health.py ported line for line, and held equal to them by test
// (tests/test_health_js.py): same classes, same values, same words. Nothing here changes the design.
//
//   readDesign(db)                      what the two need, read once from the open database (sql.js)
//   evaluate(design, caseId, evidence)  {case, source, rows[], closures[]}      (tools/evaluate.py)
//   health(design, caseId, evidence)    {case, adcs, groups[], closures[], nodes[]}   (tools/health.py)
//   evidenceNames(design, caseId)       the rows only a run can give, by name, for the screen that says it has none
//   parseToml(text)                     the part of TOML the design's plan files use; anything else is refused
//
// Evidence is what the runs of a case gave (a Monte Carlo, edge campaigns, a sensitivity study): the files the tools
// read, as one object {files: {path: parsed JSON}} (tools/evidence_files.py writes it; the installed app serves it at
// /v1/evidence). The database does not hold it. With none, a row that needs it is shown as "evidence not in the opened
// design", by name: it is never invented.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { compile, makeInterpreter } from "./pcode.js";
import { TOOLBOX } from "./toolbox.js";

/** Something the design or the evidence does not hold, said by name (the tools' SystemExit). */
export class Refused extends Error {}

const DEG = Math.PI / 180;
export const ORDER = ["fails", "refused", "blocked", "open", "unproven", "tight", "closes"];
const UNITS = {
  "": 1, One: 1, Count: 1, unit: 1, Percent: 0.01, "%": 0.01, Degree: DEG, deg: DEG, DegreePerSecond: DEG, "deg/s": DEG,
  Radian: 1, RadianPerSecond: 1, Kilogram: 1, Gram: 1e-3, Litre: 1e-3, CubicMetre: 1, SquareMetre: 1, Metre: 1, Kilometre: 1e3,
  Millimetre: 1e-3, Second: 1, s: 1, Minute: 60, min: 60, Hour: 3600, Day: 86400, Year: 365.25 * 86400, Watt: 1, W: 1,
  WattHour: 3600, Volt: 1, Ampere: 1, AmpereSquareMetre: 1, KilogramSquareMetre: 1, NewtonMetre: 1, "N m": 1,
  MillinewtonMetre: 1e-3, MicronewtonMetre: 1e-6, NewtonMetreSecond: 1, "N m s": 1, MillinewtonMetreSecond: 1e-3, Newton: 1,
  Tesla: 1, Nanotesla: 1e-9, Hertz: 1, KilogramPerCubicMetre: 1,
  KgPerCubicMetre: 1, MetrePerSecond: 1, KmPerSecond: 1e3, Pascal: 1, Kilopascal: 1e3, PascalSecond: 1,
  Microtesla: 1e-6, Milliwatt: 1e-3, RiskLevel: 1, UsDollar: 1,
  rad: 1, "rad/s": 1, arcsec: DEG / 3600, ArcSecond: DEG / 3600, arcmin: DEG / 60, ArcMinute: DEG / 60,
};
const RANGE_UNITS = { Microtesla: 1e-6, KmPerSecond: 1e3, Millitesla: 1e-3, Milliwatt: 1e-3, Kilowatt: 1e3, Milligram: 1e-6,
  Microradian: 1e-6, Milliradian: 1e-3, Arcsecond: DEG / 3600, Arcminute: DEG / 60 };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const unitFactor = (u) => (own(UNITS, u || "") ? UNITS[u || ""] : null);
const toSi = (unit) => { const f = unitFactor(unit); return f !== null ? f : own(RANGE_UNITS, unit || "") ? RANGE_UNITS[unit || ""] : null; };
const TOOLBOX_PREFIX = "fsw/pseudocode/01";
const PLAN = "spec/plan";
const MAX = 0, P95 = 3, P9973 = 4;                  // kpistats' MetricStat, in its order
const INTERPRETATIONS = ["each_run", "temporal", "ensemble", "mixed"];

// ------------------------------------------------------------------ numbers as Python writes them
/** Python's format(x, ".<p>g"): p significant digits, trailing zeros and a bare point dropped. */
export function fmtG(x, p = 6) {
  if (typeof x === "boolean") x = x ? 1 : 0;
  if (x === null || x === undefined) return "None";
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "inf";
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  p = p || 1;
  const e = x.toExponential(p - 1);
  const exp = Number(e.split("e")[1]);
  if (exp < -4 || exp >= p) {
    let [m, ex] = e.split("e");
    if (m.includes(".")) m = m.replace(/0+$/, "").replace(/\.$/, "");
    const n = Number(ex);
    return `${m}e${n < 0 ? "-" : "+"}${String(Math.abs(n)).padStart(2, "0")}`;
  }
  let f = x.toFixed(Math.max(0, p - 1 - exp));
  if (f.includes(".")) f = f.replace(/0+$/, "").replace(/\.$/, "");
  return f;
}
/** Python's format(x, ".<d>f"). */
const fmtF = (x, d) => x.toFixed(d);
/** Python's float(text): a number as Python reads it, or NaN (Python's ValueError). */
function pyFloat(s) {
  const t = String(s).trim();
  if (/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(t)) return Number(t);
  const w = t.toLowerCase().replace(/^[+-]/, "");
  if (w === "inf" || w === "infinity") return t.startsWith("-") ? -Infinity : Infinity;
  return NaN;
}
const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const str = (v) => (v === null || v === undefined ? "None" : String(v));
const sortStr = (a) => [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));

// ------------------------------------------------------------------ the part of TOML the plan files use
/** {key: value, table: [{...}]} of a TOML text: [[table]] arrays, key = "string" | number | true | false | [array of
 *  those, on one line or several]. A line it cannot read is refused by its number. */
export function parseToml(text) {
  const root = {};
  let cur = root;
  const lines = text.split("\n");
  const value = (s, n) => {
    s = s.trim();
    if (s.startsWith('"') || s.startsWith("'")) {
      const q = s[0];
      let i = 1, out = "";
      for (; i < s.length; i++) {
        const c = s[i];
        if (q === '"' && c === "\\") {
          const nx = s[++i];
          const m = { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", b: "\b", f: "\f" };
          if (nx === "u") { out += String.fromCodePoint(parseInt(s.slice(i + 1, i + 5), 16)); i += 4; } else if (own(m, nx)) out += m[nx];
          else throw new Refused(`the plan file, line ${n}: an escape it does not read`);
        } else if (c === q) break;
        else out += c;
      }
      if (i >= s.length) throw new Refused(`the plan file, line ${n}: a string that does not end`);
      const rest = s.slice(i + 1).trim();
      if (rest && !rest.startsWith("#")) throw new Refused(`the plan file, line ${n}: text after a string`);
      return [out, ""];
    }
    if (s.startsWith("[")) throw new Refused(`the plan file, line ${n}: an array in a place it does not read`);
    const m = /^([^#,\]]*)/.exec(s);
    const w = m[1].trim();
    if (w === "true") return [true, ""];
    if (w === "false") return [false, ""];
    if (/^[+-]?\d+$/.test(w.replace(/_/g, ""))) return [Number(w.replace(/_/g, "")), ""];
    if (/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(w)) return [Number(w), ""];
    throw new Refused(`the plan file, line ${n}: a value it does not read (${w})`);
  };
  const array = (s, n) => {
    // s starts with "["; items to the closing "]", strings may hold commas
    const items = [];
    let i = 1;
    while (i < s.length) {
      while (i < s.length && /[\s,]/.test(s[i])) i++;
      if (s[i] === "]") return items;
      if (s[i] === '"' || s[i] === "'") {
        const q = s[i];
        let j = i + 1;
        while (j < s.length && s[j] !== q) j += q === '"' && s[j] === "\\" ? 2 : 1;
        items.push(value(s.slice(i, j + 1), n)[0]);
        i = j + 1;
      } else if (s[i] === "[") {
        let d = 0, j = i;
        for (; j < s.length; j++) { if (s[j] === "[") d++; else if (s[j] === "]" && --d === 0) break; }
        items.push(array(s.slice(i, j + 1), n));
        i = j + 1;
      } else {
        let j = i;
        while (j < s.length && s[j] !== "," && s[j] !== "]") j++;
        items.push(value(s.slice(i, j), n)[0]);
        i = j;
      }
    }
    throw new Refused(`the plan file, line ${n}: an array that does not end`);
  };
  for (let n = 1; n <= lines.length; n++) {
    let line = lines[n - 1].trim();
    if (!line || line.startsWith("#")) continue;
    let m = /^\[\[([A-Za-z0-9_.-]+)\]\]\s*(#.*)?$/.exec(line);
    if (m) { if (!Array.isArray(root[m[1]])) root[m[1]] = []; cur = {}; root[m[1]].push(cur); continue; }
    if (/^\[/.test(line)) throw new Refused(`the plan file, line ${n}: a table header it does not read (${line})`);
    m = /^([A-Za-z0-9_-]+)\s*=\s*(.*)$/.exec(line);
    if (!m) throw new Refused(`the plan file, line ${n}: a line it does not read (${line.slice(0, 40)})`);
    let rest = m[2];
    if (rest.trim().startsWith("[")) {
      let depth = 0, buf = rest, k = n;
      const closed = (t) => { let d = 0, q = null; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === "\\" && q === '"') i++; else if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === "#") break; else if (c === "[") d++; else if (c === "]") d--; } return d; };
      depth = closed(buf);
      while (depth > 0 && k < lines.length) { buf += " " + lines[k].replace(/^\s*#.*$/, ""); k++; depth = closed(buf); }
      cur[m[1]] = array(buf.trim(), n);
      n = k;
      continue;
    }
    cur[m[1]] = value(rest, n)[0];
  }
  return root;
}

// ------------------------------------------------------------------ the design, read from the open database
function rowsOf(db, sql) {
  const st = db.prepare(sql);
  try { const out = []; while (st.step()) out.push(st.get()); return out; } finally { st.free(); }
}
const NAMES = ["key", "label", "unit", "value", "node", "level"];

/** What evaluating and the health map need, read once: nodes (content, wires, outputs, closures, seal), the case rows,
 *  and the texts the design holds whole by their 1.0.0 path (pseudocode and the plan files). */
export function readDesign(db) {
  const nodes = new Map();
  const facts = new Map();
  for (const [id, group, kind, label, content, release] of rowsOf(db, 'SELECT "id", "group_id", "kind", "label", "content", "release" FROM design_node')) {
    let x;
    try { x = JSON.parse(content); } catch (e) { continue; }
    if (!x || typeof x !== "object" || Array.isArray(x) || !("body" in x)) continue;
    const b = x.body;
    const blk = (b.block && b.block[0]) || [null, null, null, null, null, null];
    const cont = {}, origin = {};
    for (const [s, f, v, o] of b.content || []) { const k = f ? `${s}.${f}` : s; cont[k] = v; origin[k] = o; }
    nodes.set(id, { id, group, kind, label, release, behaviour: blk[3], content: cont, origin, rows: b.content || [],
      inputs: (b.input || []).map((i) => [...i, null, null].slice(0, 4)) });
    facts.set(id, { group, label, behaviour: blk[3], sealed_as: x.sealed_as === undefined ? null : x.sealed_as, why_sealed: x.why || [],
      outputs: Object.fromEntries((b.output || []).map((o) => [o[0], [o[1], o[2], o[3]]])),
      closure: (b.closure && b.closure[0]) || null });
  }
  const cases = new Map();
  for (const r of rowsOf(db, 'SELECT "case_id", "key", "label", "unit", "value", "node", "level" FROM design_case ORDER BY "case_id", "ord"')) {
    if (!cases.has(r[0])) cases.set(r[0], []);
    cases.get(r[0]).push(Object.fromEntries(NAMES.map((k, i) => [k, r[i + 1]])));
  }
  // the texts the design keeps whole, by the path their origin names (tools/from_design.py _held)
  const held = new Map();
  const PREFIX = ["spec/", "catalogue/", "fsw/", "matlab_sils/", "env/", "dyn/", "act/", "sens/", "oils/", "pnt/", "design/", "kpi/", "ctl/", "vv/"];
  for (const n of nodes.values()) {
    const sorted = [...n.rows].sort((a, b) => Number(a[0] !== "table") - Number(b[0] !== "table"));
    for (const [sec, field, value, origin] of sorted) {
      if (!origin) continue;
      const src = origin.split(" ")[0];
      if (((sec === "table" && src.includes("/")) || sec === "data" || (sec === "code" && field === "pseudocode") || (sec === "explain" && field === "theory"))
        && PREFIX.some((p) => src.startsWith(p)) && value) held.set(src, value);
    }
  }
  return { nodes, facts, cases, held };
}

/** The ids of the cases a design holds (not the template). */
export function caseIds(design) { return [...design.cases.keys()].filter((c) => c !== "case_template"); }

// ------------------------------------------------------------------ the pseudocode modules, as the tool reads them
const DECL = /^(fn|record|table|const|data)\s+([A-Za-z_][A-Za-z0-9_]*)/;
/** {name: [params [[name, type]], outputs [[name, type]]]} of the functions a pseudocode text declares. */
function moduleFns(text) {
  const lines = text.split("\n");
  const blocks = new Map();
  let notes = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const m = DECL.exec(ln);
    if (ln.startsWith("##")) notes.push(ln);
    else if (m) {
      const [, kind, name] = m;
      const body = [ln];
      if (kind !== "const") {
        i++;
        while (i < lines.length && lines[i] !== "end") { body.push(lines[i]); i++; }
        body.push("end");
      } else {
        while (body[body.length - 1].trimEnd().endsWith("\\") && i + 1 < lines.length) { i++; body.push(lines[i]); }
      }
      if (!blocks.has(name)) blocks.set(name, [kind, body.join("\n")]);
      notes = [];
    } else if (!ln.trim() || ln.startsWith("module")) { if (!ln.trim()) notes = []; }
  }
  const fns = new Map();
  for (const [name, [kind, text2]] of blocks) {
    if (kind !== "fn") continue;
    const flat = text2.replace(/\\\n\s*/g, " ");
    const m = new RegExp(`^fn\\s+${name}\\((.*?)\\)\\s*->\\s*(.+)$`, "m").exec(flat);
    if (!m) { fns.set(name, [[], []]); continue; }
    const split = (s) => s.split(/,(?![^[]*\])/).map((x) => x.trim()).filter((x) => x);
    const pair = (p) => [p.split(":")[0].trim(), p.includes(":") ? p.slice(p.indexOf(":") + 1).trim() : ""];
    let outs = m[2].trim();
    if (outs.startsWith("(")) outs = outs.slice(1, -1);
    fns.set(name, [split(m[1]).map(pair), split(outs).map(pair)]);
  }
  return fns;
}

const SELECT = /^(?:([A-Za-z_]\w*)\.)?([A-Za-z_]\w*)?((?:\[\d+\])*)$/;
const ELEMENT = /^([A-Za-z_]\w*)((?:\[\d+\])+)$/;
function pick(v, idx) {
  for (const m of (idx || "").matchAll(/\[(\d+)\]/g)) {
    const i = Number(m[1]);
    if (!Array.isArray(v) || !(i >= 1 && i <= v.length)) return null;
    v = v[i - 1];
  }
  return v;
}
const scale = (v, k) => (Array.isArray(v) ? v.map((x) => scale(x, k)) : v / k);
const times = (v, k) => (Array.isArray(v) ? v.map((x) => times(x, k)) : v * k);
const textOf = (v) => (Array.isArray(v) ? `[${v.map(textOf).join(", ")}]` : fmtG(v, 6));
const where = (gen) => (gen ? `generated into ${gen}` : "by the flight software or the engine, at each step");

// ------------------------------------------------------------------ the evidence the runs gave
/** The evidence as the tools read it: files by path. null when there is none. */
class Evidence {
  constructor(bundle) { this.files = (bundle && bundle.files) || null; }
  get present() { return this.files !== null; }
  has(p) { return this.files !== null && own(this.files, p); }
  json(p) {
    if (!this.has(p)) throw new Refused(`the evidence holds no ${p}`);
    return this.files[p];
  }
  /** the campaigns' summaries, in the order the tools read them (by the campaign's folder name) */
  campaigns() {
    if (!this.files) return [];
    const pre = "matlab_sils/store/results_engine/campaigns/";
    return Object.keys(this.files).filter((p) => p.startsWith(pre) && p.endsWith("/summary.json") && p.slice(pre.length, -13).indexOf("/") < 0)
      .sort((a, b) => { const x = a.slice(pre.length, -13), y = b.slice(pre.length, -13); return x < y ? -1 : x > y ? 1 : 0; });
  }
}

function siFactor(unit, what) {
  const f = unitFactor(unit);
  if (f === null) throw new Refused(`${what}: the unit ${JSON.stringify(unit)} is not one this program converts to SI; the value is refused, not left out`);
  return f;
}

/** {path: node} of every node with a method, by the path its pseudocode's origin names. */
function methodsByPath(design) {
  const byPath = new Map();
  for (const n of design.nodes.values()) if (n.content["code.pseudocode"]) byPath.set((n.origin["code.pseudocode"] || "").split(" ")[0], n);
  return byPath;
}

/** {path: text} of a node's module and, in turn, the modules its code.uses names (tools/evaluate.py _files): the toolbox's
 *  from the page, the design's by their path. */
function methodFiles(design, byPath, n) {
  const path = (n.origin["code.pseudocode"] || "").split(" ")[0] || "n.pc";
  const got = new Map();
  const todo = [[path, n.content["code.pseudocode"], n.content["code.uses"]]];
  while (todo.length) {
    const [p, text, uses] = todo.shift();
    if (got.has(p)) continue;
    got.set(p, text);
    for (let q of uses ? JSON.parse(uses) : []) {
      if (!q.includes("/")) { const d = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ""; q = d ? `${d}/${q}` : q; }
      if (got.has(q)) continue;
      if (q.startsWith(TOOLBOX_PREFIX)) {
        if (!own(TOOLBOX, q)) throw new Refused(`the toolbox this page carries holds no ${q}`);
        todo.push([q, TOOLBOX[q], null]);
      } else if (byPath.has(q)) { const m = byPath.get(q); todo.push([q, m.content["code.pseudocode"], m.content["code.uses"]]); }
      else if (design.held.has(q)) todo.push([q, design.held.get(q), null]);
      else throw new Refused(`the opened design holds no ${q}, a module a method uses`);
    }
  }
  return got;
}

/** The design's own method, run in the interpreter: the design holds kpistats and kpimetrics whole. The module is compiled
 *  with the modules its node's code.uses names, in turn (kpimetrics calls kpistats): the checker refuses a call it cannot
 *  resolve, so a module alone would be refused. */
function designCall(design, cache, path, fn, args) {
  if (!cache.has(path)) {
    if (!design.held.has(path)) throw new Refused(`the opened design holds no ${path}, which judges a requirement's runs`);
    const byPath = methodsByPath(design);
    const fs = byPath.has(path) && byPath.get(path).content["code.pseudocode"] === design.held.get(path)
      ? methodFiles(design, byPath, byPath.get(path)) : new Map([[path, design.held.get(path)]]);
    const c = compile([...fs].map(([file, text]) => ({ file, text })));
    if (!c.program) throw new Refused(`${path}: ${c.errors.map((e) => `${e.where()}: ${e.message}`).join("; ")}`);
    cache.set(path, makeInterpreter(c.program));
  }
  return cache.get(path).call(fn, args);
}

// ------------------------------------------------------------------ evaluate
/** Every row of the design for a case, and every KPI closure answered or blocked by name (tools/evaluate.py). */
export function evaluate(design, caseId, evidence = null) {
  const ev0 = evidence instanceof Evidence ? evidence : new Evidence(evidence);
  const nodes = design.nodes;
  const caseRows = design.cases.get(caseId);
  if (!caseRows || !caseRows.length) throw new Refused(`no case ${caseId} in the design database`);
  const stated = new Map();            // node -> [si, text, key, unit]
  const rowsByKey = new Map();         // the case's rows by key, the last of a key standing (a dict of the tool's)
  for (const r of caseRows) rowsByKey.set(r.key, r);
  const rowList = [...rowsByKey.values()];
  for (const r of caseRows) {
    if (!r.node || !(r.value || "").trim()) continue;
    const x = pyFloat(r.value);
    if (Number.isNaN(x)) continue;
    const f = unitFactor(r.unit);
    stated.set(r.node, [f !== null ? x * f : null, `${r.value} ${r.unit || ""}`.trim(), r.key, r.unit]);
  }
  // a plan file as the opened design holds it; a design that holds none has none of what it says (no KPIs, no case inputs)
  const plan = (name) => (design.held.has(`${PLAN}/${name}`) ? parseToml(design.held.get(`${PLAN}/${name}`)) : {});
  const kpis = plan("kpis.toml").kpi || [];
  const ci = new Map();
  for (const x of plan("case_inputs.toml").input || []) if (x.tree_id) ci.set(x.tree_id, x);
  const ciKey = (id) => (ci.get(id) || {}).key;
  const interp = new Map();             // the design's own methods, compiled once
  const cacheCall = (path, fn, args) => designCall(design, interp, path, fn, args);

  // ---- the evidence rows: what the case's runs show for each requirement a metric is judged against
  const senses = new Map(kpis.map((k) => [ciKey(k.requirement), k.sense]));
  const metricKinds = () => {
    const schema = ev0.json("matlab_sils/data/scenario_schema.json");
    return schema.keys.find((v) => v.values && v.values.includes("ape_los") && v.values.includes("power_mean")).values.concat(["none"]);
  };
  const levelFor = (rows, metric) => {
    const req = metric.requirement;
    if (!req) return [null, "none"];
    const by = new Map(rows.map((r) => [(r.key || "").trim(), r]));
    const order = metricKinds();
    const [iv, lv] = cacheCall("kpi/kpimetrics.pc", "kpi_default_claim", [order.includes(metric.kind) ? order.indexOf(metric.kind) : order.length - 1]);
    let interpretation = INTERPRETATIONS[iv], p = lv;
    const st = ((by.get(req) || {}).level || "").trim();
    if (st) {
      if (!/^([0-9]+(\.[0-9]*)?|\.[0-9]+)$/.test(st) || !(Number(st) >= 0 && Number(st) <= 100)) {
        throw new Refused(`case row ${req} level: the level ${JSON.stringify(st)} is not a percentage: a plain number from 0 to 100 (for example 99.73), no comma, sign or percent sign`);
      }
      p = Number((Number(st) / 100).toFixed(12));
      interpretation = interpretation !== "each_run" ? interpretation : "temporal";
    }
    const word = (((by.get(`meta.interpretation.${req}`) || {}).value) || "").trim();
    if (word) {
      if (!INTERPRETATIONS.includes(word)) throw new Refused(`case row meta.interpretation.${req} = ${JSON.stringify(word)}: the interpretation is one of ${INTERPRETATIONS.join(", ")}`);
      interpretation = word;
    }
    if (interpretation === "each_run") p = 0.0;
    return [p, interpretation];
  };
  const confidenceFor = (rows, req) => {
    const w = ((rows.find((r) => (r.key || "").trim() === `meta.confidence.${req}`) || {}).value || "").trim();
    if (!w) return null;
    const g = pyFloat(w);
    if (!(g >= 0.5 && g <= 0.999)) throw new Refused(`case row meta.confidence.${req} = ${JSON.stringify(w)}: the confidence is a number from 0.5 to 0.999`);
    return g;
  };
  const designConfidence = () => {
    const n = nodes.get("kpi_verdict_confidence");
    const v = n && n.content["value.number"];
    if (v === undefined || !Number.isFinite(pyFloat(v))) throw new Refused("the opened design states no kpi_verdict_confidence, the confidence a verdict of runs is given at");
    return pyFloat(v);
  };
  const statistic = (values, st, sense) => {
    const n = values.length;
    return cacheCall("kpi/kpistats.pc", "kpi_statistic_sense", [[...values], n, st, sense === ">=", new Array(n).fill(0), new Array(n).fill(0)])[0];
  };
  const verdictOf = (n, k, p, g, feasible) => {
    g = g === null || g === undefined ? designConfidence() : g;
    const [v0, lower, upper] = cacheCall("kpi/kpistats.pc", "kpi_confidence_verdict", [n, k, p, g]);
    let v = Math.trunc(v0), text;
    if (v === 2) text = `not demonstrated (R >= ${fmtF(lower, 2)} at ${fmtG(100 * g)} %)`;
    else if (v === 0) text = p <= 0 ? "pass" : `pass (R >= ${fmtF(lower, 4)} at ${fmtG(100 * g)} %)`;
    else text = p <= 0 || n <= 0 ? "fail" : `fail (R <= ${fmtF(upper, 4)} at ${fmtG(100 * g)} %)`;
    if (!feasible && v === 0) { v = 1; text = "fail (the selected design is marked infeasible)"; }
    return { answer: ["pass", "fail", "not demonstrated"][v], text, lower, upper, n, k, level: p, confidence: g };
  };
  const judge = (runs, limit, sense, p, feasible, interpretation, value, g) => {
    if (interpretation === "ensemble" || interpretation === "mixed") {
      if (value === null || value === undefined || !Number.isFinite(value)) {
        return { answer: "blocked", text: `the ${interpretation} value is not computed for this campaign`, lower: null, upper: null, n: runs.length, k: null };
      }
      const ok = sense === "<=" ? value <= limit : value >= limit;
      if (!feasible && ok) return { answer: "fail", text: "fail (the selected design is marked infeasible)", lower: null, upper: null, n: runs.length, k: null };
      return { answer: ok ? "pass" : "fail", text: `${ok ? "pass" : "fail"} (${interpretation} ${fmtG(value, 4)} ${sense} ${fmtG(limit, 4)})`, lower: null, upper: null, n: runs.length, k: null };
    }
    const k = runs.filter((x) => x !== null && Number.isFinite(x) && (sense === "<=" ? x <= limit : x >= limit)).length;
    return verdictOf(runs.length, k, interpretation === "each_run" ? 0.0 : p, g, feasible);
  };
  const evidenceOf = () => {
    const best = new Map();
    if (!ev0.present) return best;
    const loopPath = `matlab_sils/store/pipeline/${caseId}/mc/summary.json`, selPath = `matlab_sils/store/pipeline/${caseId}/selection.json`;
    const sel = ev0.has(selPath) ? ev0.json(selPath) : null;
    const feasible = !sel || sel.status === "feasible";
    let srcs, label;
    if (ev0.has(loopPath)) {
      srcs = [loopPath];
      label = `the design loop's Monte Carlo of the selected family ${sel ? sel.selected : "?"}`;
    } else {
      srcs = ev0.campaigns();
      label = "a campaign of a reference product (the design loop has not run)";
    }
    for (const f of srcs) {
      const s = ev0.json(f);
      if (s.case !== caseId) continue;
      const keys = new Map(), kinds = new Map();
      for (const r of s.per_run || []) for (const m of r.metrics || []) {
        if (m.req_key) { if (!keys.has(m.id)) keys.set(m.id, m.req_key); if (!kinds.has(m.id)) kinds.set(m.id, m.kind === undefined ? "none" : m.kind); }
      }
      const interps = new Map((s.interpretations || []).map((i) => [i.id, i]));
      for (const st of s.stats) {
        const key = keys.get(st.id);
        const vals = (st.values || []).filter((v) => v !== null && v !== undefined && Number.isFinite(v));
        if (!key || !vals.length) continue;
        const fac = siFactor(st.unit, `${s.id}: the metric ${st.id}, judged against ${key}`);
        const runs = (st.values || []).map((x) => (x === null || x === undefined ? null : x * fac));
        const sense = senses.has(key) ? senses.get(key) : "<=";
        const [p, interpretation] = levelFor(rowList, { id: st.id, kind: kinds.get(st.id) || "none", requirement: key });
        let v, how;
        if (p) {
          v = statistic(vals, Math.abs(p - 0.9973) < 1e-9 ? P9973 : Math.abs(p - 0.95) < 1e-9 ? P95 : MAX, sense);
          how = `${fmtG(100 * p)} % of ${vals.length} runs`;
        } else {
          v = statistic(vals, MAX, sense);
          how = `the ${sense === "<=" ? "worst" : "lowest"} of ${vals.length} runs`;
        }
        const iv = (interps.get(st.id) || {})[interpretation];
        const cur = best.get(key);
        if (!cur || (sense === "<=" ? v * fac > cur[0] : v * fac < cur[0])) {
          best.set(key, [v * fac, `${fmtG(v, 4)} ${st.unit}`, `${label} (${s.id}): ${st.id}, ${how}`, runs, p, feasible, interpretation,
            iv === undefined || iv === null ? null : iv * fac]);
        }
      }
    }
    return best;
  };

  const ev = evidenceOf();
  const evidRuns = new Map();
  const out = new Map();
  const raw = new Map();
  const put = (nid, state, si = null, text = "", why = "") => {
    const n = nodes.get(nid);
    out.set(nid, { id: nid, group: n ? n.group : null, label: n ? n.label : null, state, si, value: text, why });
  };
  for (const [nid, [si, text, key, unit]] of stated) {
    if (nodes.has(nid)) {
      if (si === null) put(nid, "not computed", null, "", `the case states ${text} (${key}), in a unit this tool has no SI factor for`);
      else { put(nid, "stated", si, text, `the case, ${key}`); raw.set(nid, [pyFloat(text.split(/\s+/)[0]), UNITS[unit || ""]]); }
    }
  }
  const evid = new Map(kpis.map((k) => [k.evidence, k]));
  for (const [nid, k] of evid) {
    const key = ciKey(k.requirement);
    if (nodes.has(nid) && !out.has(nid) && key) {
      const e = ev.get(key);
      if (e) { put(nid, "evidence", e[0], e[1], e[2]); evidRuns.set(nid, e.slice(3)); }
    }
  }
  for (const [nid, n] of nodes) {
    const c = n.content;
    if (out.has(nid) || n.behaviour !== "stated" || (!("value.number" in c) && !("value.list" in c))) continue;
    const src = c["value.source"] || c["spec.source"] || "no source given";
    if ("value.list" in c) {
      let v;
      try { v = JSON.parse(c["value.list"]); } catch (e) { put(nid, "not computed", null, "", `the design states ${JSON.stringify(c["value.list"])}, not a list of numbers`); continue; }
      put(nid, "stated", v, textOf(v), `the design, ${src}`);
      continue;
    }
    const unit = c["output.unit"] || "";
    const f = unitFactor(unit);
    const x = pyFloat(c["value.number"]);
    if (Number.isNaN(x)) { put(nid, "not computed", null, "", `the design states ${JSON.stringify(c["value.number"])}, not a number`); continue; }
    if (f === null) { put(nid, "not computed", null, "", `the design states ${c["value.number"]} ${unit}, in a unit this tool has no SI factor for`); continue; }
    put(nid, "stated", x * f, `${c["value.number"]} ${unit}`.trim(), `the design, ${src}`);
    raw.set(nid, [x, f]);
  }

  // ---- a method: its pseudocode run in the interpreter
  const code = new Map();
  for (const [nid, n] of nodes) if (n.content["code.pseudocode"] && !out.has(nid) && (n.behaviour === null || n.behaviour === undefined || n.behaviour === "method")) code.set(nid, n);
  const byPath = methodsByPath(design);
  const mods = new Map(), files = new Map(), memo = new Map(), compiled = new Map();
  const module = (nid) => { if (!mods.has(nid)) mods.set(nid, moduleFns(nodes.get(nid).content["code.pseudocode"])); return mods.get(nid); };
  const runInputs = (nid) => { const r = nodes.get(nid).content["code.run_inputs"]; return r ? new Set(JSON.parse(r)) : new Set(); };
  const fnOf = (nid, content, fns) => {
    if (content["code.function"]) return fns.has(content["code.function"]) ? content["code.function"] : null;
    if (fns.has(nid)) return nid;
    const symbol = content["output.symbol"];
    let fn = null;
    if (symbol) for (const [k, [, o]] of fns) if (o.length && o[0][0] === symbol) { fn = k; break; }
    return fn || (fns.size === 1 ? fns.keys().next().value : null);
  };
  const filesOf = (n) => methodFiles(design, byPath, n);
  /** the function's outputs run in the interpreter, as [outputs, null] or [null, why] */
  const run = (nid, fn, args) => {
    if (!compiled.has(nid)) {
      const fs = files.get(nid);
      const c = compile([...fs].map(([file, text]) => ({ file, text })));
      compiled.set(nid, c.program ? { I: makeInterpreter(c.program) } : { error: c.errors.length ? `${c.errors[c.errors.length - 1].where()}: ${c.errors[c.errors.length - 1].message}`.slice(0, 200) : "the interpreter stopped" });
    }
    const c = compiled.get(nid);
    if (c.error) return [null, c.error];
    try {
      const v = JSON.parse(JSON.stringify(c.I.call(fn, args)));       // a number that is not finite is none, as the tool read it
      return [Array.isArray(v) ? v : [v], null];
    } catch (e) {
      if (e instanceof Error && e.constructor.name !== "TypeError" && e.constructor.name !== "ReferenceError") return [null, String(e.message).slice(0, 200)];
      throw e;
    }
  };
  const outOf = (nid, fn) => {
    const outs = module(nid).get(fn)[1].map((o) => o[0]);
    const want = nodes.get(nid).content["code.output"] || nodes.get(nid).content["output.symbol"];
    return outs.includes(want) ? want : outs[0];
  };
  const si = (nid, v) => { const u = nodes.get(nid).content["code.output_unit"]; return !u || v === null || v === undefined ? v : times(v, UNITS[u]); };
  const valueOf = (src, sel, unit, stack) => {
    const m = SELECT.exec(sel || "");
    let v;
    if (!code.has(src) && out.has(src) && out.get(src).state !== "not computed") {
      v = out.get(src).si;
      if (m && m[3]) v = pick(v, m[3]);
    } else if (code.has(src)) {
      const fns = module(src);
      const fn = m && m[1] && fns.has(m[1]) ? m[1] : fnOf(src, nodes.get(src).content, fns);
      if (fn === null) return [null, "not computed"];
      const [got, why] = call(src, fn, stack);
      if (got === null) return [null, why === "a loop" ? "a loop" : "not computed"];
      const name = m && m[2] && own(got, m[2]) ? m[2] : outOf(src, fn);
      v = got[name];
      if (fn === fnOf(src, nodes.get(src).content, fns) && name === outOf(src, fn)) v = si(src, v);
      v = pick(v, m ? m[3] : "");
    } else return [null, "not computed"];
    if (v === null || v === undefined) return [null, "not computed"];
    if (unit) {
      const k = unitFactor(unit);
      if (k === null) return [null, `in ${unit}, a unit this tool has no SI factor for`];
      v = raw.has(src) && raw.get(src)[1] === k && !(m && m[3]) ? raw.get(src)[0] : scale(v, k);
    }
    return [v, null];
  };
  const call = (nid, fn, stack) => {
    const key = `${nid}\u0000${fn}`;
    if (memo.has(key)) return memo.get(key);
    if (stack.includes(key)) return [null, "a loop"];
    const [params, outs] = module(nid).get(fn);
    const direct = new Map(), elems = new Map();
    for (const [name, fr, fo, unit] of nodes.get(nid).inputs) {
      const e = ELEMENT.exec(name || "");
      if (e) { if (!elems.has(e[1])) elems.set(e[1], []); elems.get(e[1]).push([e[2], fr, fo, unit]); } else direct.set(name, [fr, fo, unit]);
    }
    const runIn = runInputs(nid);
    const args = [], missing = [], gone = [];
    for (const [pname, ptype] of params) {
      let v;
      if (direct.has(pname)) {
        const [fr, fo, unit] = direct.get(pname);
        const [x, why] = valueOf(fr, fo, unit, [...stack, key]);
        if (why) { (why === "a loop" ? gone : missing).push(`${pname} from ${fr} (${why})`); continue; }
        v = x;
      } else if (elems.has(pname)) {
        v = null;
        const bad = [];
        const idxs = (s) => [...s.matchAll(/\d+/g)].map((m) => Number(m[0]));
        const list = [...elems.get(pname)].sort((a, b) => { const x = idxs(a[0]), y = idxs(b[0]); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i]; return x.length - y.length; });
        for (const [idx, fr, fo, unit] of list) {
          const [x, why] = valueOf(fr, fo, unit, [...stack, key]);
          if (why) { bad.push(`${pname}${idx} from ${fr} (${why})`); continue; }
          const ij = idxs(idx);
          v = v !== null ? v : [];
          if (ij.length === 1) {
            while (v.length < ij[0]) v.push(null);
            v[ij[0] - 1] = x;
          } else {
            while (v.length < ij[0]) v.push([]);
            while (v[ij[0] - 1].length < ij[1]) v[ij[0] - 1].push(null);
            v[ij[0] - 1][ij[1] - 1] = x;
          }
        }
        if (bad.length) { missing.push(...bad); continue; }
      } else if (runIn.has(pname) || runIn.has("*")) { missing.push(`${pname} (the run's)`); continue; }
      else { missing.push(`${pname} (no input names it)`); continue; }
      const t = ptype.split(" in ")[0].trim();
      if (t === "bool") v = Boolean(v);
      else if (t === "int") {
        if (v !== Math.trunc(v)) { missing.push(`${pname} = ${v}, not a whole number`); continue; }
      } else if (/^[A-Z]/.test(t) || t.startsWith("rec") || t.startsWith("stream")) { missing.push(`${pname} (${t}, a record or choice this tool does not pass)`); continue; }
      args.push(v);
    }
    let res;
    if (gone.length) res = [null, "a loop"];
    else if (missing.length) res = [null, `needs ${missing.join(", ")}`];
    else {
      if (!files.has(nid)) files.set(nid, filesOf(nodes.get(nid)));
      const [v, err] = run(nid, fn, args);
      res = v !== null ? [Object.fromEntries(outs.slice(0, v.length).map(([o], i) => [o, v[i]])), null] : [null, `${fn}: ${err}`];
    }
    memo.set(key, res);
    return res;
  };
  for (const nid of sortStr([...code.keys()])) {
    const n = code.get(nid);
    const fns = module(nid);
    const fn = fnOf(nid, n.content, fns);
    const runIn = runInputs(nid);
    if (!fn) {
      const gen = n.content["code.generate"];
      let why;
      if (n.content["code.function"]) why = `its function ${n.content["code.function"]} is not in its module`;
      else if (!fns.size) why = "its pseudocode defines no function";
      else if (runIn.size) why = `computed during a run (${where(gen)}): its module's ${fns.size} functions take the run's state and the product it flies, not rows of the design, so it has no one value`;
      else why = `its module has ${fns.size} functions and names none for this node (by its id or its output's symbol)`;
      put(nid, "not computed", null, "", why);
      continue;
    }
    let [got, why] = call(nid, fn, []);
    const params = module(nid).get(fn)[0];
    if (got === null) {
      if (why === "a loop") why = `needs ${n.inputs.map(([p, fr]) => `${p} from ${fr}`).join(", ")} (a loop)`;
      else if (runIn.size && why.startsWith("needs") && why.slice(6).split(", ").every((x) => x.endsWith("(the run's)"))) {
        why = `computed during a run (${where(n.content["code.generate"])}): its inputs ${params.map(([p]) => p).join(", ")} are the run's state and the product it flies, not rows of the design`;
      }
      put(nid, "not computed", null, "", why);
      continue;
    }
    const o = outOf(nid, fn);
    const ou = n.content["code.output_unit"];
    if (ou && !own(UNITS, ou)) { put(nid, "not computed", null, "", `its function gives ${o} in ${ou}, a unit this tool has no SI factor for`); continue; }
    const v = si(nid, got[o]);
    put(nid, "computed", v, `${textOf(v)} (SI)`, `${fn}(${params.map(([p]) => p).join(", ")})` + (Object.keys(got).length > 1 ? ` -> ${o}` : ""));
  }
  const NOT_ROWS = ["closure_analysis", "closure_verified", "closure_interface", "interface"];
  for (const [nid, n] of nodes) {
    if (out.has(nid) || NOT_ROWS.includes(n.kind)) continue;
    const c = n.content;
    let why;
    if (ci.has(nid) && ci.get(nid).key) why = `the case does not state ${ci.get(nid).key}`;
    else if (ci.has(nid) && ci.get(nid).by) why = `supplied by ${ci.get(nid).by}: not kept in the design yet`;
    else if (evid.has(nid)) {
      const k = ciKey(evid.get(nid).requirement) || evid.get(nid).requirement;
      why = ev0.present ? `evidence: no engine campaign of this case judges a metric against ${k}`
        : `evidence not in the opened design: ${nid} needs a run that judges a metric against ${k}`;
    } else if (c["code.moved"]) why = `stated, with no value: ${c["code.moved"]}`;
    else if (c["relation.expression"] || c["spec.expression"]) why = "a relation, but no pseudocode yet: its author writes it";
    else why = "no value, relation or pseudocode yet";
    put(nid, "not computed", null, "", why);
  }

  // ---- the closures
  const closures = [];
  for (const k of kpis) {
    const req = out.get(k.requirement);
    for (const [kind, other] of [["verified", k.evidence], ["analysis", k.analysis]]) {
      const cid = `kpi_${k.slug}_${kind}`;
      if (kind === "analysis" && other === "none") continue;
      const o = out.get(other);
      if (!req || req.si === null) {
        closures.push({ id: cid, kpi: k.label, answer: "blocked", why: `not stated: the requirement ${k.requirement} has no value (${(req && req.why) || "not in the design"}); a person states it, the developer's proposal is not one (DR-design-004)` });
      } else if (!o || o.si === null) {
        closures.push({ id: cid, kpi: k.label, answer: "blocked", why: `${other} has no value (${(o && o.why) || "not in the design"})` });
      } else if (Array.isArray(o.si) || Array.isArray(req.si)) {
        closures.push({ id: cid, kpi: k.label, answer: "blocked", why: `${other} or ${k.requirement} is not one number` });
      } else {
        const ok = k.sense === "<=" ? o.si <= req.si : o.si >= req.si;
        const c = { id: cid, kpi: k.label, answer: ok ? "pass" : "fail", why: `${other} = ${o.value} ${k.sense} ${req.value} (${k.requirement})` };
        if (kind === "verified" && evidRuns.get(other)) {
          const [runs, p, feasible, interpretation, ivalue] = evidRuns.get(other);
          const key = ciKey(k.requirement);
          const v = judge(runs, req.si, k.sense, p, feasible, interpretation, ivalue, confidenceFor(rowList, key));
          Object.assign(c, { answer: v.answer, verdict: v.text, interpretation, level: p, lower: v.lower, upper: v.upper });
          c.why = `${c.why}; read ${interpretation.replace(/_/g, " ")}` + (p && interpretation === "temporal" ? ` at ${fmtG(100 * p)} %` : "")
            + (v.k !== null ? `; ${v.k} of ${v.n} runs within it` : "") + (p && interpretation === "temporal" ? `, to show ${fmtG(100 * p)} %` : "") + `: ${v.text}`;
        }
        closures.push(c);
      }
    }
  }
  const rows = sortStr([...out.keys()]).map((id) => out.get(id));
  return { case: caseId, source: "the merged releases (design.tndb)", rows, closures, _evidence: ev0 };
}

/** The rows only a run can give, by name, with what each needs: what a screen says when it has no evidence. */
export function evidenceNames(design, caseId) {
  const kpis = parseToml(design.held.get(`${PLAN}/kpis.toml`) || "").kpi || [];
  return kpis.filter((k) => design.nodes.has(k.evidence)).map((k) => k.evidence);
}

// ------------------------------------------------------------------ health
const worst = (states) => (states.length ? states.reduce((a, b) => (ORDER.indexOf(b) < ORDER.indexOf(a) ? b : a)) : "closes");
const senseMargin = (value, req, sense) => (sense === "<=" ? req - value : value - req);

/** The drivers of a requirement of a case: the factors of every sensitivity study of the case whose metric is judged
 *  against reqKey, ranked by Morris's mu* (tools/health.py drivers_for). */
function driversFor(ev, caseId, reqKey) {
  const sens = ev.has("results/sensitivity.json") ? ev.json("results/sensitivity.json") : { studies: [] };
  const out = [];
  for (const st of sens.studies || []) {
    if (st.case !== caseId) continue;
    for (const [mid, m] of Object.entries(((st.morris || {}).metrics) || {})) {
      if (m.req_key !== reqKey || !m.mu_star || !m.mu_star.length) continue;
      st.factors.forEach((f, i) => {
        if (i < m.mu_star.length && i < m.mu.length && i < m.sigma.length) out.push({ factor: f, mu_star: m.mu_star[i], mu: m.mu[i], sigma: m.sigma[i], unit: m.unit || "", campaign: st.campaign, metric: mid });
      });
    }
  }
  return out.sort((a, b) => -(a.mu_star !== null ? a.mu_star : -1) + (b.mu_star !== null ? b.mu_star : -1));
}

/** The closure's range from the edge campaigns and the design loop's Monte Carlo that judge reqKey:
 *  [verdict, text, tornado, sources] (tools/health.py evidence_ranges). */
function evidenceRanges(ev, caseId, reqKey, reqSi, sense) {
  const points = [], tornado = [], sources = [];
  for (const f of ev.campaigns()) {
    const s = ev.json(f);
    if (s.case !== caseId || s.type !== "edge") continue;
    const C = ev.json(`matlab_sils/data/campaigns/${s.id}.json`);
    const ds = Array.isArray(C.dispersions) ? C.dispersions : [C.dispersions];
    const byK = new Map();
    for (const r of s.per_run) for (const m of r.metrics || []) {
      if (m.req_key === reqKey && m.value !== null && m.value !== undefined) {
        const unit = m.unit || ((s.stats.find((st) => st.id === m.id) || {}).unit) || "";
        const fac = siFactor(unit, `${s.id}: the metric ${m.id}, judged against ${reqKey}`);
        byK.set(r.k, [m.id, m.value * fac]);
      }
    }
    if (!byK.size) continue;
    sources.push(`${s.id} (${byK.size} runs)`);
    for (const k of [...byK.keys()].sort((a, b) => a - b)) points.push([`${s.id} run ${k}`, byK.get(k)[1]]);
    ds.forEach((d, j0) => {
      const j = j0 + 1;
      const lo = byK.get(2 * j - 1), hi = byK.get(2 * j);
      if (lo && hi) {
        const a = senseMargin(lo[1], reqSi, sense), b = senseMargin(hi[1], reqSi, sense);
        tornado.push({ dispersion: d.kind === undefined ? null : d.kind, campaign: s.id, margin_low: a, margin_high: b, width: Math.abs(b - a),
          range: "lo" in d ? [d.lo, d.hi === undefined ? null : d.hi] : [`-${str(d.frac)}`, `+${str(d.frac)}`] });
      }
    });
  }
  const mcPath = `matlab_sils/store/pipeline/${caseId}/mc/summary.json`;
  if (ev.has(mcPath)) {
    const s = ev.json(mcPath);
    let n = 0;
    for (const r of s.per_run || []) for (const m of r.metrics || []) {
      if (m.req_key === reqKey && m.value !== null && m.value !== undefined) {
        const st = s.stats.find((x) => x.id === m.id);
        const fac = siFactor((st || {}).unit || "", `${s.id}: the metric ${m.id}, judged against ${reqKey}`);
        points.push([`${s.id} run ${r.k}`, m.value * fac]);
        n++;
      }
    }
    if (n) sources.push(`the design loop's Monte Carlo ${s.id} (${n} runs)`);
  }
  tornado.sort((a, b) => b.width - a.width);
  if (!points.length) return [null, "no run of this case judges it", [], []];
  const margins = points.map(([w, v]) => [w, senseMargin(v, reqSi, sense)]);
  const held = margins.filter(([, m]) => m >= 0).map(([w]) => w);
  if (held.length === margins.length) return ["whole", `closes for the whole range: all ${margins.length} runs hold (least margin ${fmtG(Math.min(...margins.map(([, m]) => m)), 4)})`, tornado, sources];
  if (!held.length) return ["fails", `fails for all of it: none of ${margins.length} runs holds`, tornado, sources];
  const bad = margins.filter(([, m]) => m < 0).map(([w]) => w);
  return ["part", `closes for part of it: ${held.length} of ${margins.length} runs hold; it fails at ${bad.slice(0, 6).join(", ")}${bad.length > 6 ? ", …" : ""}`, tornado, sources];
}

/** The health map of a design for a case (tools/health.py health): every node's health with why, rolled up group by group
 *  to the ADCS; each closure's answer, range verdict and tornado; and, for every closure that does not close, its trace
 *  to the nodes that cause it. */
export function health(design, caseId, evidence = null) {
  const ev = evaluate(design, caseId, evidence);
  const E = ev._evidence;
  const facts = design.facts;
  const rows = new Map(ev.rows.map((r) => [r.id, r]));
  const byKey = new Map(design.cases.get(caseId).map((r) => [r.key, r]));
  const keyOf = new Map();
  // key_of: node -> the key of the case row that states it (a row with no node is none)
  for (const [k, r] of byKey) if (r.node) keyOf.set(r.node, k);
  const reasons = new Map([...facts.keys()].map((id) => [id, []]));
  const add = (nid, state, why) => { if (reasons.has(nid)) reasons.get(nid).push([state, why]); };

  for (const [nid, f] of facts) {
    const r = rows.get(nid);
    if (!r) continue;
    if ((r.state === "computed" || r.state === "stated" || r.state === "evidence") && r.si !== null) {
      if (Array.isArray(r.si)) continue;
      for (const [oname, [unit, lo, hi]] of Object.entries(f.outputs)) {
        const k = toSi(unit);
        if (r.state !== "computed" || k === null || ((lo === null || lo === undefined) && (hi === null || hi === undefined))) continue;
        if ((lo !== null && lo !== undefined && r.si < lo * k * (1 - 1e-12)) || (hi !== null && hi !== undefined && r.si > hi * k * (1 + 1e-12))) {
          add(nid, "refused", `${oname} = ${fmtG(r.si / k)} ${unit} is outside its own range [${str(lo)}, ${str(hi)}] ${unit}`);
        }
      }
    } else if (r.state === "not computed") {
      const w = r.why;
      if (w.startsWith("computed during a run")) continue;
      if (w.startsWith("needs")) add(nid, "blocked", w);
      else if ((/^\w+: /.test(w) && w.includes("interpreter")) || w.startsWith("its pseudocode defines no function")) add(nid, "refused", w);
      else if (Object.keys(f.outputs).length && f.behaviour !== "lookup" && f.behaviour !== "children") add(nid, "open", w);
    }
  }
  for (const [nid, f] of facts) {
    if (f.behaviour === "open") add(nid, "open", "an open block: not decided yet");
    if (f.behaviour === "evidence" && (rows.get(nid) || {}).state !== "evidence") add(nid, "open", "evidence that no run gives yet" + (rows.get(nid) && rows.get(nid).why ? ` (${rows.get(nid).why})` : ""));
    if (![null, "sealed", "confirmed", "signed"].includes(f.sealed_as)) add(nid, "unproven", f.why_sealed.join("; ") || `its release is ${f.sealed_as}`);
  }
  const closures = [];
  for (const c of ev.closures) {
    const cl = (facts.get(c.id) || {}).closure;
    const [req, ach, sense, by] = cl ? [cl[1], cl[2], cl[3], cl[4]] : [null, null, null, null];
    const item = { id: c.id, kpi: c.kpi, answer: c.answer, why: c.why, requirement: req, achieved: ach, by };
    if (c.answer === "blocked") {
      item.verdict = "blocked"; item.range = c.why;
      add(c.id, "blocked", c.why);
    } else {
      const rSi = (rows.get(req) || {}).si;
      let [verdict, text, torn, src] = [null, "by analysis: the design graph gives one value; its inputs carry no range yet", [], []];
      if (by === "evidence" && keyOf.has(req)) [verdict, text, torn, src] = evidenceRanges(E, caseId, keyOf.get(req), rSi, sense);
      Object.assign(item, { verdict: verdict || (c.answer === "pass" ? "whole" : "fails"), range: text, tornado: torn, range_from: src });
      if ((c.answer === "fail" || item.verdict === "part" || item.verdict === "fails") && keyOf.has(req)) item.drivers = driversFor(E, caseId, keyOf.get(req));
      if (c.answer === "fail" || verdict === "fails") {
        add(c.id, "fails", c.why);
        if (ach) add(ach, "fails", `decides ${c.id}, which fails`);
      } else if (c.answer === "not demonstrated") add(c.id, "open", c.why);
      else if (verdict === "part") {
        add(c.id, "tight", text);
        if (ach) add(ach, "tight", `decides ${c.id}: ${text}`);
      }
    }
    closures.push(item);
  }
  const causes = (nid, seen = new Set()) => {
    if (seen.has(nid)) return [];
    seen.add(nid);
    const rs = reasons.get(nid) || [];
    const st = rs.filter(([s]) => s === "blocked");
    if (!st.length) return [nid];
    const ups = [...st[0][1].matchAll(/from (\w+)/g)].map((m) => m[1]);
    const out = [];
    for (const u of ups) out.push(...causes(u, seen));
    return out.length ? out : [nid];
  };
  const uniq = (a) => sortStr([...new Set(a)]);
  for (const item of closures) {
    if (item.verdict === "blocked") {
      const m = /(?:requirement )?(\w+) has no value/.exec(item.why);
      const root = m ? m[1] : null;
      const cs = root ? uniq(causes(root)) : [];
      item.cause = cs.map((x) => ({ node: x, group: (facts.get(x) || {}).group === undefined ? null : facts.get(x).group, label: (facts.get(x) || {}).label === undefined ? null : facts.get(x).label,
        why: (reasons.get(x) || []).filter(([s]) => s !== "unproven").map(([, w]) => w).join("; ") || (rows.get(x) || {}).why || "" }));
    } else if ((item.verdict === "part" || item.verdict === "fails") && item.tornado && item.tornado.length) {
      const t = item.tornado[0];
      item.cause = [{ dispersion: t.dispersion, campaign: t.campaign, why: `the widest bar: margin ${fmtG(t.margin_low, 4)} at its low end, ${fmtG(t.margin_high, 4)} at its high end` }];
    }
    if (item.drivers) {
      const dv = item.drivers;
      if (!item.cause) item.cause = [];
      item.cause.push({ dispersion: dv.length ? dv.slice(0, 3).map((x) => `${x.factor} (mu* ${fmtG(x.mu_star, 3)} ${x.unit})`).join(", ") : "none ranked",
        campaign: dv.length ? dv[0].campaign : "results/sensitivity.json",
        why: dv.length ? `its drivers, by Morris's mu* (${dv[0].metric}; tools/sensitivity.py)` : "no sensitivity study judges this requirement, so no driver is named (tools/sensitivity.py)" });
    }
  }
  const nodeRows = sortStr([...facts.keys()]).map((nid) => {
    const f = facts.get(nid), rs = reasons.get(nid);
    return { id: nid, group: f.group, label: f.label, health: worst(rs.map(([s]) => s)), why: rs.map(([s, w]) => `${s}: ${w}`),
      value: (rows.get(nid) || {}).value || "", cause: rs.some(([s]) => s === "blocked") ? uniq(causes(nid)) : [] };
  });
  const groups = new Map();
  for (const n of nodeRows) {
    if (!groups.has(n.group)) groups.set(n.group, { group: n.group, health: "closes", count: {} });
    const g = groups.get(n.group);
    g.count[n.health] = (g.count[n.health] || 0) + 1;
    g.health = worst([g.health, n.health]);
  }
  const gs = [...groups.values()].sort((a, b) => (a.group < b.group ? -1 : a.group > b.group ? 1 : 0));
  return { case: caseId, adcs: worst(gs.map((g) => g.health)), groups: gs, closures, nodes: nodeRows, evidence: E.present };
}

/** The row a blocked closure waits for (the one its why names as having no value), or null. */
export function rootOf(item) {
  const m = /(?:requirement )?(\w+) has no value/.exec(item.why || "");
  return m ? m[1] : null;
}

/** The trace of a blocked row down to its causes, step by step as the person walks it: the row, then each row it waits for,
 *  indented by depth, the last of each branch marked as a cause (tools/health.py causes(), shown whole). */
export function walk(result, root) {
  const by = new Map(result.nodes.map((n) => [n.id, n]));
  const steps = [], seen = new Set();
  const visit = (id, depth) => {
    if (seen.has(id)) return;
    seen.add(id);
    const n = by.get(id);
    const blocked = n && n.why.find((w) => w.startsWith("blocked: "));
    const ups = blocked ? [...blocked.matchAll(/from (\w+)/g)].map((m) => m[1]) : [];
    steps.push({ node: id, depth, health: n ? n.health : null, group: n ? n.group : null, label: n ? n.label : null,
      why: blocked ? blocked.slice("blocked: ".length) : n ? n.why.filter((w) => !w.startsWith("unproven")).join("; ") : "not in the design", cause: !blocked || !ups.length });
    for (const u of ups) visit(u, depth + 1);
  };
  visit(root, 0);
  return steps;
}

/** Wrap what the installed app serves (or a file the person opened) as the evidence the functions read; null when none. */
export function evidenceOf(bundle) { return bundle ? new Evidence(bundle) : null; }
