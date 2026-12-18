// data_in.js -- TRI-NETRA, bringing data in as an engineer can give it (docs/OPERATING_2_0.md section 7; docs/S8_INVENTORY.md S8.13):
// the logic without the screens (design/js/data_in_view.js shows it in the node being written and in the System workspace).
// Whatever the engineer already has is taken as it is; what cannot be read is refused by name, never guessed.
//
//   readQuantity(text, { unit })        "550 km", "30 mN m s", "0.01 deg"; "2e-13 to 9e-12", "0.8 ± 10%"; "...; its source"
//                                       -> { value, lo, hi, open, written, unit, source } in the node's own unit (the catalogue's name)
//   readFormula(text)                   "y = a * x^2 + b" -> { symbol, expression, inputs }
//   formulaCode(f, { units, unit, name }) the method in pseudocode once each input's unit is given; the language's checker holds the units
//   drawParts(text)                     the equation as parts to draw (names, numbers, operators, powers)
//   readTable(text)                     a table pasted from Excel or Sheets (tabs) or written as CSV: { columns: [{ name, unit }], rows }
//   fixturesFrom(table, doc, o)         its rows as the node's test vectors (its cases), in SI, marked with where they come from
//   readCaseCsv(text, model, o)         a customer's case CSV in the fixed format (adcs-case/1), checked against the design's case format
//   caseBytes(SQL, c, o)                that case as a case file (<id>.tncase) for the drive's cases/ folder
//   similarNodes(model, id) / copyFields(model, from) / methodTemplate(doc, name)   something close to what they need
//   sourceFile(file, { cap })           a PDF, a picture, a datasheet or a script dropped beside the node: kept, or refused by name
//
// Units are read as people write them (pcode.js holds the units and their SI factors: one place) and converted behind the scenes.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { UNITS, unitOf, compile, BUILTINS, CONSTS } from "./pcode.js";
import { CATALOG } from "./node_catalog.js";
import { readDesign } from "./health.js";
import { newFileBytes } from "./tnfile.js";

/** What cannot be brought in, said by name. */
export class DataRefused extends Error {}
const no = (msg) => { throw new DataRefused(msg); };
const str = (s) => (s === null || s === undefined ? "" : String(s).trim());

// ------------------------------------------------------------------ units

// units the catalogue writes that the language spells otherwise (its symbol -> the language's unit, times a factor)
const ALIASES = { d: ["day", 1], kW: ["W", 1e3], MHz: ["Hz", 1e6], GHz: ["Hz", 1e9], nm: ["m", 1e-9], mg: ["g", 1e-3], L: ["m^3", 1e-3], Wh: ["J", 3600],
  Ah: ["C", 3600], mPa: ["Pa", 1e-3], eV: ["J", 1.602176634e-19], "%": ["1", 0.01], "-": ["1", 1], "#": ["1", 1], sec: ["s", 1], hr: ["h", 1], degree: ["deg", 1], degrees: ["deg", 1] };
// catalogue units with no SI factor here: money, decibels, information, square roots of time, a risk level
const NOT_CONVERTED = new Set(["UsDollar", "IndianRupee", "MillionUsDollar", "Decibel", "Bit", "Gigabit", "Gigabyte", "BitPerSecond", "MegabitPerSecond",
  "RiskLevel", "DegreePerHourSqrtHour", "DegreePerSqrtHour"]);
const ANGLE = new Set(["rad", "deg", "arcsec"]);
const CAT = new Map(CATALOG.units.map(([name, sym, qs]) => [name, { sym, qs }]));
const KINDS = [["1,0,0,0,0", "a length"], ["0,1,0,0,0", "a mass"], ["0,0,1,0,0", "a time"], ["0,0,0,1,0", "a current"], ["0,0,0,0,1", "a temperature"],
  ["1,0,-1,0,0", "a speed"], ["1,0,-2,0,0", "an acceleration"], ["1,1,-2,0,0", "a force"], ["2,1,-2,0,0", "an energy or a torque"], ["2,1,-1,0,0", "an angular momentum"],
  ["2,1,-3,0,0", "a power"], ["-1,1,-2,0,0", "a pressure"], ["-3,1,0,0,0", "a density"], ["2,0,0,0,0", "an area"], ["3,0,0,0,0", "a volume"],
  ["0,0,-1,0,0", "a frequency or a rate"], ["0,1,-2,-1,0", "a magnetic field"], ["2,0,0,1,0", "a dipole moment"], ["0,0,1,1,0", "a charge"], ["2,1,-3,-1,0", "a voltage"],
  ["2,1,0,0,0", "an inertia"], ["0,1,-1,0,0", "a mass flow"], ["0,0,0,0,0", "a ratio"]];
const KIND = new Map(KINDS);

/** A unit as written ("kg/m^3", "mN·m·s", "A m²", "%"): { dim, scale, angle (its power of an angle), text }; a unit nobody knows is refused by name. */
export function readUnit(written) {
  const text = str(written).replace(/[·⋅*]/g, " ").replace(/²/g, "^2").replace(/³/g, "^3").replace(/[µμ]/g, "u").replace(/Ω/g, "ohm")
    .replace(/([A-Za-z])\.(?=[A-Za-z])/g, "$1 ").replace(/\s+/g, " ").trim();
  if (!text) return { dim: [0, 0, 0, 0, 0], scale: 1, angle: 0, text: "" };
  if (ALIASES[text] && !text.includes(" ")) { const [b, k] = ALIASES[text]; const u = readUnit(b); return { ...u, scale: u.scale * k, text }; }
  const [num, den, extra] = text.replace(/[()]/g, " ").split("/");
  if (extra !== undefined) no(`${written}: a unit has one / at most (kg/(m s), not kg/m/s)`);
  let dim = [0, 0, 0, 0, 0], scale = 1, angle = 0;
  for (const [part, sign] of [[num, 1], [den || "", -1]]) {
    for (const f of part.trim().split(/\s+/).filter(Boolean)) {
      const m = /^([A-Za-z%#-]+|1)(?:\^(-?\d+))?$/.exec(f);
      if (!m) no(`${f} in ${written} is not a unit`);
      const p = sign * (m[2] ? Number(m[2]) : 1);
      let base;
      if (UNITS[m[1]]) base = { dim: UNITS[m[1]][0], scale: UNITS[m[1]][1] };
      else if (ALIASES[m[1]]) { const [b, k] = ALIASES[m[1]]; const u = unitOf(b); base = { dim: u.dim, scale: u.scale * k }; }
      else no(`${m[1]} is not a unit the application knows (it knows ${Object.keys(UNITS).filter((x) => x !== "1").join(", ")}, and ${Object.keys(ALIASES).join(", ")})`);
      dim = dim.map((x, i) => x + p * base.dim[i]);
      scale *= Math.pow(base.scale, p);
      if (ANGLE.has(m[1])) angle += p;
    }
  }
  return { dim, scale, angle, text };
}

/** In words, what kind of quantity a unit measures. */
export function kindWords(u) {
  if (u.angle) return u.angle === 1 && u.dim.every((x) => x === 0) ? "an angle" : u.dim.join(",") === "0,0,-1,0,0" && u.angle === 1 ? "an angular rate" : "a quantity with an angle in it";
  return KIND.get(u.dim.join(",")) || "a quantity of another kind";
}
const sameKind = (a, b) => a.angle === b.angle && a.dim.every((x, i) => x === b.dim[i]);

/** The catalogue unit a node answers in: its symbol, and how it converts (null when it does not convert here). */
function target(unitName) {
  if (!unitName) return { name: "", sym: "", u: { dim: [0, 0, 0, 0, 0], scale: 1, angle: 0 }, SI: true };
  const c = CAT.get(unitName);
  if (!c) no(`${unitName} is not a unit of the catalogue: the node's unit must be one (Inputs and output, Its unit)`);
  if (NOT_CONVERTED.has(unitName)) return { name: unitName, sym: c.sym, u: null };
  return { name: unitName, sym: c.sym, u: readUnit(c.sym) };
}

const NUMBER = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(.*)$/;
function numberAndUnit(part, whole) {
  const m = NUMBER.exec(str(part));
  if (!m) no(`"${str(part) || whole}" is not a number: type a number and its unit, such as 550 km`);
  return { n: Number(m[1]), text: m[1], written: m[2].trim() };
}

/** One number in the unit written, in the node's unit t; refused by name when it is another kind of thing. */
function convert(n, written, t, whole) {
  if (!written) return n;
  if (t.SI) return n * readUnit(written).scale;
  if (!t.u) {
    if (written === t.sym) return n;
    no(`${whole}: ${t.name} (${t.sym}) is not a unit the application converts; type the number in ${t.sym} itself`);
  }
  const u = readUnit(written);
  if (!sameKind(u, t.u)) no(`${whole}: ${written} is ${kindWords(u)}, and this node answers in ${t.name} (${t.sym}), ${kindWords(t.u)}`);
  return (n * u.scale) / t.u.scale;
}

/** What a person types for a value: a number with its unit, a range, or a spread, and its source after a ";". */
export function readQuantity(text, { unit = "" } = {}) {
  const whole = str(text);
  if (!whole) no("nothing typed: type a number and its unit, such as 550 km, a range such as 2e-13 to 9e-12, or a spread such as 0.8 ± 10%");
  const semi = whole.indexOf(";");
  const body = (semi < 0 ? whole : whole.slice(0, semi)).trim(), source = semi < 0 ? "" : whole.slice(semi + 1).trim();
  const t = target(unit);
  const out = { value: null, lo: null, hi: null, open: false, written: "", unit: t.name, source, text: whole };
  const range = /^(.*?)\s+(?:to|\.\.|…)\s+(.*)$/i.exec(body);
  const spread = /^(.*?)\s*(?:±|\+\/-|\+-)\s*(.*)$/.exec(body);
  if (range) {
    const a = numberAndUnit(range[1], whole), b = numberAndUnit(range[2], whole);
    const ua = a.written || b.written, ub = b.written || a.written;
    out.lo = convert(a.n, ua, t, whole); out.hi = convert(b.n, ub, t, whole); out.open = true; out.written = ub;
    if (out.lo > out.hi) no(`${whole}: the low end ${a.text} is above the high end ${b.text}`);
  } else if (spread) {
    const a = numberAndUnit(spread[1], whole);
    const sp = str(spread[2]);
    const pct = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*%$/.exec(sp);
    const s = pct ? { n: Number(pct[1]) } : numberAndUnit(sp, whole);
    if (!(s.n >= 0)) no(`${whole}: the spread ${sp} is below zero; give it as a size, such as ± 10% or ± 0.1`);
    out.value = convert(a.n, a.written, t, whole);
    const dd = pct ? Math.abs(out.value) * s.n / 100 : convert(s.n, s.written || a.written, t, whole);
    out.lo = out.value - dd; out.hi = out.value + dd; out.open = true; out.written = a.written;
  } else {
    const a = numberAndUnit(body, whole);
    out.value = convert(a.n, a.written, t, whole); out.written = a.written;
  }
  return out;
}

// ------------------------------------------------------------------ a formula as written

const TOKEN = /\s*(?:([A-Za-z_][A-Za-z0-9_]*)|((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|(\*\*|[-+*/^(),=]))/y;
function tokens(text) {
  const out = [];
  TOKEN.lastIndex = 0;
  let i = 0;
  const s = String(text);
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(s);
    if (!m || m.index !== i && !/^\s*$/.test(s.slice(i, m.index))) no(`"${s[i]}" in ${s.trim()} cannot be read in a formula: use names, numbers, + - * / ^ and brackets`);
    out.push(m[1] ? { k: "name", t: m[1] } : m[2] ? { k: "num", t: m[2] } : { k: "op", t: m[3] === "**" ? "^" : m[3] });
    i = TOKEN.lastIndex;
  }
  return out;
}

/** A formula typed as written: its answer (one name, left of =), what it is worked from, and the names it reads, in order. */
export function readFormula(text) {
  const s = str(text);
  const parts = s.split("=");
  if (parts.length !== 2) no(`${s || "the formula"}: a formula has its answer, one =, and how it is worked out, such as y = a * x^2 + b`);
  const left = tokens(parts[0]), right = tokens(parts[1]);
  if (left.length !== 1 || left[0].k !== "name") no(`${parts[0].trim()}: the answer goes left of =, as one name (T = ...)`);
  if (!right.length) no(`${s}: nothing right of = says how ${left[0].t} is worked out`);
  let depth = 0;
  for (const tk of right) { if (tk.t === "(") depth++; if (tk.t === ")") depth--; if (depth < 0) break; }
  if (depth !== 0) no(`${s}: the brackets do not close (every ( needs its ))`);
  const symbol = left[0].t, inputs = [];
  right.forEach((tk, i) => {
    if (tk.k !== "name") return;
    const call = right[i + 1] && right[i + 1].t === "(";
    if (call) { if (!BUILTINS.has(tk.t)) no(`${tk.t}( is not a function the language has (it has ${[...BUILTINS].slice(0, 18).join(", ")}, ...)`); return; }
    if (tk.t in CONSTS) return;
    if (tk.t === symbol) no(`${symbol} is worked out from itself: the answer cannot be one of its own inputs`);
    if (!inputs.includes(tk.t)) inputs.push(tk.t);
  });
  const expression = parts[1].trim();
  const probe = formulaCode({ symbol, expression, inputs }, { units: Object.fromEntries(inputs.map((n) => [n, "1"])), unit: "", unitText: "1", name: "probe" });
  const { errors } = compile([{ file: "formula.pc", text: probe }]);
  const syntax = errors.find((e) => !/unit|real\[/.test(e.message));
  if (syntax) no(`${s}: ${syntax.message}`);
  return { symbol, expression, inputs, text: s };
}

/** A written unit as the language writes it in a method; refused by name when it has no equal there. */
function codeUnit(written, who) {
  const w = str(written);
  if (!w || w === "1" || w === "-") return "1";
  const u = readUnit(w);
  const plain = u.text.replace(/%/g, "");
  try { const p = unitOf(plain); if (Math.abs(p.scale - u.scale) <= 1e-12 * u.scale && p.dim.every((x, i) => x === u.dim[i])) return plain; } catch (e) { /* below */ }
  for (const [k, [b, f]] of Object.entries(ALIASES)) if (k === w && f === 1) return b;
  return no(`${who}: ${w} is read in numbers, but a method states its units in the language's own (${Object.keys(UNITS).filter((x) => x !== "1").join(", ")})`);
}

/** The method: one fn of the formula, its inputs and its answer in the units given (the answer's unit: a catalogue name, or a unit written). */
export function formulaCode(f, { units = {}, unit = "", unitText = null, name = "relation" } = {}) {
  const fn = (str(name).toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/^[^a-z]+/, "") || "relation");
  const params = f.inputs.map((n) => {
    if (!str(units[n])) no(`${n} has no unit: give the unit ${n} is in (1 for a plain number)`);
    return `${n}: real[${codeUnit(units[n], n)}]`;
  });
  const out = unitText !== null ? unitText : CAT.has(unit) ? codeUnit(CAT.get(unit).sym, f.symbol) : codeUnit(unit, f.symbol);
  return `## ${f.symbol} = ${f.expression}\nfn ${fn}(${params.join(", ")}) -> ${f.symbol}: real[${out}]\n    ${f.symbol} = ${f.expression}\nend\n`;
}

/** The equation as parts to draw: { k: "name" | "num" | "op" | "sup", t }. */
export function drawParts(text) {
  const tk = tokens(text);
  const out = [];
  for (let i = 0; i < tk.length; i++) {
    const x = tk[i];
    if (x.t === "^" && tk[i + 1]) {
      let j = i + 1, t = "";
      if (tk[j].t === "(") { let d = 0; for (; j < tk.length; j++) { if (tk[j].t === "(") d++; if (tk[j].t === ")") d--; t += tk[j].t; if (d === 0) break; } }
      else t = tk[j].t;
      out.push({ k: "sup", t: t.replace(/^\((.*)\)$/, "$1") });
      i = j;
    } else if (x.k === "op") out.push({ k: "op", t: x.t === "*" ? "·" : x.t === "-" ? "−" : x.t });
    else out.push(x);
  }
  return out;
}

// ------------------------------------------------------------------ tables: pasted from a spreadsheet, or a CSV dropped

/** One line of CSV (quotes doubled inside quotes), or of tabs. */
function cellsOf(line, sep) {
  if (sep === "\t") return line.split("\t").map((x) => x.trim());
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}
const numText = (v, sep) => (sep !== "," ? String(v).replace(/^([+-]?\d+),(\d+)$/, "$1.$2") : String(v));
const isNumber = (v) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(String(v).trim());

/** A table: the first row names the columns; a second row that holds no number gives their units. */
export function readTable(text) {
  const lines = String(text).replace(/^﻿/, "").replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
  if (!lines.length) no("the table is empty: paste the cells with their headings, or drop a CSV file");
  const sep = lines[0].includes("\t") ? "\t" : lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
  const all = lines.map((l) => cellsOf(l, sep));
  const names = all[0];
  if (names.some((n) => !n)) no(`a column has no heading: the first row names every column (${names.map((n) => n || "(blank)").join(", ")})`);
  let body = all.slice(1), units = names.map(() => "");
  const unitCell = (v) => v === "" || v === "1" || v === "-" || !isNumber(numText(v, sep));
  if (body.length && body[0].every(unitCell) && body[0].some((v) => v !== "" && !isNumber(numText(v, sep)))) { units = body[0]; body = body.slice(1); }
  const rows = body.map((r, i) => {
    if (r.length > names.length) no(`row ${i + 1} has ${r.length} cells under ${names.length} headings (${names.join(", ")})`);
    return names.map((_, j) => numText(r[j] ?? "", sep));
  });
  return { columns: names.map((n, j) => ({ name: n, unit: units[j] || "" })), rows };
}

const PROVENANCE = { example: "published-source", results: "independent-tool" };

/** The rows of a table as the node's test vectors: each input of its method, and its answer, from the columns of the same names, in SI
 *  (a units row converts; without one, each column is in the unit the method states). how: "example" (a worked example in the source)
 *  or "results" (results from the engineer's own MATLAB, Python or spreadsheet). */
export function fixturesFrom(table, doc, { how = "example", source = "", where = "", tolerance = "", start = 1 } = {}) {
  if (!PROVENANCE[how]) no(`${how}: the numbers come from a worked example in a source, or from results of a tool of your own`);
  if (!str(source)) no("say which source the numbers come from (a source id, such as wertz1978, or the name of your tool's run)");
  if (!str(where)) no("say where in it: the page, table or figure, or the file and run");
  if (!(Number(tolerance) > 0)) no(`the tolerance ${str(tolerance) || "(none)"} must be a number above zero: how close the method must come, as a fraction of the answer`);
  const code = (doc.content || {})["code.pseudocode"], symbol = (doc.content || {})["output.symbol"];
  if (!str(code) || !str(symbol)) no("the node has no method yet: write or type its formula first, so the table's columns can be matched to its inputs");
  const { program, errors } = compile([{ file: "node.pc", text: code }]);
  if (errors.length) no(`the method does not pass its checker yet (line ${errors[0].line}: ${errors[0].message}); put it right first`);
  const fn = Object.values(program.fns).find((x) => x.outs.some((o) => o.name === symbol));
  if (!fn) no(`no fn of the method gives ${symbol}, the node's answer`);
  const params = fn.params.map((p) => ({ name: p.name, unit: p.type.unit || "1" }));
  const out = fn.outs.find((o) => o.name === symbol);
  const cols = table.columns.map((c) => c.name);
  const known = [...params.map((p) => p.name), symbol, "tolerance"];
  for (const c of cols) if (!known.includes(c)) no(`the column ${c} is neither an input of the method (${params.map((p) => p.name).join(", ")}) nor its answer ${symbol}`);
  for (const p of params) if (!cols.includes(p.name)) no(`the method reads ${p.name}, and the table has no column ${p.name}`);
  if (!cols.includes(symbol)) no(`the table has no column ${symbol} for the answer the method gives`);
  const conv = (name, declared) => {
    const col = table.columns.find((c) => c.name === name);
    const want = readUnit(declared === "1" ? "" : declared);
    if (!col.unit) return (v) => v * want.scale;
    const got = readUnit(col.unit);
    if (!sameKind(got, want)) no(`${name} is given in ${col.unit} (${kindWords(got)}), and the method reads it in ${declared} (${kindWords(want)})`);
    return (v) => v * got.scale;
  };
  const by = Object.fromEntries([...params.map((p) => [p.name, conv(p.name, p.unit)]), [symbol, conv(symbol, out.type.unit || "1")]]);
  const at = (row, name, i) => {
    const v = row[cols.indexOf(name)];
    if (!isNumber(v)) no(`row ${i + 1}, ${name}: "${v}" is not a number`);
    return Number(v);
  };
  return table.rows.map((row, i) => ({
    name: `v${start + i}`,
    inputs: Object.fromEntries(params.map((p) => [p.name, by[p.name](at(row, p.name, i))])),
    expected: by[symbol](at(row, symbol, i)),
    tolerance: cols.includes("tolerance") ? at(row, "tolerance", i) : Number(tolerance),
    provenance: PROVENANCE[how], source: str(source), where: str(where), outside: true,
  }));
}

// ------------------------------------------------------------------ a lookup table: a catalogue part's figures (row 2)

const LOOKUP_NAME = /^[a-z][a-z0-9_]{0,63}$/;
export const LOOKUP_SCHEMA = "trinetra-lookup/1";

/** A unit's SI form, from its dimensions: kg m^2 s^-1 (rad for an angle; 1 for a plain number). */
export function siText(u) {
  const parts = [];
  for (const [sym, p] of [["kg", u.dim[1]], ["m", u.dim[0]], ["s", u.dim[2]], ["A", u.dim[3]], ["K", u.dim[4]], ["rad", u.angle || 0]]) if (p) parts.push(p === 1 ? sym : `${sym}^${p}`);
  return parts.join(" ") || "1";
}

/** A table from a datasheet or a spreadsheet as a lookup table the node holds (a catalogue part's figures): the first column names
 *  each row (a part, a size, a mode), each other column is a figure with its unit (the units row), every number kept in SI. A blank
 *  cell is kept as none, said so; anything else that is not a number, a row named twice, or a figure without its unit is refused
 *  by name. { schema, name, key, columns: [{ name, unit (as written), si (its SI unit), kind }], rows: [{ key, values: [SI or null] }],
 *  source, where, blanks: ["row, column"] }. taken: the lookup tables the node holds already. */
export function lookupFrom(table, { name = "", source = "", where = "", taken = [] } = {}) {
  const nm = str(name);
  if (!LOOKUP_NAME.test(nm)) no(`${nm || "(none)"}: name the table in lower case, letters, digits and _, starting with a letter (such as wheel_figures)`);
  if (taken.includes(nm)) no(`${nm} is already a lookup table of this node: a table brought in is never written over; give this one another name, or Undo the first`);
  if (!str(source)) no("say which source the figures come from (a datasheet, a catalogue, a standard: its id or title)");
  if (!str(where)) no("say where in it: the page, table or figure");
  const [keyCol, ...figs] = table.columns;
  if (!figs.length) no(`the table has one column (${keyCol.name}): a lookup table names each row in its first column and gives at least one figure beside it`);
  if (keyCol.unit) no(`the first column, ${keyCol.name}, names each row (a part, a size, a mode) and has no unit; ${keyCol.unit} is given for it`);
  const cols = figs.map((c) => {
    if (!c.unit) no(`${c.name} has no unit: a second row gives each figure's unit (1 for a plain number), so the figures are kept in SI`);
    const u = readUnit(c.unit === "1" ? "" : c.unit);
    return { name: c.name, unit: c.unit, si: siText(u), kind: kindWords(u), scale: u.scale };
  });
  const seen = new Set(), blanks = [];
  if (!table.rows.length) no("the table has no rows under its headings");
  const rows = table.rows.map((r, i) => {
    const key = str(r[0]);
    if (!key) no(`row ${i + 1} has no name in ${keyCol.name}`);
    if (seen.has(key)) no(`${key} is given twice in ${keyCol.name}: each row is named once`);
    seen.add(key);
    return { key, values: cols.map((c, j) => {
      const v = str(r[j + 1]);
      if (v === "") { blanks.push(`${key}, ${c.name}`); return null; }
      if (!isNumber(v)) no(`row ${i + 1} (${key}), ${c.name}: "${v}" is not a number`);
      return Number(v) * c.scale;
    }) };
  });
  return { schema: LOOKUP_SCHEMA, name: nm, key: keyCol.name, columns: cols.map(({ scale, ...c }) => c), rows, source: str(source), where: str(where), blanks };
}

/** The lookup tables a node holds (content rows table.<name> of the lookup schema): [{ name, ...table }]. */
export function lookupsOf(doc) {
  const out = [];
  for (const [k, v] of Object.entries(doc.content || {})) {
    if (!k.startsWith("table.")) continue;
    try { const t = JSON.parse(v); if (t && t.schema === LOOKUP_SCHEMA) out.push(t); } catch (e) { /* a table of another kind */ }
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : 1));
}

// ------------------------------------------------------------------ a customer's case CSV (adcs-case/1, the archived SPEC section 8.3)

export const CASE_HEADER = "section,key,label,unit,value,lo,hi,level,note";
const CASE_ID = /^[a-z][a-z0-9_]{0,63}$/;

/** The case format the open design holds: its case_template, or else the rows of its first case (every case has the format's rows). */
export function caseFormat(m) {
  const id = m.cases.has("case_template") ? "case_template" : [...m.cases.keys()].sort()[0];
  if (!id) no("the open design holds no case, so it has no case format to read a customer's CSV against");
  return { id, rows: m.cases.get(id) };
}

/** A customer's case CSV, read and checked: { id, title, lines, text (as the format keeps it), problems (each by line and key) }. */
export function readCaseCsv(text, m, { name = "the file", taken = [] } = {}) {
  const raw = String(text).replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const lines = raw.split("\n").filter((l) => l.trim() !== "");
  const problems = [];
  const fmt = caseFormat(m);
  const want = new Map(fmt.rows.map((r, i) => [r.key, { ...r, at: i }]));
  if (!lines.length || lines[0].trim() !== CASE_HEADER) problems.push(`${name}: the header must be ${CASE_HEADER} (the fixed format, adcs-case/1)`);
  const out = [], seen = new Set();
  let id = "", title = "", last = -1;
  lines.slice(1).forEach((ln, i) => {
    const n = i + 2;
    const f = cellsOf(ln, ",");
    if (f.length > 9) { problems.push(`line ${n}: ${f.length} fields, and a row has nine (${CASE_HEADER})`); return; }
    const [section, key, label, unit, value, lo, hi, level, note] = [...f, "", "", "", "", "", "", "", "", ""].slice(0, 9);
    if (!key) { problems.push(`line ${n}: the key is empty`); return; }
    if (seen.has(key)) { problems.push(`line ${n}: ${key} is given twice`); return; }
    seen.add(key);
    const w = want.get(key);
    if (!w) { problems.push(`line ${n}: ${key} is not a key of the case format (the design's ${fmt.id})`); return; }
    if (w.at < last) problems.push(`line ${n}: ${key} is out of the format's order (it comes before ${fmt.rows[last].key})`);
    last = Math.max(last, w.at);
    if (section !== (w.section || section)) problems.push(`line ${n}: ${key}: the section is ${section}, the format's is ${w.section}`);
    if (label !== str(w.label)) problems.push(`line ${n}: ${key}: the label is "${label}", the format's is "${str(w.label)}"`);
    if (unit !== str(w.unit)) problems.push(`line ${n}: ${key}: the unit is ${unit || "(none)"}, the format's is ${str(w.unit) || "(none)"}; a value in another unit is refused, never converted`);
    if (key === "meta.schema" && value !== "adcs-case/1") problems.push(`line ${n}: meta.schema is ${value || "(blank)"}: it must be adcs-case/1`);
    if (key === "meta.case_id") id = value;
    if (key === "meta.title") title = value;
    if (!key.startsWith("meta.")) {
      for (const [w2, x] of [["", value], ["the low end ", lo], ["the high end ", hi]]) if (x && !isNumber(x)) problems.push(`line ${n}: ${key} = ${w2}"${x}" is not a number (leave it blank if it is not stated)`);
      if (!!lo !== !!hi) problems.push(`line ${n}: ${key}: give lo and hi both or neither`);
      else if (lo && hi && isNumber(lo) && isNumber(hi) && Number(lo) > Number(hi)) problems.push(`line ${n}: ${key}: the low end ${lo} is above the high end ${hi}`);
      if (level && !key.startsWith("req.")) problems.push(`line ${n}: ${key}: a level is given only on a requirement (req.*)`);
      if (level && !isNumber(level)) problems.push(`line ${n}: ${key}: the level "${level}" is not a percentage`);
    }
    out.push({ ord: out.length + 1, section, key, label, unit, value, lo, hi, level, note, node: w.node || "", line: ln });
  });
  for (const r of fmt.rows) if (!seen.has(r.key)) problems.push(`${r.key} is missing (the format has it on line ${r.ord ? Number(r.ord) + 1 : fmt.rows.indexOf(r) + 2})`);
  if (seen.has("meta.case_id")) {
    if (!CASE_ID.test(id)) problems.push(`"${id}" is not a case id: lower-case letters, digits and _, starting with a letter (it names the file cases/<id>.tncase)`);
    else if (m.cases.has(id) || taken.includes(id)) problems.push(`${id} is already a case${m.cases.has(id) ? " of the open design" : " on the drive"}: a case once written is never rewritten; give the new case its own id`);
  }
  return { id, title, lines: out, text: [CASE_HEADER, ...out.map((l) => l.line)].join("\n") + "\n", problems, format: fmt.id };
}

/** The case as a case file (<id>.tncase), the drive's format: its meta, case_info, a case_line a row, the CSV kept whole, one revision. */
export function caseBytes(SQL, c, { by = "", at = null, file = "" } = {}) {
  if (c.problems.length) no(c.problems.join("\n"));
  const when = at || new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return newFileBytes(SQL, "case", c.id, (db) => {
    db.run("INSERT INTO meta VALUES (?, ?)", ["flown", "yes"]);
    db.run("INSERT INTO case_info VALUES (?, ?, ?, ?, ?, ?)", [c.id, null, c.title || c.id, null, null, `case, brought in from ${file || "a customer's CSV"}`]);
    for (const l of c.lines) {
      db.run("INSERT INTO case_line VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [l.ord, l.section, l.key, l.label, l.unit, l.value, l.lo, l.hi, l.level, l.note, l.node || null, l.line]);
    }
    db.run("INSERT INTO case_source VALUES (?, ?, ?)", [`${c.id}.csv`, "case", c.text]);
    db.run("INSERT INTO revision VALUES (?, ?, ?, ?)", [1, when, by, `brought in from ${file || "a customer's CSV"} (adcs-case/1)`]);
  }, { writtenBy: "TRI-NETRA" });
}

// ------------------------------------------------------------------ something close to what they need

function hdOf(m) { if (!m.hd) m.hd = readDesign(m.db); return m.hd; }
const COPIED = /^(relation|code|output|explain|assumptions|sources)\b/;

/** The design's nodes like this one (the same behaviour: a method, a stated value, ...), its own group first. */
export function similarNodes(m, id) {
  const hd = hdOf(m);
  const me = hd.nodes.get(id);
  if (!me) no(`no node ${id} in the open design`);
  return [...hd.nodes.values()].filter((n) => n.id !== id && n.behaviour === me.behaviour && n.behaviour !== "open" && n.behaviour !== "children")
    .sort((a, b) => Number(b.group === me.group) - Number(a.group === me.group) || (a.id < b.id ? -1 : 1)).map((n) => n.id);
}

/** What starting from a similar node copies: its method, ports, explanation, assumptions and sources; never who it is, its value, its
 *  belief record or its signatures (those are this node's own). [[key, value]], and its inputs as the design holds them. */
export function copyFields(m, from) {
  const n = hdOf(m).nodes.get(from);
  if (!n) no(`no node ${from} in the open design to start from`);
  return Object.entries(n.content).filter(([k, v]) => COPIED.test(k) && v !== null && v !== undefined && v !== "");
}
export function copyInputs(m, from) {
  const n = hdOf(m).nodes.get(from);
  if (!n) no(`no node ${from} in the open design to start from`);
  return n.inputs.map(([name, from_node, quantity, unit]) => ({ name, from_node, quantity: quantity || null, unit: unit || null }));
}

/** A template for a computed node: its method's frame from its ports (each input in its unit, its answer in its unit); the line that
 *  works the answer out is left for the engineer, and the checker says so until it is written. */
export function methodTemplate(doc, name = "relation") {
  const c = doc.content || {};
  const sym = str(c["output.symbol"]) || "answer";
  const u = (unitName) => (unitName && CAT.has(unitName) ? (() => { try { return codeUnit(CAT.get(unitName).sym, unitName); } catch (e) { return "UNIT"; } })() : "UNIT");
  const params = (doc.inputs || []).filter((i) => i.name).map((i) => `${i.name}: real[${u(i.unit)}]`);
  const reads = (doc.inputs || []).filter((i) => i.name).map((i) => i.name).join(", ") || "its inputs";
  return `## ${str(c["identity.question"]) || `How ${sym} is worked out`}\nfn ${str(name).toLowerCase().replace(/[^a-z0-9_]/g, "_") || "relation"}(${params.join(", ")}) -> ${sym}: real[${u(c["output.unit"])}]\n    ${sym} =    ## write how ${sym} is worked out from ${reads}\nend\n`;
}

// ------------------------------------------------------------------ a PDF, a picture, a datasheet, a script

const KEEP = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", csv: "text/csv", txt: "text/plain" };
const CODE = new Set(["m", "py", "jl", "r", "c", "h", "rs", "ipynb", "sce"]);

/** A file dropped beside the node: { name, mime, code } when the node keeps it, else refused by name. */
export function sourceFile(file, { cap = 512000 } = {}) {
  const name = str(file.name);
  const ext = (/\.([A-Za-z0-9]+)$/.exec(name) || [])[1];
  const e = ext ? ext.toLowerCase() : "";
  if (["xlsx", "xls", "ods"].includes(e)) no(`${name}: a spreadsheet file is read once a reader for it is vetted into the application; until then save it as CSV, or copy its cells and paste them`);
  if (!KEEP[e] && !CODE.has(e)) no(`${name}: a .${e || "(no extension)"} file is not one a node keeps beside it (a PDF, a picture, a CSV, or a script as text)`);
  if (file.size > cap) no(`${name} is ${Math.round(file.size / 1024)} KB, over the ${Math.round(cap / 1024)} KB a node's file holds for one picture or document: keep the page that matters, or a smaller picture`);
  return { name, mime: KEEP[e] || "text/plain", code: CODE.has(e) };
}
