// pcode.js -- TRI-NETRA pseudocode v2: units, parser, checker and interpreter (docs/PSEUDOCODE_V2.md).
// One implementation for the browser (the checker page, the node app) and for Node (tools/pcode.py).
// No dependencies. Every value is held in SI; a unit states a dimension, which the checker holds.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

export const VERSION = "trinetra-pcode/2";

// ------------------------------------------------------------------ units
// dimension vector: [L, M, T, I, Theta]
const D = (l = 0, m = 0, t = 0, i = 0, k = 0) => [l, m, t, i, k];
export const UNITS = {
  "1": [D(), 1],
  m: [D(1), 1], km: [D(1), 1e3], cm: [D(1), 1e-2], mm: [D(1), 1e-3], um: [D(1), 1e-6], AU: [D(1), 1.495978707e11],
  s: [D(0, 0, 1), 1], ms: [D(0, 0, 1), 1e-3], min: [D(0, 0, 1), 60], h: [D(0, 0, 1), 3600], day: [D(0, 0, 1), 86400],
  yr: [D(0, 0, 1), 365.25 * 86400],
  kg: [D(0, 1), 1], g: [D(0, 1), 1e-3],
  N: [D(1, 1, -2), 1], mN: [D(1, 1, -2), 1e-3], uN: [D(1, 1, -2), 1e-6],
  J: [D(2, 1, -2), 1], W: [D(2, 1, -3), 1], mW: [D(2, 1, -3), 1e-3],
  Pa: [D(-1, 1, -2), 1], kPa: [D(-1, 1, -2), 1e3],
  A: [D(0, 0, 0, 1), 1], mA: [D(0, 0, 0, 1), 1e-3], C: [D(0, 0, 1, 1), 1],
  V: [D(2, 1, -3, -1), 1], ohm: [D(2, 1, -3, -2), 1],
  T: [D(0, 1, -2, -1), 1], uT: [D(0, 1, -2, -1), 1e-6], nT: [D(0, 1, -2, -1), 1e-9],
  K: [D(0, 0, 0, 0, 1), 1],
  Hz: [D(0, 0, -1), 1], rpm: [D(0, 0, -1), 2 * Math.PI / 60],
  rad: [D(), 1], deg: [D(), Math.PI / 180], arcsec: [D(), Math.PI / 648000],
};
const DIM_NAMES = ["m", "kg", "s", "A", "K"];

export function dimText(d) {
  const up = [], dn = [];
  d.forEach((p, i) => { if (p > 0) up.push(DIM_NAMES[i] + (p !== 1 ? "^" + p : "")); if (p < 0) dn.push(DIM_NAMES[i] + (p !== -1 ? "^" + -p : "")); });
  if (!up.length && !dn.length) return "1";
  return (up.length ? up.join(" ") : "1") + (dn.length ? "/" + (dn.length > 1 ? `(${dn.join(" ")})` : dn[0]) : "");
}
const dimEq = (a, b) => a.every((x, i) => x === b[i]);
const dimAdd = (a, b, s = 1) => a.map((x, i) => x + s * b[i]);
const dimMul = (a, k) => a.map((x) => x * k);
const DIMLESS = D();

// ------------------------------------------------------------------ errors
export class PcodeError extends Error {
  constructor(msg, line, col, file) { super(msg); this.line = line; this.col = col; this.file = file; }
  where() { return `${this.file || "<input>"}:${this.line || 0}:${this.col || 0}`; }
}

// ------------------------------------------------------------------ lexer
const KEYWORDS = new Set(["module", "use", "const", "fn", "proc", "table", "record", "end", "let", "state", "if", "then", "elif", "else",
  "for", "in", "settle", "until", "and", "or", "not", "true", "false", "step", "linear"]);
const OPS = ["->", "..", "==", "!=", "<=", ">=", "+", "-", "*", "/", "^", "(", ")", "[", "]", ",", ":", "=", "<", ">", ".", "|"];

export function lex(src, file) {
  const toks = [];
  let i = 0, line = 1, col = 1, depth = 0;
  const push = (t, v, l, c, extra = {}) => toks.push({ t, v, line: l, col: c, file, ...extra });
  while (i < src.length) {
    const ch = src[i];
    if (ch === "#") {
      const doc = src[i + 1] === "#";
      let j = i; while (j < src.length && src[j] !== "\n") j++;
      if (doc) push("doc", src.slice(i + 2, j).trim(), line, col);
      col += j - i; i = j; continue;
    }
    if (ch === "\n") {
      if (depth === 0) push("nl", "\n", line, col);
      i++; line++; col = 1; continue;
    }
    if (ch === " " || ch === "\t" || ch === "\r") { i++; col++; continue; }
    if (ch === "\\" && src[i + 1] === "\n") { i += 2; line++; col = 1; continue; }   // line continuation
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] || ""))) {
      const m = /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/.exec(src.slice(i));
      if (src[i + m[0].length] === "." && src[i + m[0].length + 1] === "." && m[0].endsWith(".")) {
        const s = m[0].slice(0, -1); push("num", s, line, col, { isInt: !/[.eE]/.test(s) }); i += s.length; col += s.length; continue;
      }
      push("num", m[0], line, col, { isInt: !/[.eE]/.test(m[0]) }); i += m[0].length; col += m[0].length; continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(src.slice(i));
      push(KEYWORDS.has(m[0]) ? "kw" : "id", m[0], line, col); i += m[0].length; col += m[0].length; continue;
    }
    if (ch === '"') {
      let j = i + 1; while (j < src.length && src[j] !== '"' && src[j] !== "\n") j++;
      if (src[j] !== '"') throw new PcodeError("a string is not closed on its line", line, col, file);
      push("str", src.slice(i + 1, j), line, col); col += j + 1 - i; i = j + 1; continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new PcodeError(`a character the language does not use: ${JSON.stringify(ch)}`, line, col, file);
    if (op === "(" || op === "[") depth++;
    if (op === ")" || op === "]") depth = Math.max(0, depth - 1);
    push("op", op, line, col); i += op.length; col += op.length;
  }
  push("nl", "\n", line, col); push("eof", "", line, col);
  return toks;
}

// ------------------------------------------------------------------ parser
export function parse(src, file = "<input>") {
  const toks = lex(src, file);
  let p = 0;
  const peek = (k = 0) => toks[p + k];
  const err = (msg, t = peek()) => { throw new PcodeError(msg, t.line, t.col, file); };
  const is = (t, v) => peek().t === t && (v === undefined || peek().v === v);
  const eat = (t, v) => { if (!is(t, v)) err(`expected ${v || t}, found ${peek().v === "\n" ? "the end of the line" : JSON.stringify(peek().v)}`); return toks[p++]; };
  const opt = (t, v) => (is(t, v) ? toks[p++] : null);
  const skipNl = () => { while (is("nl")) p++; };
  const pos = (t) => ({ line: t.line, col: t.col, file });
  let docs = [];

  function unitText() {   // inside [ ... ]: rebuild the unit expression from its tokens
    eat("op", "[");
    const parts = [];
    while (!is("op", "]")) { if (is("eof") || is("nl")) err("a unit is not closed with ]"); parts.push(toks[p++].v); }
    eat("op", "]");
    return parts.join(" ").replace(/ \^ /g, "^").replace(/\^ - /g, "^-").replace(/ \/ /g, "/").replace(/ \* /g, " ");
  }
  function typ() {
    const t = peek();
    if (opt("id", "int")) return arrSuffix({ k: "int" });
    if (opt("id", "bool")) return arrSuffix({ k: "bool" });
    if (opt("id", "stream")) return arrSuffix({ k: "stream" });   // a random stream (the toolbox's)
    if (opt("id", "quat")) return arrSuffix({ k: "arr", n: 4, of: { k: "real", unit: "1" } });
    for (const [name, n, mat] of [["vec3", 3, false], ["mat3", 3, true], ["vec4", 4, false], ["vec2", 2, false]]) {
      if (opt("id", name)) {
        const u = is("op", "[") ? unitText() : "1";
        let ty = { k: "arr", n, of: { k: "real", unit: u } };
        if (mat) ty = { k: "arr", n, of: ty };
        return arrSuffix(ty);
      }
    }
    if (opt("id", "real")) return arrSuffix({ k: "real", unit: is("op", "[") ? unitText() : "1" });
    if (is("id")) return arrSuffix({ k: "rec", name: eat("id").v, pos: pos(t) });
    err("expected a type (real[unit], int, bool, vec3[unit], mat3[unit], quat, or a record)");
  }
  function arrSuffix(ty) {
    while (is("op", "[")) {
      eat("op", "[");
      // a named capacity: the length a whole-number const states (`const NR = 8`, `real[1][NR]`)
      if (is("id")) { const c = eat("id"); eat("op", "]"); ty = { k: "arr", n: 1, cap: c.v, capPos: pos(c), of: ty }; continue; }
      // a buffer: as long as the caller's array (`img: inout real[1][*]`, len(img) its length), the outermost
      if (is("op", "*")) { const s = eat("op", "*"); eat("op", "]"); ty = { k: "buf", of: ty, pos: pos(s) }; if (is("op", "[")) err("a buffer [*] is the outermost: real[1][3][*], not real[1][*][3]"); continue; }
      const n = eat("num"); eat("op", "]");
      if (!n.isInt || +n.v < 1) err("an array's length is a whole number from 1", n);
      ty = { k: "arr", n: +n.v, of: ty };
    }
    return ty;
  }
  function param() {
    const t = eat("id"); eat("op", ":");
    // an input handed by reference: `img: inout real[1][4096]` (the caller's variable is changed in place)
    let inout = false;
    if (is("id", "inout") && peek(1).t === "id") { p++; inout = true; }
    const ty = typ();
    let range = null;
    if (opt("kw", "in")) { const lo = expr(); eat("op", ".."); const hi = expr(); range = [lo, hi]; }
    return { name: t.v, type: ty, range, pos: pos(t), inout };
  }
  function outputs() {
    if (opt("op", "(")) {
      const outs = [param()];
      while (opt("op", ",")) outs.push(param());
      eat("op", ")"); return outs;
    }
    return [param()];
  }
  function block(stops) {
    const body = [];
    for (;;) {
      skipNl();
      if (is("eof")) err(`the block is not closed (expected ${stops.join(" or ")})`);
      if (is("doc")) { p++; continue; }
      if (is("kw") && stops.includes(peek().v)) return body;
      body.push(stmt());
    }
  }
  function endLine() { if (!is("eof")) eat("nl"); }
  function stmt() {
    const t = peek();
    if (opt("kw", "let")) {
      const names = [eat("id").v]; let ty = null;
      if (opt("op", ":")) ty = typ();
      while (opt("op", ",")) names.push(eat("id").v);
      eat("op", "="); const e = expr(); endLine();
      return { s: "let", names, type: ty, e, pos: pos(t) };
    }
    if (opt("kw", "state")) {
      const n = eat("id"); eat("op", ":"); const ty = typ(); eat("op", "="); const e = expr(); endLine();
      return { s: "state", name: n.v, type: ty, e, pos: pos(t) };
    }
    if (opt("kw", "if")) {
      const arms = []; let c = expr(); endLine();
      let body = block(["elif", "else", "end"]); arms.push({ c, body });
      let els = null;
      for (;;) {
        if (opt("kw", "elif")) { c = expr(); endLine(); body = block(["elif", "else", "end"]); arms.push({ c, body }); continue; }
        if (opt("kw", "else")) { endLine(); els = block(["end"]); }
        eat("kw", "end"); endLine(); break;
      }
      return { s: "if", arms, els, pos: pos(t) };
    }
    if (opt("kw", "for")) {
      const v = eat("id"); eat("kw", "in"); const a = expr(); eat("op", ".."); const b = expr(); endLine();
      const body = block(["end"]); eat("kw", "end"); endLine();
      return { s: "for", v: v.v, a, b, body, pos: pos(t) };
    }
    if (opt("kw", "settle")) {
      eat("id", "max"); const n = expr(); eat("kw", "until"); const c = expr(); endLine();
      const body = block(["else", "end"]); let els = null;
      if (opt("kw", "else")) { endLine(); els = block(["end"]); }
      eat("kw", "end"); endLine();
      return { s: "settle", n, c, body, els, pos: pos(t) };
    }
    // assignment: target[, target] = expr
    const targets = [lvalue()];
    while (opt("op", ",")) targets.push(lvalue());
    eat("op", "="); const e = expr(); endLine();
    return { s: "set", targets, e, pos: pos(t) };
  }
  function lvalue() {
    const t = eat("id"); let lv = { e: "var", name: t.v, pos: pos(t) };
    for (;;) {
      if (is("op", "[")) { const b = eat("op", "["); const i = expr(); eat("op", "]"); lv = { e: "index", a: lv, i, pos: pos(b) }; continue; }
      if (is("op", ".")) { const b = eat("op", "."); const f = eat("id"); lv = { e: "field", a: lv, f: f.v, pos: pos(b) }; continue; }
      return lv;
    }
  }
  // expressions, lowest precedence first
  function expr() {
    if (is("kw", "if")) {
      const t = eat("kw", "if"); const c = expr(); eat("kw", "then"); const a = expr(); eat("kw", "else"); const b = expr();
      return { e: "ifx", c, a, b, pos: pos(t) };
    }
    return orx();
  }
  function bin(next, ops) {
    return function f() {
      let a = next();
      for (;;) {
        const t = peek();
        const op = ops.find((o) => (t.t === "op" || t.t === "kw") && t.v === o);
        if (!op) return a;
        p++; const b = next(); a = { e: "bin", op, a, b, pos: pos(t) };
      }
    };
  }
  function notx() { if (is("kw", "not")) { const t = eat("kw", "not"); return { e: "un", op: "not", a: notx(), pos: pos(t) }; } return cmpx(); }
  function cmpx() {
    const a = addx(); const t = peek();
    const op = ["==", "!=", "<", "<=", ">", ">="].find((o) => t.t === "op" && t.v === o);
    if (!op) return a;
    p++; const b = addx();
    if (["==", "!=", "<", "<=", ">", ">="].some((o) => is("op", o))) err("comparisons do not chain: write (a < b) and (b < c)");
    return { e: "bin", op, a, b, pos: pos(t) };
  }
  const mulx = bin(unx, ["*", "/"]);
  const addx = bin(mulx, ["+", "-"]);
  const andx = bin(notx, ["and"]);
  const orx = bin(andx, ["or"]);
  function unx() {
    if (is("op", "-")) { const t = eat("op", "-"); return { e: "un", op: "-", a: unx(), pos: pos(t) }; }
    if (is("op", "+")) { eat("op", "+"); return unx(); }
    return powx();
  }
  function powx() {
    const a = postfix();
    if (is("op", "^")) { const t = eat("op", "^"); const b = unx(); return { e: "bin", op: "^", a, b, pos: pos(t) }; }
    return a;
  }
  function postfix() {
    let a = atom();
    for (;;) {
      if (is("op", "(") && (a.e === "var" || a.e === "qual")) {
        const t = eat("op", "("); const args = [];
        if (!is("op", ")")) { args.push(expr()); while (opt("op", ",")) args.push(expr()); }
        eat("op", ")"); a = { e: "call", f: a.e === "var" ? a.name : a.mod + "." + a.name, args, pos: pos(t) }; continue;
      }
      if (is("op", "[")) { const t = eat("op", "["); const i = expr(); eat("op", "]"); a = { e: "index", a, i, pos: pos(t) }; continue; }
      if (is("op", ".") && peek(1).t === "id") {
        const t = eat("op", "."); const f = eat("id");
        if (a.e === "var" && is("op", "(")) { a = { e: "qual", mod: a.name, name: f.v, pos: pos(t) }; continue; }
        a = { e: "field", a, f: f.v, pos: pos(t) }; continue;
      }
      return a;
    }
  }
  function atom() {
    const t = peek();
    if (is("num")) {
      p++; let unit = null;
      if (is("op", "[") && !(peek(1).t === "num" && peek(2).t === "op" && peek(2).v === "]")) unit = unitText();
      return { e: "num", v: +t.v, isInt: t.isInt && unit === null, unit, text: t.v, pos: pos(t) };
    }
    if (opt("kw", "true")) return { e: "bool", v: true, pos: pos(t) };
    if (is("str")) { p++; return { e: "str", v: t.v, pos: pos(t) }; }   // a name in quotes: a stream's (stream(seed, "gyro"))
    if (opt("kw", "false")) return { e: "bool", v: false, pos: pos(t) };
    if (is("id")) { p++; return { e: "var", name: t.v, pos: pos(t) }; }
    if (opt("op", "(")) { const e = expr(); eat("op", ")"); return e; }
    if (opt("op", "|")) { const e = expr(); eat("op", "|"); return { e: "call", f: "abs", args: [e], pos: pos(t), bars: true }; }
    if (opt("op", "[")) {
      const items = [];
      if (!is("op", "]")) { items.push(expr()); while (opt("op", ",")) items.push(expr()); }
      eat("op", "]");
      let unit = null;
      if (is("op", "[") && !(peek(1).t === "num")) unit = unitText();
      return { e: "arr", items, unit, pos: pos(t) };
    }
    err(`expected a value, found ${t.v === "\n" ? "the end of the line" : JSON.stringify(t.v)}`);
  }

  // the rows of numbers of a table or a data table, up to its `end`
  function numRows() {
    const rows = [];
    for (;;) {
      skipNl(); if (is("doc")) { p++; continue; } if (opt("kw", "end")) break;
      const rt = peek(); const row = [];
      const num = () => { const neg = !!opt("op", "-"); const v = eat("num"); return (neg ? -1 : 1) * +v.v; };
      row.push(num()); while (opt("op", ",")) row.push(num());
      rows.push({ v: row, pos: pos(rt) }); endLine();
    }
    return rows;
  }

  // top level
  const prog = { file, module: null, uses: [], items: [] };
  for (;;) {
    skipNl();
    if (is("eof")) break;
    if (is("doc")) { docs.push(eat("doc").v); continue; }
    const t = peek();
    const doc = docs; docs = [];
    if (opt("kw", "module")) { prog.module = eat("id").v; endLine(); prog.doc = doc; continue; }
    if (opt("kw", "use")) { prog.uses.push(eat("id").v); endLine(); continue; }
    if (opt("kw", "const")) {
      const n = eat("id"); eat("op", "="); const e = expr(); endLine();
      prog.items.push({ kind: "const", name: n.v, e, doc, pos: pos(t) }); continue;
    }
    if (is("kw", "fn") || is("kw", "proc")) {
      const kind = toks[p++].v; const n = eat("id"); eat("op", "(");
      const params = [];
      if (!is("op", ")")) { params.push(param()); while (opt("op", ",")) params.push(param()); }
      eat("op", ")"); eat("op", "->"); const outs = outputs(); endLine();
      const body = block(["end"]); eat("kw", "end"); endLine();
      prog.items.push({ kind, name: n.v, params, outs, body, doc, pos: pos(t) }); continue;
    }
    if (opt("kw", "record")) {
      const n = eat("id"); endLine(); const fields = [];
      for (;;) { skipNl(); if (is("doc")) { p++; continue; } if (opt("kw", "end")) break; fields.push(param()); endLine(); }
      endLine(); prog.items.push({ kind: "record", name: n.v, fields, doc, pos: pos(t) }); continue;
    }
    if (opt("kw", "table")) {
      const n = eat("id"); eat("op", "("); const key = param(); eat("op", ")"); eat("op", "->"); const outs = outputs();
      let mode = "linear"; if (opt("kw", "step")) mode = "step"; else if (opt("kw", "linear")) mode = "linear";
      endLine(); const rows = numRows();
      endLine(); prog.items.push({ kind: "table", name: n.v, key, outs, mode, rows, doc, pos: pos(t) }); continue;
    }
    // a choice: `choice Kind = rw, fmr, cmg`, its options numbered from 0 in the translations
    if (is("id", "choice") && peek(1).t === "id") {
      p++; const n = eat("id"); eat("op", "=");
      const options = []; const o = eat("id"); options.push({ name: o.v, pos: pos(o) });
      while (opt("op", ",")) { const x = eat("id"); options.push({ name: x.v, pos: pos(x) }); }
      endLine(); prog.items.push({ kind: "choice", name: n.v, options, doc, pos: pos(t) }); continue;
    }
    // a data table (the design writes its values): `data NAME: real[unit][C][R]`, then its values row by row
    if (is("id", "data") && peek(1).t === "id") {
      p++; const n = eat("id"); eat("op", ":"); const type = typ(); endLine();
      const rows = numRows();
      endLine(); prog.items.push({ kind: "data", name: n.v, type, rows, doc, pos: pos(t) }); continue;
    }
    err("expected module, use, const, data, choice, fn, proc, record or table at the top level");
  }
  return prog;
}

// ------------------------------------------------------------------ types
export const T_INT = { k: "int" }, T_BOOL = { k: "bool" };
export const tReal = (dim) => ({ k: "real", dim });
export function typeText(t) {
  if (!t) return "?";
  switch (t.k) {
    case "int": return "int"; case "bool": return "bool"; case "stream": return "stream"; case "str": return "a name";
    case "real": return `real[${dimText(t.dim)}]`;
    case "arr": return `${typeText(t.of)}[${t.n}]`;
    case "buf": return `${typeText(t.of)}[*]`;
    case "rec": case "choice": return t.name;
    case "tuple": return `(${t.items.map(typeText).join(", ")})`;
    default: return t.k;
  }
}
// a type as it was written: real[kg m^2], vec3[m/s], int[7]
export function declText(t) {
  if (!t) return "?";
  switch (t.k) {
    case "real": return `real[${t.unit || "1"}]`;
    case "arr": return `${declText(t.of)}[${t.cap || t.n}]`;
    case "buf": return `${declText(t.of)}[*]`;
    case "rec": return t.name;
    default: return t.k;
  }
}
function typeEq(a, b) {
  if (a.k !== b.k) return false;
  if (a.k === "real") return dimEq(a.dim, b.dim);
  if (a.k === "arr") return a.n === b.n && typeEq(a.of, b.of);
  if (a.k === "buf") return typeEq(a.of, b.of);
  if (a.k === "rec" || a.k === "choice") return a.name === b.name;
  return true;
}
export function unitOf(text, pos = {}) {
  // "kg m^2/s", "1/s", "m/s^2"
  let dim = DIMLESS, scale = 1;
  if (/\(/.test(text) && !/^[^/]*\/\s*\([^()]*\)\s*$/.test(text)) throw new PcodeError(`parentheses in a unit group its denominator only: [kg/(m s)], not [${text}]`, pos.line, pos.col, pos.file);
  const [num, den, extra] = text.replace(/[()]/g, " ").split("/");
  if (extra !== undefined) throw new PcodeError(`a unit has at most one /: [${text}]`, pos.line, pos.col, pos.file);
  for (const [part, sign] of [[num, 1], [den || "", -1]]) {
    for (const f of part.trim().split(/\s+/).filter(Boolean)) {
      const m = /^([A-Za-z]+|1)(?:\^(-?[0-9]+))?$/.exec(f);
      if (!m) throw new PcodeError(`not a unit factor: ${f} in [${text}]`, pos.line, pos.col, pos.file);
      const u = UNITS[m[1]];
      if (!u) throw new PcodeError(`no unit ${m[1]} (the units: ${Object.keys(UNITS).join(", ")})`, pos.line, pos.col, pos.file);
      const k = sign * (m[2] ? +m[2] : 1);
      dim = dimAdd(dim, dimMul(u[0], k)); scale *= Math.pow(u[1], k);
    }
  }
  return { dim, scale };
}

// ------------------------------------------------------------------ checker
export const BUILTINS = new Set(["sqrt", "abs", "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "exp", "log", "log10", "log2", "erf", "min", "max", "clamp",
  "floor", "ceil", "round", "trunc", "sign", "fmod", "pow", "dot", "cross", "norm", "unit", "transpose", "real", "len", "hypot", "int", "div", "rem", "band", "bor", "bxor", "shl", "shr",
  "isnan", "isfinite", "sort", "argsort", "eig", "stream", "uniform", "normal", "normal3"]);
// the language's constants: pi, and the two values that are not finite (they fit any unit, as a bare 0 does)
export const CONSTS = { pi: Math.PI, inf: Infinity, nan: NaN };

// Check a set of parsed files together (they may call one another). Returns { program, errors }.
// program.fns / tables / records / consts by name; every expression node gets .ty
export function check(files) {
  const errors = [];
  const E = (msg, pos) => { errors.push(new PcodeError(msg, pos && pos.line, pos && pos.col, pos && pos.file)); };
  const prog = { fns: {}, tables: {}, records: {}, consts: {}, data: {}, choices: {}, modules: {}, order: [] };
  // 1 declarations
  for (const f of files) {
    const mod = f.module || "main";
    prog.modules[mod] = prog.modules[mod] || { name: mod, doc: f.doc || [], items: [], file: f.file };
    for (const it of f.items) {
      it.module = mod;
      const all = { ...prog.fns, ...prog.tables, ...prog.records, ...prog.consts, ...prog.data, ...prog.choices };
      if (all[it.name] || BUILTINS.has(it.name) || CONSTS[it.name] !== undefined) { E(`${it.name} is defined twice (or is a builtin)`, it.pos); continue; }
      ({ fn: prog.fns, proc: prog.fns, table: prog.tables, record: prog.records, const: prog.consts, data: prog.data, choice: prog.choices })[it.kind][it.name] = it;
      prog.modules[mod].items.push(it); prog.order.push(it);
    }
  }
  // 2 resolve types
  const resolve = (t, pos) => {
    if (!t) return t;
    if (t.k === "real" && t.unit !== undefined) { try { return { k: "real", dim: unitOf(t.unit, pos || t.pos || {}).dim, unit: t.unit }; } catch (e) { errors.push(e); return tReal(DIMLESS); } }
    if (t.k === "arr") {
      const r = { k: "arr", n: t.cap ? capacity(t) : t.n, of: resolve(t.of, pos) };
      if (r.of.k === "stream") E("a stream is not an array's element: a record or a state holds one", pos);
      return r;
    }
    if (t.k === "buf") {
      const r = { k: "buf", of: resolve(t.of, pos) };
      if (!(r.of.k === "real" || r.of.k === "int")) E("a buffer [*] holds numbers: real[unit][*] or int[*]", t.pos || pos);
      return r;
    }
    if (t.k === "rec" && prog.choices[t.name]) return { k: "choice", name: t.name };
    if (t.k === "rec" && !prog.records[t.name]) { E(`no record ${t.name}`, t.pos || pos); }
    return t;
  };
  // a buffer is as long as the caller's array: only an inout input of a fn or proc is one
  const NOT_BUF = "a buffer [*] is an inout input of a fn (not a proc), its length the caller's";
  // a named capacity's length: a const that is a whole-number literal from 1
  function capacity(t) {
    const c = prog.consts[t.cap];
    if (c && c.e.e === "num" && c.e.isInt && c.e.v >= 1) return c.e.v;
    E(`${t.cap}: an array's length is a whole number from 1, or a const that is one (const ${t.cap} = 8)`, t.capPos);
    return 1;
  }
  for (const c of Object.values(prog.choices)) {
    const seen = new Set();
    for (const o of c.options) { if (seen.has(o.name)) E(`choice ${c.name}: ${o.name} is named twice`, o.pos); seen.add(o.name); }
  }
  for (const r of Object.values(prog.records)) for (const f of r.fields) {
    f.ty = resolve(f.type, f.pos);
    if (f.inout) E(`record ${r.name}: ${f.name}: only an input of a fn or proc is inout`, f.pos);
    if (f.ty.k === "buf") E(`record ${r.name}: ${f.name}: ${NOT_BUF}`, f.pos);
  }
  for (const it of prog.order) {
    if (it.kind === "fn" || it.kind === "proc") {
      for (const p of it.params) {
        p.ty = resolve(p.type, p.pos);
        if (p.inout && !(p.ty.k === "arr" || p.ty.k === "buf" || p.ty.k === "rec" || p.ty.k === "stream")) E(`${it.name}: ${p.name}: an inout input is an array, a record or a stream (a number is copied, not shared)`, p.pos);
        if (p.ty.k === "buf" && (!p.inout || it.kind === "proc")) E(`${it.name}: ${p.name}: ${NOT_BUF}`, p.pos);
      }
      for (const o of it.outs) {
        o.ty = resolve(o.type, o.pos);
        if (o.inout) E(`${it.name}: ${o.name}: only an input of a fn or proc is inout`, o.pos);
        if (o.ty.k === "buf") E(`${it.name}: ${o.name}: ${NOT_BUF}`, o.pos);
      }
      const names = [...it.params, ...it.outs].map((x) => x.name);
      const dup = names.find((n, i) => names.indexOf(n) !== i);
      if (dup) E(`${it.name}: ${dup} is named twice among the inputs and outputs`, it.pos);
    }
    if (it.kind === "table") {
      if (it.key.inout || it.outs.some((o) => o.inout)) E(`table ${it.name}: only an input of a fn or proc is inout`, it.pos);
      it.key.ty = resolve(it.key.type, it.key.pos);
      for (const o of it.outs) { o.ty = resolve(o.type, o.pos); if (o.ty.k !== "real") E(`table ${it.name}: every column is real`, o.pos); }
      if (it.key.ty.k !== "real") E(`table ${it.name}: the key is real`, it.key.pos);
      else if (!dimEq(it.key.ty.dim, it.outs[0].ty.dim)) E(`table ${it.name}: the first column is the key, so it has the key's dimension`, it.outs[0].pos);
      it.si = [];
      const scales = it.outs.map((o) => unitOf(o.type.unit, o.pos).scale);
      it.rows.forEach((r, ri) => {
        if (r.v.length !== it.outs.length) E(`table ${it.name}: the row has ${r.v.length} values, the table ${it.outs.length} columns`, r.pos);
        it.si.push(r.v.map((x, i) => x * (scales[i] || 1)));
        if (ri > 0 && !(r.v[0] > it.rows[ri - 1].v[0])) E(`table ${it.name}: keys rise strictly from row to row`, r.pos);
      });
      if (it.rows.length < (it.mode === "linear" ? 2 : 1)) E(`table ${it.name}: too few rows`, it.pos);
    }
    if (it.kind === "data") checkData(it);
  }
  // a data table: a 1-D or 2-D array of reals or ints, its values row by row (the outer index first), in SI
  function checkData(it) {
    it.ty = resolve(it.type, it.pos);
    const dims = []; let el = it.ty;
    while (el.k === "arr") { dims.push(el.n); el = el.of; }
    it.value = null;
    if (!(dims.length === 1 || dims.length === 2) || !(el.k === "real" || el.k === "int")) {
      E(`data ${it.name}: a data table is a 1-D or 2-D array of reals or ints`, it.pos); return;
    }
    const flat = [];
    for (const r of it.rows) for (const x of r.v) flat.push(x);
    const want = dims.length === 1 ? dims[0] : dims[0] * dims[1];
    if (flat.length !== want) { E(`data ${it.name}: ${flat.length} values, the type holds ${want}`, it.pos); return; }
    if (el.k === "int" && !flat.every((x) => Number.isInteger(x))) { E(`data ${it.name}: an int table holds whole numbers`, it.pos); return; }
    let scale = 1;
    if (el.k === "real") { let d = it.type; while (d.k === "arr") d = d.of; try { scale = unitOf(d.unit, it.pos).scale; } catch (er) { scale = 1; } }
    const si = el.k === "real" ? flat.map((x) => x * scale) : flat;
    it.value = dims.length === 1 ? si : Array.from({ length: dims[0] }, (_, i) => si.slice(i * dims[1], (i + 1) * dims[1]));
  }
  // 3 bodies
  const scopeStack = [];
  const lookupVar = (name) => { for (let i = scopeStack.length - 1; i >= 0; i--) if (scopeStack[i].has(name)) return scopeStack[i].get(name); return null; };
  let cur = null;

  const numType = (t) => t && (t.k === "real" || t.k === "int");
  const scalarDim = (t) => (t.k === "int" ? DIMLESS : t.dim);
  const elem = (t) => { while (t.k === "arr" || t.k === "buf") t = t.of; return t; };
  const isZero = (e) => (e.e === "num" && e.v === 0 && !e.unit) || (e.e === "arr" && e.items.every(isZero)) || (e.e === "un" && e.op === "-" && isZero(e.a));
  // inf, -inf or nan: like a bare 0, it takes the unit of what it meets
  const isNonFinite = (e) => (e.e === "var" && e.kind === "builtin_const" && e.name !== "pi") || (e.e === "un" && e.op === "-" && isNonFinite(e.a));
  const isAny = (e) => isZero(e) || isNonFinite(e);
  // can a value of type `got` (from expression e) go where `want` is wanted?
  const fits = (want, got, e) => {
    if (typeEq(want, got)) return true;
    if (want.k === "buf") return got.k === "arr" && typeEq(want.of, got.of);     // a sized array where a buffer is wanted
    if (e && isAny(e) && shapeEq(want, got)) return true;           // a bare 0 (or array of them), inf or nan takes any dimension
    if (e && e.e === "num" && e.v === 0 && !e.unit && (want.k === "arr" || want.k === "rec")) { e.fill = want; return true; }   // 0 fills an array
    if (e && e.e === "arr" && !e.unit && want.k === "arr" && got.k === "arr" && want.n === got.n &&
        e.items.every((x) => fits(want.of, x.ty, x))) { e.ty = want; return true; }   // a literal takes the element type it is given to
    if (want.k === "real" && got.k === "int" && dimEq(want.dim, DIMLESS)) return true;
    if (want.k === "real" && got.k === "real" && e && e.e === "num" && !e.unit && dimEq(want.dim, DIMLESS)) return true;
    return false;
  };
  const shapeEq = (a, b) => {
    if (a.k === "arr" || b.k === "arr") return a.k === b.k && a.n === b.n && shapeEq(a.of, b.of);
    return numType(a) && numType(b);
  };
  function unify(a, b, ea, eb, op, pos) {   // for + - and comparisons: same dimension (a bare 0 adopts the other)
    if (isAny(ea) && shapeEq(a, b)) return b;
    if (isAny(eb) && shapeEq(a, b)) return a;
    if (a.k === "arr" || b.k === "arr") {
      if (!(a.k === "arr" && b.k === "arr" && a.n === b.n)) { E(`${op}: ${typeText(a)} and ${typeText(b)} differ in shape`, pos); return a; }
      return { k: "arr", n: a.n, of: unify(a.of, b.of, { e: "x" }, { e: "x" }, op, pos) };
    }
    if (a.k === "int" && b.k === "int") return T_INT;
    if (!numType(a) || !numType(b)) { E(`${op} needs numbers, not ${typeText(a)} and ${typeText(b)}`, pos); return tReal(DIMLESS); }
    const da = scalarDim(a), db = scalarDim(b);
    if (!dimEq(da, db)) E(`${op}: the units differ, [${dimText(da)}] and [${dimText(db)}]`, pos);
    return tReal(da);
  }

  function ty(e) { const t = tyInner(e); e.ty = t; return t; }
  function tyInner(e) {
    switch (e.e) {
      case "num": {
        if (e.unit !== null) { try { const u = unitOf(e.unit, e.pos); e.si = e.v * u.scale; return tReal(u.dim); } catch (er) { errors.push(er); return tReal(DIMLESS); } }
        e.si = e.v;
        return e.isInt ? T_INT : tReal(DIMLESS);
      }
      case "bool": return T_BOOL;
      case "str":
        if (!e.okStr) E("a name in quotes is a stream's only: stream(seed, \"gyro\")", e.pos);
        return { k: "str" };
      case "var": {
        const v = lookupVar(e.name);
        if (v) { e.kind = v.kind; return v.ty; }
        if (prog.consts[e.name]) { e.kind = "const"; return prog.consts[e.name].ty || tReal(DIMLESS); }
        if (prog.data[e.name]) { e.kind = "data"; return prog.data[e.name].ty || tReal(DIMLESS); }
        if (CONSTS[e.name] !== undefined) { e.kind = "builtin_const"; return tReal(DIMLESS); }
        E(`${e.name} is not defined here (a let declares a name)`, e.pos); return tReal(DIMLESS);
      }
      case "arr": {
        if (!e.items.length) { E("an empty array", e.pos); return tReal(DIMLESS); }
        const ts = e.items.map(ty);
        let base = ts.find((t, i) => !isAny(e.items[i])) || ts[0];
        if (e.unit) {
          let u; try { u = unitOf(e.unit, e.pos); } catch (er) { errors.push(er); u = { dim: DIMLESS, scale: 1 }; }
          e.scale = u.scale;
          if (ts.some((t) => !numType(t))) E("a unit after an array applies to numbers", e.pos);
          if (ts.some((t, i) => !isZero(e.items[i]) && !(t.k === "int" || (t.k === "real" && dimEq(t.dim, DIMLESS)))))
            E("an array with a unit holds plain numbers: [1, 2, 3] [m]", e.pos);
          return { k: "arr", n: e.items.length, of: tReal(u.dim) };
        }
        // items agree in shape and dimension; an int (or int array) sits beside plain reals
        const compat = (a, b) => (a.k === "arr" || b.k === "arr")
          ? a.k === b.k && a.n === b.n && compat(a.of, b.of)
          : typeEq(a, b) || (numType(a) && numType(b) && dimEq(scalarDim(a), scalarDim(b)));
        const realOf = (t) => (t.k === "arr" ? { k: "arr", n: t.n, of: realOf(t.of) } : t.k === "int" ? tReal(DIMLESS) : t);
        ts.forEach((t, i) => {
          if (!isAny(e.items[i]) && !compat(t, base)) E(`array items differ: ${typeText(base)} and ${typeText(t)}`, e.items[i].pos);
        });
        const allInt = (t) => (t.k === "arr" ? allInt(t.of) : t.k === "int");
        if (!ts.every(allInt)) {     // not every item whole: the array is real
          base = realOf(base);
          e.items.forEach((x) => { if (x.e === "arr" && allInt(x.ty)) x.ty = realOf(x.ty); });
        }
        return { k: "arr", n: e.items.length, of: base };
      }
      case "index": {
        const a = ty(e.a), i = ty(e.i);
        if (i.k !== "int") E(`an index is an int, not ${typeText(i)}`, e.pos);
        if (a.k === "buf") { if (e.i.e === "num" && e.i.v < 0) E(`index ${e.i.v} is below 0`, e.pos); return a.of; }
        if (a.k !== "arr") { E(`${typeText(a)} cannot be indexed`, e.pos); return tReal(DIMLESS); }
        if (e.i.e === "num" && (e.i.v < 0 || e.i.v >= a.n)) E(`index ${e.i.v} is outside 0..${a.n - 1}`, e.pos);
        return a.of;
      }
      case "field": {
        // Kind.fmr: an option of a choice (a name no variable here has)
        if (e.a.e === "var" && !lookupVar(e.a.name) && prog.choices[e.a.name]) {
          const c = prog.choices[e.a.name], i = c.options.findIndex((o) => o.name === e.f);
          if (i < 0) E(`${c.name} has no option ${e.f} (its options: ${c.options.map((o) => o.name).join(", ")})`, e.pos);
          e.choice = { name: c.name, i: Math.max(i, 0) };
          return { k: "choice", name: c.name };
        }
        const a = ty(e.a);
        if (a.k !== "rec") { E(`${typeText(a)} has no fields`, e.pos); return tReal(DIMLESS); }
        const f = prog.records[a.name] && prog.records[a.name].fields.find((x) => x.name === e.f);
        if (!f) { E(`${a.name} has no field ${e.f}`, e.pos); return tReal(DIMLESS); }
        return f.ty;
      }
      case "un": {
        const a = ty(e.a);
        if (e.op === "not") { if (a.k !== "bool") E(`not needs a bool, not ${typeText(a)}`, e.pos); return T_BOOL; }
        if (!(numType(a) || (a.k === "arr" && numType(elem(a))))) E(`- needs a number or an array of them, not ${typeText(a)}`, e.pos);
        return a;
      }
      case "ifx": {
        const c = ty(e.c), a = ty(e.a), b = ty(e.b);
        if (c.k !== "bool") E(`if needs a bool, not ${typeText(c)}`, e.pos);
        if (a.k === "bool" || b.k === "bool") { if (!(a.k === "bool" && b.k === "bool")) E("if: both branches are bools or neither is", e.pos); return T_BOOL; }
        if (a.k === "rec" || b.k === "rec" || a.k === "choice" || b.k === "choice" || a.k === "stream" || b.k === "stream") { if (!typeEq(a, b)) E("if: the branches differ", e.pos); return a; }
        const t = unify(a, b, e.a, e.b, "if", e.pos);
        return t.k === "int" ? T_INT : t;
      }
      case "bin": return binTy(e);
      case "call": return callTy(e);
      default: E(`cannot use ${e.e} here`, e.pos); return tReal(DIMLESS);
    }
  }
  function binTy(e) {
    const op = e.op;
    if (op === "and" || op === "or") {
      const a = ty(e.a), b = ty(e.b);
      if (a.k !== "bool" || b.k !== "bool") E(`${op} needs bools, not ${typeText(a)} and ${typeText(b)}`, e.pos);
      return T_BOOL;
    }
    if (op === "^") {
      const a = ty(e.a); const b = ty(e.b);
      if (!numType(a)) { E(`^ needs a number, not ${typeText(a)}`, e.pos); return a; }
      const k = constInt(e.b);
      if (k === null) {
        E("the power after ^ is a whole-number literal (x^2, x^-3); for any other power write pow(x, y)", e.pos);
        return a;
      }
      e.k = k;
      if (k === 0) return a.k === "int" ? T_INT : tReal(DIMLESS);
      if (a.k === "int") return k > 0 ? T_INT : tReal(DIMLESS);
      return tReal(dimMul(a.dim, k));
    }
    const a = ty(e.a), b = ty(e.b);
    if (["==", "!=", "<", "<=", ">", ">="].includes(op)) {
      if (a.k === "bool" && b.k === "bool" && (op === "==" || op === "!=")) return T_BOOL;
      if (a.k === "choice" || b.k === "choice") {
        if (!((op === "==" || op === "!=") && typeEq(a, b))) E(`${op}: a choice is compared with == or != to an option of its own, not ${typeText(a)} and ${typeText(b)}`, e.pos);
        return T_BOOL;
      }
      if (a.k === "arr" || b.k === "arr") E(`${op} compares numbers, not arrays`, e.pos);
      else unify(a, b, e.a, e.b, op, e.pos);
      return T_BOOL;
    }
    if (op === "+" || op === "-") {
      const t = unify(a, b, e.a, e.b, op, e.pos);
      e.shape = t.k === "arr" ? (t.of.k === "arr" ? "mat" : "vec") : "scalar";
      return t;
    }
    // * and /
    if (a.k === "arr" && b.k === "arr") {
      if (op === "/") { E("/ between arrays: divide by a number, or solve", e.pos); return a; }
      if (a.of.k === "arr" && b.of.k === "arr") {          // matrix x matrix
        if (a.of.n !== b.n) E(`matrix product: ${a.n}x${a.of.n} times ${b.n}x${b.of.n}`, e.pos);
        e.shape = "mm"; return { k: "arr", n: a.n, of: { k: "arr", n: b.of.n, of: tReal(dimAdd(elem(a).dim, elem(b).dim)) } };
      }
      if (a.of.k === "arr" && b.of.k !== "arr") {          // matrix x vector
        if (a.of.n !== b.n) E(`matrix times vector: ${a.n}x${a.of.n} times ${b.n}`, e.pos);
        e.shape = "mv"; return { k: "arr", n: a.n, of: tReal(dimAdd(elem(a).dim, scalarDim(elem(b)))) };
      }
      E("vector * vector: write dot(a, b), cross(a, b), or index them", e.pos); return a;
    }
    if (a.k === "arr" || b.k === "arr") {
      const [arr, sc, scE] = a.k === "arr" ? [a, b, e.b] : [b, a, e.a];
      if (!numType(sc)) { E(`${op}: ${typeText(sc)} does not scale an array`, e.pos); return arr; }
      if (op === "/" && b.k === "arr") { E("a number divided by an array", e.pos); return arr; }
      e.shape = arr.of.k === "arr" ? "ms" : "vs"; e.arrLeft = a.k === "arr";
      void scE;
      const sd = scalarDim(sc);
      const scaleEl = (t) => (t.k === "arr" ? { k: "arr", n: t.n, of: scaleEl(t.of) } : tReal(dimAdd(scalarDim(t), sd, op === "/" ? -1 : 1)));
      return scaleEl(arr);
    }
    if (!numType(a) || !numType(b)) { E(`${op} needs numbers, not ${typeText(a)} and ${typeText(b)}`, e.pos); return tReal(DIMLESS); }
    e.shape = "scalar";
    if (op === "*" && a.k === "int" && b.k === "int") return T_INT;
    return tReal(dimAdd(scalarDim(a), scalarDim(b), op === "/" ? -1 : 1));
  }
  function constInt(e) {
    if (e.e === "num" && e.isInt) return e.v;
    if (e.e === "un" && e.op === "-" && e.a.e === "num" && e.a.isInt) return -e.a.v;
    return null;
  }
  function want(e, t, what) {
    const got = ty(e);
    if (!fits(t, got, e)) E(`${what}: wants ${typeText(t)}, gets ${typeText(got)}`, e.pos);
    return got;
  }
  function callTy(e) {
    const name = e.f.includes(".") ? e.f.split(".")[1] : e.f;
    if (e.f.includes(".") && !prog.modules[e.f.split(".")[0]]) E(`no module ${e.f.split(".")[0]}`, e.pos);
    const args = e.args;
    if (name === "stream" && args[1] && args[1].e === "str") args[1].okStr = true;
    if (BUILTINS.has(name) && !e.f.includes(".")) { e.builtin = true; return builtinTy(e, name, args); }
    const fn = prog.fns[name], tab = prog.tables[name];
    if (fn) {
      e.target = fn;
      if (fn.kind === "proc") E(`${name} is a proc (it keeps state): call it from a proc, as a statement-level let with its state`, e.pos);
      if (args.length !== fn.params.length) E(`${name} takes ${fn.params.length} inputs (${fn.params.map((p) => p.name).join(", ")}), given ${args.length}`, e.pos);
      args.forEach((a, i) => fn.params[i] && want(a, fn.params[i].ty, `${name}: input ${fn.params[i].name}`));
      if (fn.params.some((p) => p.inout)) inoutCall(e, name, fn.params.map((p, i) => (p.inout ? [i, p.name] : null)).filter(Boolean), args);
      return fn.outs.length === 1 ? fn.outs[0].ty : { k: "tuple", items: fn.outs.map((o) => o.ty) };
    }
    if (tab) {
      e.target = tab; e.table = true;
      if (args.length !== 1) E(`table ${name} takes one key`, e.pos);
      else want(args[0], tab.key.ty, `table ${name}: key`);
      return tab.outs.length === 1 ? tab.outs[0].ty : { k: "tuple", items: tab.outs.map((o) => o.ty) };
    }
    if (prog.records[name]) {
      if (args.length) E(`${name}() makes a record with every field zero; it takes no inputs`, e.pos);
      e.record = name; return { k: "rec", name };
    }
    E(`no function ${e.f}`, e.pos); args.forEach(ty); return tReal(DIMLESS);
  }
  // a call that changes its inout inputs: the whole right side of a let or an assignment, each inout input a
  // variable the caller may change, named by no other input (so a translation may hand it over by reference)
  function inoutCall(e, name, ix, args) {   // ix: [input's place, its name] of each inout input
    e.inout = true; e.inoutArgs = ix.map((x) => x[0]);
    if (!e.top) E(`${name} changes its inout input: call it as the whole right side of a let or an assignment`, e.pos);
    ix.forEach(([i, pname]) => {
      const a = args[i];
      if (!a) return;
      const v = a.e === "var" ? lookupVar(a.name) : null;
      if (!v || !["local", "output", "state", "inout"].includes(v.kind)) {
        E(`${name}: input ${pname} is inout: pass it a variable (a let, an output, a state or an inout input)`, a.pos); return;
      }
      if (args.some((b, j) => j !== i && mentions(b, a.name))) E(`${name}: ${a.name} is passed as inout, so no other input may name it`, a.pos);
    });
  }
  // an output handed to a call as an inout input is set by it (as one set element by element is)
  const inoutTouched = (e) => e.inoutArgs.forEach((i) => { if (e.args[i] && e.args[i].e === "var") touched.add(e.args[i].name); });
  const mentions = (x, n) => !!x && typeof x === "object" && ((x.e === "var" && x.name === n) ||
    ["a", "b", "c", "i"].some((k) => mentions(x[k], n)) || (x.items || []).some((y) => mentions(y, n)) || (x.args || []).some((y) => mentions(y, n)));
  function builtinTy(e, name, args) {
    const n = (k) => { if (args.length !== k) E(`${name} takes ${k} input(s), given ${args.length}`, e.pos); };
    const ts = args.map(ty);
    const sc = (t, i) => { if (!t || !numType(t)) { E(`${name}: input ${i + 1} is a number, not ${typeText(t)}`, e.pos); return DIMLESS; } return scalarDim(t); };
    const dl = (t, i) => { const d = sc(t, i); if (!dimEq(d, DIMLESS)) E(`${name} takes a plain number (an angle in rad is one), not [${dimText(d)}]`, e.pos); };
    const vec = (t, i) => { if (!t || t.k !== "arr" || t.of.k === "arr" || !numType(t.of)) { E(`${name}: input ${i + 1} is a vector, not ${typeText(t)}`, e.pos); return { n: 3, dim: DIMLESS }; } return { n: t.n, dim: scalarDim(t.of) }; };
    switch (name) {
      case "sqrt": { n(1); const d = sc(ts[0], 0); if (d.some((x) => x % 2)) E(`sqrt of [${dimText(d)}] has no unit`, e.pos); return tReal(dimMul(d, 0.5)); }
      case "abs": case "floor": case "ceil": case "round": case "trunc": { n(1); if (ts[0] && ts[0].k === "int") return T_INT; return tReal(sc(ts[0], 0)); }
      case "sign": n(1); sc(ts[0], 0); return tReal(DIMLESS);
      case "sin": case "cos": case "tan": case "asin": case "acos": case "atan": case "exp": case "log": case "log10": case "log2": case "erf":
        n(1); dl(ts[0], 0); return tReal(DIMLESS);
      case "atan2": case "hypot": case "fmod": {
        n(2); const d = sc(ts[0], 0), d2 = sc(ts[1], 1);
        if (!dimEq(d, d2) && !isAny(args[1]) && !isAny(args[0])) E(`${name}: the inputs differ in unit, [${dimText(d)}] and [${dimText(d2)}]`, e.pos);
        return name === "atan2" ? tReal(DIMLESS) : tReal(d);
      }
      case "pow": n(2); dl(ts[0], 0); dl(ts[1], 1); return tReal(DIMLESS);
      case "min": case "max": {
        if (args.length < 2) E(`${name} takes two inputs or more`, e.pos);
        let t = ts[0]; for (let i = 1; i < ts.length; i++) t = unify(t, ts[i], args[0], args[i], name, e.pos);
        if (t.k === "arr") E(`${name} takes numbers`, e.pos);
        e.allInt = ts.every((x) => x.k === "int");
        return e.allInt ? T_INT : t;
      }
      case "clamp": { n(3); let t = unify(ts[0], ts[1], args[0], args[1], name, e.pos); t = unify(t, ts[2], args[0], args[2], name, e.pos); return t.k === "int" ? T_INT : t; }
      case "real": n(1); if (!ts[0] || ts[0].k !== "int") E("real() turns an int into a real", e.pos); return tReal(DIMLESS);
      case "isnan": case "isfinite": n(1); sc(ts[0], 0); return T_BOOL;
      case "int": n(1); if (ts[0] && ts[0].k === "choice") return T_INT; dl(ts[0], 0); if (ts[0] && ts[0].k === "arr") E("int() takes a number", e.pos); return T_INT;
      case "band": case "bor": case "bxor": case "shl": case "shr":
        n(2); if (!(ts[0] && ts[0].k === "int" && ts[1] && ts[1].k === "int")) E(`${name} takes two ints (non-negative, below 2^53)`, e.pos); return T_INT;
      case "div": case "rem": n(2); if (!(ts[0] && ts[0].k === "int" && ts[1] && ts[1].k === "int")) E(`${name} takes two ints (whole-number division, truncated as in C)`, e.pos); return T_INT;
      case "len": n(1); if (!ts[0] || !(ts[0].k === "arr" || ts[0].k === "buf")) E("len() takes an array", e.pos); return T_INT;
      case "dot": { n(2); const a = vec(ts[0], 0), b = vec(ts[1], 1); if (a.n !== b.n) E(`dot: lengths ${a.n} and ${b.n}`, e.pos); return tReal(dimAdd(a.dim, b.dim)); }
      case "cross": { n(2); const a = vec(ts[0], 0), b = vec(ts[1], 1); if (a.n !== 3 || b.n !== 3) E("cross takes two 3-vectors", e.pos); return { k: "arr", n: 3, of: tReal(dimAdd(a.dim, b.dim)) }; }
      // the toolbox sort: ascending and stable (equal values keep their order), the same insertion sort in every translation
      case "sort": { n(1); const a = vec(ts[0], 0); return ts[0] && ts[0].k === "arr" && ts[0].of.k !== "arr" && numType(ts[0].of) ? ts[0] : { k: "arr", n: a.n, of: tReal(a.dim) }; }
      case "argsort": { n(1); const a = vec(ts[0], 0); return { k: "arr", n: a.n, of: T_INT }; }
      // the toolbox's eigenvalues (trinetra-toolbox/6): of a square matrix of reals, each [re, im] in its unit
      case "eig": {
        n(1); const t = ts[0];
        if (!t || t.k !== "arr" || t.of.k !== "arr" || t.of.n !== t.n || t.of.of.k !== "real") {
          E(`eig takes a square matrix of reals, not ${typeText(t)}`, e.pos); return { k: "arr", n: 1, of: { k: "arr", n: 2, of: tReal(DIMLESS) } };
        }
        return { k: "arr", n: t.n, of: { k: "arr", n: 2, of: tReal(t.of.of.dim) } };
      }
      // random streams (the toolbox's: adcs-sim-core rng.rs): a stream by its seed and its number or name; a draw
      // advances the stream it is given, an inout input
      case "stream":
        n(2);
        if (!(ts[0] && ts[0].k === "int" && ts[1] && (ts[1].k === "int" || ts[1].k === "str"))) E("stream(seed, id): the seed is an int, the id an int or a name in quotes", e.pos);
        if (args[1] && args[1].e === "str") e.sid = fnv1a(args[1].v);
        return { k: "stream" };
      case "uniform": case "normal": case "normal3":
        n(1);
        if (!ts[0] || ts[0].k !== "stream") E(`${name} draws from a stream, not ${typeText(ts[0])}`, e.pos);
        inoutCall(e, name, [[0, "stream"]], args);
        return name === "normal3" ? { k: "arr", n: 3, of: tReal(DIMLESS) } : tReal(DIMLESS);
      case "norm": { n(1); const a = vec(ts[0], 0); return tReal(a.dim); }
      case "unit": { n(1); const a = vec(ts[0], 0); return { k: "arr", n: a.n, of: tReal(DIMLESS) }; }
      case "transpose": {
        n(1); const t = ts[0];
        if (!t || t.k !== "arr" || t.of.k !== "arr") { E("transpose takes a matrix", e.pos); return t; }
        return { k: "arr", n: t.of.n, of: { k: "arr", n: t.n, of: t.of.of } };
      }
    }
    E(`no builtin ${name}`, e.pos); return tReal(DIMLESS);
  }

  // statements; `assigned` tracks outputs certainly set on every path
  function checkBlock(stmts, assigned, inLoop) {
    scopeStack.push(new Map());
    for (const s of stmts) checkStmt(s, assigned, inLoop);
    scopeStack.pop();
  }
  function declare(name, t, pos, kind = "local") {
    if (lookupVar(name)) { E(`${name} is already defined here; a name is declared once`, pos); }
    scopeStack[scopeStack.length - 1].set(name, { ty: t, kind });
  }
  function checkStmt(s, assigned, inLoop) {
    switch (s.s) {
      case "let": {
        if (s.e.e === "call") s.e.top = true;
        const t = ty(s.e);
        if (s.e.inout) inoutTouched(s.e);
        let declTy = s.type ? resolve(s.type, s.pos) : null;
        if (s.names.length > 1) {
          if (t.k !== "tuple" || t.items.length !== s.names.length) { E(`let ${s.names.join(", ")}: the right side gives ${t.k === "tuple" ? t.items.length : 1} value(s)`, s.pos); s.names.forEach((n) => declare(n, tReal(DIMLESS), s.pos)); return; }
          s.names.forEach((n, i) => declare(n, t.items[i], s.pos)); return;
        }
        if (t.k === "tuple") { E(`${s.e.f} gives ${t.items.length} values: let one name for each`, s.pos); declare(s.names[0], t.items[0], s.pos); return; }
        if (t.k === "buf" || (declTy && declTy.k === "buf")) { E(`let ${s.names[0]}: ${NOT_BUF} (read and set it element by element)`, s.pos); declare(s.names[0], tReal(DIMLESS), s.pos); return; }
        if (declTy && !fits(declTy, t, s.e)) E(`let ${s.names[0]}: declared ${typeText(declTy)}, given ${typeText(t)}`, s.pos);
        let vt = declTy || t;
        if (!declTy && vt.k === "int" && s.e.e === "num") vt = T_INT;
        if (!declTy && isZero(s.e) && vt.k !== "int") E(`let ${s.names[0]} = 0 needs its type: let ${s.names[0]}: real[unit] = 0`, s.pos);
        s.vty = vt;
        declare(s.names[0], vt, s.pos); return;
      }
      case "state": {
        if (!cur || cur.kind !== "proc") E("state is kept by a proc, not a fn", s.pos);
        if (scopeStack.length !== 2) E("state is declared at the top of the proc's body", s.pos);
        const st = resolve(s.type, s.pos); s.vty = st;
        if (st.k === "buf") E(`state ${s.name}: ${NOT_BUF}`, s.pos);
        const t = ty(s.e);
        if (!fits(st, t, s.e)) E(`state ${s.name}: declared ${typeText(st)}, starts at ${typeText(t)}`, s.pos);
        if (!isConstExpr(s.e)) E(`state ${s.name} starts at a constant`, s.pos);
        cur.states.push(s);
        declare(s.name, st, s.pos, "state"); return;
      }
      case "set": {
        if (s.e.e === "call") s.e.top = true;
        const t = ty(s.e);
        const tts = s.targets.map((lv) => lvTy(lv));
        if (s.e.inout) inoutTouched(s.e);
        if (s.e.inout) for (const lv of s.targets) {
          if (s.e.inoutArgs.some((i) => s.e.args[i] && s.e.args[i].e === "var" && s.e.args[i].name === rootVar(lv)))
            E(`${lvName(lv)}: the target is also the call's inout input`, s.pos);
        }
        if (s.targets.length > 1) {
          if (t.k !== "tuple" || t.items.length !== s.targets.length) E(`${s.targets.length} targets, the right side gives ${t.k === "tuple" ? t.items.length : 1}`, s.pos);
          else tts.forEach((tt, i) => tt && !typeEq(tt, t.items[i]) && E(`target ${i + 1}: ${typeText(tt)}, given ${typeText(t.items[i])}`, s.pos));
        } else if (tts[0] && tts[0].k === "buf") E(`${lvName(s.targets[0])}: a buffer [*] is set element by element`, s.pos);
        else if (tts[0] && !fits(tts[0], t, s.e)) E(`${lvName(s.targets[0])}: is ${typeText(tts[0])}, given ${typeText(t)}`, s.pos);
        for (const lv of s.targets) if (lv.e === "var") assigned.add(lv.name); else if (rootVar(lv)) touched.add(rootVar(lv));
        return;
      }
      case "if": {
        const sets = [];
        for (const arm of s.arms) {
          const c = ty(arm.c); if (c.k !== "bool") E(`if needs a bool, not ${typeText(c)}`, arm.c.pos);
          const a = new Set(assigned); checkBlock(arm.body, a, inLoop); sets.push(a);
        }
        if (s.els) { const a = new Set(assigned); checkBlock(s.els, a, inLoop); sets.push(a); }
        if (s.els) for (const n of sets[0]) if (sets.every((x) => x.has(n))) assigned.add(n);
        return;
      }
      case "for": {
        const a = ty(s.a), b = ty(s.b);
        if (a.k !== "int" || b.k !== "int") E("for runs over ints: for i in 0 .. n", s.pos);
        scopeStack.push(new Map()); declare(s.v, T_INT, s.pos, "loop");
        checkBlock(s.body, new Set(assigned), true); scopeStack.pop(); return;
      }
      case "settle": {
        const n = ty(s.n); if (n.k !== "int") E("settle max N: N is an int", s.pos);
        const inner = new Set(assigned);
        checkBlock(s.body, inner, true);
        for (const x of inner) assigned.add(x);          // the body runs at least once
        scopeStack.push(new Map());
        const c = ty(s.c); if (c.k !== "bool") E(`until needs a bool, not ${typeText(c)}`, s.pos);
        scopeStack.pop();
        if (s.els) checkBlock(s.els, new Set(assigned), inLoop);
        return;
      }
    }
  }
  let touched = new Set();
  const rootVar = (lv) => (lv.e === "var" ? lv.name : rootVar(lv.a));
  const lvName = (lv) => (lv.e === "var" ? lv.name : lv.e === "field" ? `${lvName(lv.a)}.${lv.f}` : `${lvName(lv.a)}[…]`);
  function lvTy(lv) {
    if (lv.e === "var") {
      const v = lookupVar(lv.name);
      if (!v) { E(`${lv.name} is not declared: let ${lv.name} = …`, lv.pos); return null; }
      if (v.kind === "input") E(`${lv.name} is an input; inputs are not changed (copy it: let x = ${lv.name})`, lv.pos);
      if (v.kind === "loop") E(`${lv.name} is the loop's counter`, lv.pos);
      lv.kind = v.kind; lv.ty = v.ty; return v.ty;
    }
    const base = lvTy(lv.a); if (!base) return null;
    if (lv.e === "index") {
      const i = ty(lv.i); if (i.k !== "int") E("an index is an int", lv.pos);
      if (base.k === "buf") { lv.ty = base.of; return base.of; }
      if (base.k !== "arr") { E(`${typeText(base)} cannot be indexed`, lv.pos); return null; }
      lv.ty = base.of; return base.of;
    }
    if (base.k !== "rec") { E(`${typeText(base)} has no fields`, lv.pos); return null; }
    const f = prog.records[base.name] && prog.records[base.name].fields.find((x) => x.name === lv.f);
    if (!f) { E(`${base.name} has no field ${lv.f}`, lv.pos); return null; }
    lv.ty = f.ty; return f.ty;
  }
  function constNum(e) {   // the SI value of a constant bound (a literal, maybe negated, or pi)
    if (e.e === "num") return e.si;
    if (e.e === "un" && e.op === "-") { const v = constNum(e.a); return v === null ? null : -v; }
    if (e.e === "var" && e.kind === "builtin_const") return CONSTS[e.name];
    if (e.e === "bin" && ["*", "/"].includes(e.op)) { const a = constNum(e.a), b = constNum(e.b); return a === null || b === null ? null : e.op === "*" ? a * b : a / b; }
    E("a range bound is a constant", e.pos); return null;
  }
  function isConstExpr(e) {
    switch (e.e) {
      case "num": case "bool": return true;
      case "arr": return e.items.every(isConstExpr);
      case "un": return isConstExpr(e.a);
      case "bin": return isConstExpr(e.a) && isConstExpr(e.b);
      case "var": return e.kind === "const" || e.kind === "builtin_const" || e.kind === "data";
      case "str": return true;
      case "field": return e.choice !== undefined;
      case "call": return !!e.record || (e.builtin && e.args.every(isConstExpr));
      default: return false;
    }
  }

  for (const c of Object.values(prog.consts)) { scopeStack.length = 0; scopeStack.push(new Map()); c.ty = ty(c.e); if (!isConstExpr(c.e)) E(`const ${c.name} is a constant expression`, c.pos); }
  for (const it of prog.order) {
    if (it.kind !== "fn" && it.kind !== "proc") continue;
    cur = it; it.states = []; touched = new Set();
    scopeStack.length = 0;
    const top = new Map();
    for (const p of it.params) top.set(p.name, { ty: p.ty, kind: p.inout ? "inout" : "input" });
    for (const o of it.outs) top.set(o.name, { ty: o.ty, kind: "output" });
    scopeStack.push(top);
    const assigned = new Set();
    checkBlock(it.body, assigned, false);
    for (const o of it.outs) {
      if (!assigned.has(o.name) && !(touched.has(o.name) && o.ty.k !== "real" && o.ty.k !== "int" && o.ty.k !== "bool"))
        E(`${it.name}: output ${o.name} is not set on every path`, it.pos);
    }
    for (const p of it.params) checkRange(it, p);
  }
  for (const r of Object.values(prog.records)) for (const f of r.fields) checkRange(r, f);
  function checkRange(it, p) {
    if (p.range) {
      // a bound with no unit is in the input's own unit: t_slew: real[s] in 1 .. 600
      scopeStack.length = 0; scopeStack.push(new Map());
      // on an array the range bounds each element
      let baseType = p.type; while (baseType.k === "arr" || baseType.k === "buf") baseType = baseType.of;
      const baseTy = elem(p.ty);
      const scale = baseType.k === "real" ? (() => { try { return unitOf(baseType.unit, p.pos).scale; } catch (er) { return 1; } })() : 1;
      p.range.forEach((r) => {
        const t = ty(r);
        const plain = (x) => (x.e === "num" && !x.unit) || (x.e === "un" && x.op === "-" && plain(x.a));
        if (plain(r) && numType(baseTy)) { r.bound = constNum(r) * scale; return; }
        if (!fits(baseTy, t, r)) E(`${it.name}: the range of ${p.name} is ${typeText(baseTy)}, not ${typeText(t)}`, r.pos);
        r.bound = constNum(r);
      });
      if (p.range[0].bound !== null && !(p.range[0].bound < p.range[1].bound)) E(`${it.name}: the range of ${p.name} runs low .. high`, p.pos);
    }
  }
  cur = null;
  // calls between fns: no recursion (flight code)
  const calls = {};
  const walkCalls = (node, out) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach((n) => walkCalls(n, out)); return; }
    if (node.e === "call" && node.target && node.target.kind !== "table") out.add(node.target.name);
    for (const k of Object.keys(node)) if (!["target", "ty", "pos", "vty"].includes(k)) walkCalls(node[k], out);
  };
  for (const it of prog.order) if (it.kind === "fn" || it.kind === "proc") { const s = new Set(); walkCalls(it.body, s); calls[it.name] = s; }
  const seen = {}, onStack = {};
  const dfs = (n, path) => {
    if (onStack[n]) { E(`recursion: ${[...path, n].join(" -> ")} (flight code does not recurse)`, prog.fns[n].pos); return; }
    if (seen[n]) return; seen[n] = onStack[n] = true;
    for (const m of calls[n] || []) dfs(m, [...path, n]);
    onStack[n] = false;
  };
  Object.keys(calls).forEach((n) => dfs(n, []));
  prog.calls = calls;
  return { program: prog, errors };
}

// ------------------------------------------------------------------ interpreter
// Semantics every translation follows (docs/PSEUDOCODE_V2.md, "Numbers"):
//   x^k is repeated multiplication left to right (x^-k = 1/(x^k)); min/max/abs/clamp are written out;
//   dot and matrix products sum left to right; unit(a) = a / max(norm(a), 1e-30).
// fdlibm's erf (rt.erf): its constants, and the high word of a double and the double with its low word cleared
const ERF = {
  erx: 8.45062911510467529297e-01, efx: 1.28379167095512586316e-01, efx8: 1.02703333676410069053e+00,
  pp0: 1.28379167095512558561e-01, pp1: -3.25042107247001499370e-01, pp2: -2.84817495755985104766e-02,
  pp3: -5.77027029648944159157e-03, pp4: -2.37630166566501626084e-05,
  qq1: 3.97917223959155352819e-01, qq2: 6.50222499887672944485e-02, qq3: 5.08130628187576562776e-03,
  qq4: 1.32494738004321644526e-04, qq5: -3.96022827877536812320e-06,
  pa0: -2.36211856075265944077e-03, pa1: 4.14856118683748331666e-01, pa2: -3.72207876035701323847e-01,
  pa3: 3.18346619901161753674e-01, pa4: -1.10894694282396677476e-01, pa5: 3.54783043256182359371e-02,
  pa6: -2.16637559486879084300e-03,
  qa1: 1.06420880400844228286e-01, qa2: 5.40397917702171048937e-01, qa3: 7.18286544141962662868e-02,
  qa4: 1.26171219808761642112e-01, qa5: 1.36370839120290507362e-02, qa6: 1.19844998467991074170e-02,
  ra0: -9.86494403484714822705e-03, ra1: -6.93858572707181764372e-01, ra2: -1.05586262253232909814e+01,
  ra3: -6.23753324503260060396e+01, ra4: -1.62396669462573470355e+02, ra5: -1.84605092906711035994e+02,
  ra6: -8.12874355063065934246e+01, ra7: -9.81432934416914548592e+00,
  sa1: 1.96512716674392571292e+01, sa2: 1.37657754143519042600e+02, sa3: 4.34565877475229228821e+02,
  sa4: 6.45387271733267880336e+02, sa5: 4.29008140027567833386e+02, sa6: 1.08635005541779435134e+02,
  sa7: 6.57024977031928170135e+00, sa8: -6.04244152148580987438e-02,
  rb0: -9.86494292470009928597e-03, rb1: -7.99283237680523006574e-01, rb2: -1.77579549177547519889e+01,
  rb3: -1.60636384855821916062e+02, rb4: -6.37566443368389627722e+02, rb5: -1.02509513161107724954e+03,
  rb6: -4.83519191608651397019e+02,
  sb1: 3.03380607434824582924e+01, sb2: 3.25792512996573918826e+02, sb3: 1.53672958608443695994e+03,
  sb4: 3.19985821950859553908e+03, sb5: 2.55305040643316442583e+03, sb6: 4.74528541206955367215e+02,
  sb7: -2.24409524465858183362e+01,
};
const ERF_DV = new DataView(new ArrayBuffer(8));
function hiWord(x) { ERF_DV.setFloat64(0, x); return ERF_DV.getInt32(0); }
function withLowZero(x) { ERF_DV.setFloat64(0, x); ERF_DV.setUint32(4, 0); return ERF_DV.getFloat64(0); }
export const rt = {
  ipow(x, k) { if (k === 0) return 1; let r = x; for (let i = 1; i < Math.abs(k); i++) r = r * x; return k < 0 ? 1 / r : r; },
  min(a, b) { return b < a ? b : a; },
  max(a, b) { return b > a ? b : a; },
  abs(x) { return x < 0 ? -x : x === 0 ? 0 : x; },
  clamp(x, lo, hi) { return rt.min(rt.max(x, lo), hi); },
  sign(x) { return x > 0 ? 1 : x < 0 ? -1 : 0; },
  dot(a, b) { let s = a[0] * b[0]; for (let i = 1; i < a.length; i++) s = s + a[i] * b[i]; return s; },
  cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; },
  norm(a) { return Math.sqrt(rt.dot(a, a)); },
  unit(a) { const n = rt.max(rt.norm(a), 1e-30); return a.map((x) => x / n); },
  mv(M, v) { return M.map((row) => rt.dot(row, v)); },
  mm(A, B) { return A.map((row) => B[0].map((_, j) => { let s = row[0] * B[0][j]; for (let k = 1; k < B.length; k++) s = s + row[k] * B[k][j]; return s; })); },
  tr(M) { return M[0].map((_, j) => M.map((row) => row[j])); },
  // the indices of a vector in ascending order, equal values in their order: an insertion sort, as every translation does
  argsort(v) {
    const ix = v.map((_, i) => i);
    for (let i = 1; i < ix.length; i++) {
      const k = ix[i]; let j = i - 1;
      while (j >= 0 && v[ix[j]] > v[k]) { ix[j + 1] = ix[j]; j--; }
      ix[j + 1] = k;
    }
    return ix;
  },
  sort(v) { return rt.argsort(v).map((i) => v[i]); },
  // the eigenvalues of a real square matrix, each [re, im], in the order the QR iteration leaves them on the diagonal
  // (trinetra-toolbox/6): EISPACK's algorithm, sequential, with no fused multiply-add, the same arithmetic in every
  // translation. (1) Balancing by powers of 2 (Parlett and Reinsch 1969; EISPACK balanc without its permutations, at most
  // 100 sweeps); (2) Householder reduction to upper Hessenberg form (Martin and Wilkinson 1968; EISPACK orthes), the
  // entries below the subdiagonal then zero; (3) the shifted double-step QR iteration on the Hessenberg matrix (Martin,
  // Peters and Wilkinson 1970; EISPACK hqr, 1983 revision), at most 30 n iterations, after which the eigenvalues not
  // found are nan. Only + - * / sqrt and |x|: exact, so every translation gives the interpreter's bits.
  eig(M) {
    const n = M.length, a = M.map((row) => row.slice()), wr = new Array(n).fill(0), wi = new Array(n).fill(0), ort = new Array(n).fill(0);
    const sgn = (x, y) => (y >= 0 ? rt.abs(x) : -rt.abs(x));
    // (1) balance
    let done = false;
    for (let sweep = 0; sweep < 100 && !done; sweep++) {
      done = true;
      for (let i = 0; i < n; i++) {
        let c = 0, r = 0;
        for (let j = 0; j < n; j++) if (j !== i) { c = c + rt.abs(a[j][i]); r = r + rt.abs(a[i][j]); }
        if (c !== 0 && r !== 0 && Number.isFinite(c + r)) {
          let g = r / 2, f = 1;
          const s = c + r;
          while (c < g) { f = f * 2; c = c * 4; }
          g = r * 2;
          while (c > g) { f = f / 2; c = c / 4; }
          if ((c + r) / f < 0.95 * s) {
            done = false;
            g = 1 / f;
            for (let j = 0; j < n; j++) a[i][j] = a[i][j] * g;
            for (let j = 0; j < n; j++) a[j][i] = a[j][i] * f;
          }
        }
      }
    }
    // (2) Householder reduction to Hessenberg form
    for (let m = 1; m < n - 1; m++) {
      let h = 0, scale = 0;
      ort[m] = 0;
      for (let i = m; i < n; i++) scale = scale + rt.abs(a[i][m - 1]);
      if (scale !== 0) {
        for (let i = n - 1; i >= m; i--) { ort[i] = a[i][m - 1] / scale; h = h + ort[i] * ort[i]; }
        const g = -sgn(Math.sqrt(h), ort[m]);
        h = h - ort[m] * g;
        ort[m] = ort[m] - g;
        for (let j = m; j < n; j++) {
          let f = 0;
          for (let i = n - 1; i >= m; i--) f = f + ort[i] * a[i][j];
          f = f / h;
          for (let i = m; i < n; i++) a[i][j] = a[i][j] - f * ort[i];
        }
        for (let i = 0; i < n; i++) {
          let f = 0;
          for (let j = n - 1; j >= m; j--) f = f + ort[j] * a[i][j];
          f = f / h;
          for (let j = m; j < n; j++) a[i][j] = a[i][j] - f * ort[j];
        }
        ort[m] = scale * ort[m];
        a[m][m - 1] = scale * g;
      }
    }
    for (let i = 2; i < n; i++) for (let j = 0; j < i - 1; j++) a[i][j] = 0;
    // (3) the shifted QR iteration
    let norm = 0, k0 = 0;
    for (let i = 0; i < n; i++) { for (let j = k0; j < n; j++) norm = norm + rt.abs(a[i][j]); k0 = i; }
    let en = n - 1, t = 0, itn = 30 * n;
    while (en >= 0) {
      let its = 0;
      const na = en - 1, enm2 = na - 1;
      for (;;) {
        let l = en;
        while (l > 0) {
          let s = rt.abs(a[l - 1][l - 1]) + rt.abs(a[l][l]);
          if (s === 0) s = norm;
          if (s + rt.abs(a[l][l - 1]) === s) break;
          l = l - 1;
        }
        let x = a[en][en];
        if (l === en) { wr[en] = x + t; wi[en] = 0; en = na; break; }
        let y = a[na][na], w = a[en][na] * a[na][en];
        if (l === na) {
          let p = (y - x) / 2;
          const q = p * p + w;
          let zz = Math.sqrt(rt.abs(q));
          x = x + t;
          if (q >= 0) {
            zz = p + sgn(zz, p);
            wr[na] = x + zz; wr[en] = wr[na];
            if (zz !== 0) wr[en] = x - w / zz;
            wi[na] = 0; wi[en] = 0;
          } else {
            wr[na] = x + p; wr[en] = x + p; wi[na] = zz; wi[en] = -zz;
          }
          en = enm2;
          break;
        }
        if (itn === 0) { for (let i = 0; i <= en; i++) { wr[i] = NaN; wi[i] = NaN; } en = -1; break; }
        if (its === 10 || its === 20) {
          t = t + x;
          for (let i = 0; i <= en; i++) a[i][i] = a[i][i] - x;
          const s = rt.abs(a[en][na]) + rt.abs(a[na][enm2]);
          x = 0.75 * s; y = x; w = -0.4375 * s * s;
        }
        its = its + 1; itn = itn - 1;
        let m = enm2, p = 0, q = 0, r = 0, zz = 0;
        for (;;) {
          zz = a[m][m];
          r = x - zz;
          let s = y - zz;
          p = (r * s - w) / a[m + 1][m] + a[m][m + 1];
          q = a[m + 1][m + 1] - zz - r - s;
          r = a[m + 2][m + 1];
          s = rt.abs(p) + rt.abs(q) + rt.abs(r);
          p = p / s; q = q / s; r = r / s;
          if (m === l) break;
          const tst1 = rt.abs(p) * (rt.abs(a[m - 1][m - 1]) + rt.abs(zz) + rt.abs(a[m + 1][m + 1]));
          if (tst1 + rt.abs(a[m][m - 1]) * (rt.abs(q) + rt.abs(r)) === tst1) break;
          m = m - 1;
        }
        for (let i = m + 2; i <= en; i++) { a[i][i - 2] = 0; if (i !== m + 2) a[i][i - 3] = 0; }
        for (let k = m; k <= na; k++) {
          const notlas = k !== na;
          if (k !== m) {
            p = a[k][k - 1]; q = a[k + 1][k - 1]; r = 0;
            if (notlas) r = a[k + 2][k - 1];
            x = rt.abs(p) + rt.abs(q) + rt.abs(r);
            if (x === 0) continue;
            p = p / x; q = q / x; r = r / x;
          }
          const s = sgn(Math.sqrt(p * p + q * q + r * r), p);
          if (k !== m) a[k][k - 1] = -s * x;
          else if (l !== m) a[k][k - 1] = -a[k][k - 1];
          p = p + s; x = p / s; y = q / s; zz = r / s; q = q / p; r = r / p;
          const jm = rt.min(en, k + 3);
          if (notlas) {
            for (let j = k; j <= en; j++) {
              p = a[k][j] + q * a[k + 1][j] + r * a[k + 2][j];
              a[k][j] = a[k][j] - p * x; a[k + 1][j] = a[k + 1][j] - p * y; a[k + 2][j] = a[k + 2][j] - p * zz;
            }
            for (let i = l; i <= jm; i++) {
              p = x * a[i][k] + y * a[i][k + 1] + zz * a[i][k + 2];
              a[i][k] = a[i][k] - p; a[i][k + 1] = a[i][k + 1] - p * q; a[i][k + 2] = a[i][k + 2] - p * r;
            }
          } else {
            for (let j = k; j <= en; j++) {
              p = a[k][j] + q * a[k + 1][j];
              a[k][j] = a[k][j] - p * x; a[k + 1][j] = a[k + 1][j] - p * y;
            }
            for (let i = l; i <= jm; i++) {
              p = x * a[i][k] + y * a[i][k + 1];
              a[i][k] = a[i][k] - p; a[i][k + 1] = a[i][k + 1] - p * q;
            }
          }
        }
      }
    }
    return wr.map((v, i) => [v, wi[i]]);
  },
  // the error function: fdlibm's s_erf.c (Sun Microsystems 1993, the C library's own form), over Math.exp; JavaScript has
  // none. The translations call their platform's erf (C erf, MATLAB erf), whose last bits may differ (as exp's).
  erf(x) {
    const hx = hiWord(x), ix = hx & 0x7fffffff;
    if (ix >= 0x7ff00000) return (1 - ((hx >>> 31) << 1)) + 1 / x;                 // erf(nan) = nan, erf(+-inf) = +-1
    if (ix < 0x3feb0000) {                                                          // |x| < 0.84375
      if (ix < 0x3e300000) {                                                        // |x| < 2^-28
        if (ix < 0x00800000) return 0.125 * (8.0 * x + ERF.efx8 * x);
        return x + ERF.efx * x;
      }
      const z = x * x;
      const r = ERF.pp0 + z * (ERF.pp1 + z * (ERF.pp2 + z * (ERF.pp3 + z * ERF.pp4)));
      const s = 1 + z * (ERF.qq1 + z * (ERF.qq2 + z * (ERF.qq3 + z * (ERF.qq4 + z * ERF.qq5))));
      return x + x * (r / s);
    }
    if (ix < 0x3ff40000) {                                                          // 0.84375 <= |x| < 1.25
      const s = Math.abs(x) - 1;
      const P = ERF.pa0 + s * (ERF.pa1 + s * (ERF.pa2 + s * (ERF.pa3 + s * (ERF.pa4 + s * (ERF.pa5 + s * ERF.pa6)))));
      const Q = 1 + s * (ERF.qa1 + s * (ERF.qa2 + s * (ERF.qa3 + s * (ERF.qa4 + s * (ERF.qa5 + s * ERF.qa6)))));
      return hx >= 0 ? ERF.erx + P / Q : -ERF.erx - P / Q;
    }
    if (ix >= 0x40180000) return hx >= 0 ? 1 - 1e-300 : 1e-300 - 1;                // |x| >= 6
    const ax = Math.abs(x);
    const s = 1 / (ax * ax);
    let R, S;
    if (ix < 0x4006db6e) {                                                          // |x| < 1/0.35
      R = ERF.ra0 + s * (ERF.ra1 + s * (ERF.ra2 + s * (ERF.ra3 + s * (ERF.ra4 + s * (ERF.ra5 + s * (ERF.ra6 + s * ERF.ra7))))));
      S = 1 + s * (ERF.sa1 + s * (ERF.sa2 + s * (ERF.sa3 + s * (ERF.sa4 + s * (ERF.sa5 + s * (ERF.sa6 + s * (ERF.sa7 + s * ERF.sa8)))))));
    } else {
      R = ERF.rb0 + s * (ERF.rb1 + s * (ERF.rb2 + s * (ERF.rb3 + s * (ERF.rb4 + s * (ERF.rb5 + s * ERF.rb6)))));
      S = 1 + s * (ERF.sb1 + s * (ERF.sb2 + s * (ERF.sb3 + s * (ERF.sb4 + s * (ERF.sb5 + s * (ERF.sb6 + s * ERF.sb7))))));
    }
    const z = withLowZero(ax);
    const r = Math.exp(-z * z - 0.5625) * Math.exp((z - ax) * (z + ax) + R / S);
    return hx >= 0 ? 1 - r / ax : r / ax - 1;
  },
  round(x) { return x < 0 ? -Math.round(-x) : Math.round(x); },          // half away from zero, as C round()
  fmod(x, y) { return x % y; },
  lookup(tab, x) {
    const r = tab.si, k = r.map((row) => row[0]);
    if (tab.mode === "step") { let i = 0; while (i + 1 < r.length && k[i + 1] <= x) i++; return r[i].slice(); }
    const xc = rt.clamp(x, k[0], k[k.length - 1]);
    let i = 0; while (i + 2 < r.length && k[i + 1] <= xc) i++;
    const t = (xc - k[i]) / (k[i + 1] - k[i]);
    return r[i].map((a, j) => a + t * (r[i + 1][j] - a));
  },
};
const clone = (v) => (Array.isArray(v) ? v.map(clone) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v);
function zeroOf(t, prog) {
  switch (t.k) {
    case "int": case "real": case "choice": return 0; case "bool": return false;
    case "stream": return [0, 0, 0, 0, 0, 0];
    case "arr": return Array.from({ length: t.n }, () => zeroOf(t.of, prog));
    case "rec": return Object.fromEntries(prog.records[t.name].fields.map((f) => [f.name, zeroOf(f.ty, prog)]));
  }
  return 0;
}
export class RunError extends Error {}

// ------------------------------------------------------------------ random streams (the toolbox's)
// adcs-sim-core rng.rs, value for value: a stream per (seed, id) is SplitMix64 over a counter, a normal draw by
// Box-Muller with the spare kept. A stream is held as six numbers, [key's high and low 32 bits, the counter's,
// the spare, whether there is one], so it is copied, flattened and compared as any array of numbers is.
const M64 = (x) => BigInt.asUintN(64, x);
export function splitmix64(z) {
  z = M64(z + 0x9E3779B97F4A7C15n);
  z = M64((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n);
  z = M64((z ^ (z >> 27n)) * 0x94D049BB133111EBn);
  return z ^ (z >> 31n);
}
// FNV-1a over a name's UTF-8 bytes (rng.rs stream_id), as its two 32-bit halves
export function fnv1a(name) {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(name)) h = M64((h ^ BigInt(b)) * 0x100000001b3n);
  return [Number(h >> 32n), Number(h & 0xFFFFFFFFn)];
}
const u32w = (x) => (Number.isFinite(x) && x >= 0 && x < 4294967296 ? BigInt(Math.trunc(x)) : 0n);   // a word that is not one reads as 0
const word64 = (w, i) => (u32w(w[i]) << 32n) | u32w(w[i + 1]);
const streamWords = (key, n, spare, has) => [Number(key >> 32n), Number(key & 0xFFFFFFFFn), Number(n >> 32n), Number(n & 0xFFFFFFFFn), spare, has];
Object.assign(rt, {
  stream(seed, id) {
    const i = Array.isArray(id) ? word64(id, 0) : M64(BigInt(id));
    return streamWords(splitmix64(M64(BigInt(seed)) ^ splitmix64(i)), 0n, 0, 0);
  },
  // uniform on (0, 1): the next counter's draw, its top 53 bits
  uniform(w) {
    const key = word64(w, 0), n = M64(word64(w, 2) + 1n);
    const z = splitmix64(key ^ splitmix64(n));
    return [(Number(z >> 11n) + 0.5) * (1 / 9007199254740992), streamWords(key, n, w[4], w[5])];
  },
  normal(w) {
    if (w[5] !== 0) return [w[4], [w[0], w[1], w[2], w[3], 0, 0]];
    const [u1, w1] = rt.uniform(w), [u2, w2] = rt.uniform(w1);
    const r = Math.sqrt(-2 * Math.log(u1));
    return [r * Math.cos(2 * Math.PI * u2), [w2[0], w2[1], w2[2], w2[3], r * Math.sin(2 * Math.PI * u2), 1]];
  },
  normal3(w) { const [a, w1] = rt.normal(w), [b, w2] = rt.normal(w1), [c, w3] = rt.normal(w2); return [[a, b, c], w3]; },
});

// integer bit operations on non-negative ints below 2^53, exact (JavaScript's own operators are 32-bit)
function bitop(f, a, b, pos) {
  if (!(Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 && a < 2 ** 53 && b < 2 ** 53))
    throw new RunError(`${f}(${a}, ${b}): bit operations take non-negative ints below 2^53 (line ${pos.line})`);
  if (f === "shl") { const r = a * 2 ** b; if (r >= 2 ** 53) throw new RunError(`shl(${a}, ${b}) passes 2^53 (line ${pos.line})`); return r; }
  if (f === "shr") return Math.floor(a / 2 ** b);
  const A = BigInt(a), B = BigInt(b);
  return Number(f === "band" ? A & B : f === "bor" ? A | B : A ^ B);
}

export function makeInterpreter(prog) {
  const constVals = {};
  const ev = (e, env) => {
    switch (e.e) {
      case "num": return e.fill ? zeroOf(e.fill, prog) : e.si;
      case "bool": return e.v;
      case "str": return fnv1a(e.v);
      case "var": {
        if (e.kind === "const") { if (!(e.name in constVals)) constVals[e.name] = ev(prog.consts[e.name].e, new Map()); return constVals[e.name]; }
        if (e.kind === "builtin_const") return CONSTS[e.name];
        if (e.kind === "data") return prog.data[e.name].value;
        const v = env.get(e.name); if (v === undefined) throw new RunError(`${e.name} has no value yet (line ${e.pos.line})`); return v;
      }
      case "arr": { const v = e.items.map((x) => ev(x, env)); return e.scale !== undefined ? v.map((x) => x * e.scale) : v; }
      case "index": {
        const a = ev(e.a, env), i = ev(e.i, env);
        if (!(i >= 0 && i < a.length)) throw new RunError(`index ${i} outside 0..${a.length - 1} (line ${e.pos.line})`);
        return clone(a[i]);
      }
      case "field": return e.choice ? e.choice.i : clone(ev(e.a, env)[e.f]);
      case "un": { const a = ev(e.a, env); if (e.op === "not") return !a; return neg(a); }
      case "ifx": return ev(e.c, env) ? ev(e.a, env) : ev(e.b, env);
      case "bin": return bin(e, env);
      case "call": return call(e, env);
    }
    throw new RunError(`cannot evaluate ${e.e}`);
  };
  const neg = (a) => (Array.isArray(a) ? a.map(neg) : -a);
  const ew = (a, b, f) => (Array.isArray(a) ? a.map((x, i) => ew(x, b[i], f)) : f(a, b));
  const sc = (a, s, f) => (Array.isArray(a) ? a.map((x) => sc(x, s, f)) : f(a, s));
  function bin(e, env) {
    const op = e.op;
    if (op === "and") return ev(e.a, env) && ev(e.b, env);
    if (op === "or") return ev(e.a, env) || ev(e.b, env);
    const a = ev(e.a, env);
    if (op === "^") return rt.ipow(a, e.k);
    const b = ev(e.b, env);
    switch (op) {
      case "==": return a === b; case "!=": return a !== b; case "<": return a < b; case "<=": return a <= b; case ">": return a > b; case ">=": return a >= b;
      case "+": return Array.isArray(a) || Array.isArray(b) ? ew(zeroLike(a, b), zeroLike(b, a), (x, y) => x + y) : a + b;
      case "-": return Array.isArray(a) || Array.isArray(b) ? ew(zeroLike(a, b), zeroLike(b, a), (x, y) => x - y) : a - b;
    }
    if (e.shape === "mv") return rt.mv(a, b);
    if (e.shape === "mm") return rt.mm(a, b);
    if (e.shape === "vs" || e.shape === "ms") {
      if (op === "/") return sc(a, b, (x, s) => x / s);
      return e.arrLeft ? sc(a, b, (x, s) => x * s) : sc(b, a, (x, s) => s * x);
    }
    return op === "*" ? a * b : a / b;
  }
  const zeroLike = (a, other) => (Array.isArray(a) || !Array.isArray(other) ? a : other.map((o) => zeroLike(a, o)));
  function call(e, env) {
    if (e.record) return zeroOf({ k: "rec", name: e.record }, prog);
    const args = e.args.map((a) => ev(a, env));
    if (e.builtin) {
      const f = e.f;
      switch (f) {
        case "sqrt": return Math.sqrt(args[0]);
        case "abs": return rt.abs(args[0]);
        case "floor": return Math.floor(args[0]); case "ceil": return Math.ceil(args[0]); case "round": return rt.round(args[0]);
        case "trunc": return Math.trunc(args[0]);
        case "sign": return rt.sign(args[0]);
        case "sin": case "cos": case "tan": case "asin": case "acos": case "atan": case "exp": case "log": case "log10": case "log2": return Math[f](args[0]);
        case "erf": return rt.erf(args[0]);
        case "atan2": return Math.atan2(args[0], args[1]);
        case "hypot": return Math.hypot(args[0], args[1]);
        case "fmod": return rt.fmod(args[0], args[1]);
        case "pow": return Math.pow(args[0], args[1]);
        case "min": return args.reduce((m, x) => rt.min(m, x));
        case "max": return args.reduce((m, x) => rt.max(m, x));
        case "clamp": return rt.clamp(args[0], args[1], args[2]);
        case "real": return args[0];
        case "isnan": return Number.isNaN(args[0]);
        case "isfinite": return Number.isFinite(args[0]);
        case "int": { const v = Math.trunc(args[0]); if (!(Math.abs(v) < 2 ** 53)) throw new RunError(`int(${args[0]}): not a finite number below 2^53 (line ${e.pos.line})`); return v === 0 ? 0 : v; }
        case "band": case "bor": case "bxor": case "shl": case "shr": return bitop(e.f, args[0], args[1], e.pos);
        case "div": if (args[1] === 0) throw new RunError(`div by zero (line ${e.pos.line})`); return Math.trunc(args[0] / args[1]);
        case "rem": if (args[1] === 0) throw new RunError(`rem by zero (line ${e.pos.line})`); return args[0] % args[1];
        case "len": return args[0].length;
        case "dot": return rt.dot(args[0], args[1]);
        case "cross": return rt.cross(args[0], args[1]);
        case "norm": return rt.norm(args[0]);
        case "unit": return rt.unit(args[0]);
        case "transpose": return rt.tr(args[0]);
        case "sort": return rt.sort(args[0]);
        case "argsort": return rt.argsort(args[0]);
        case "eig": return rt.eig(args[0]);
        case "stream": return rt.stream(args[0], args[1]);
        case "uniform": case "normal": case "normal3": {
          // the stream drawn from goes back into the caller's variable
          const [v, s] = rt[f](args[0]);
          env.set(e.args[0].name, s);
          return v;
        }
      }
    }
    // a program check() refused never gets here through compile(); one built some other way is refused by name and place
    if (!e.target) throw new PcodeError(`no function ${e.f}: the modules given do not define it`, e.pos && e.pos.line, e.pos && e.pos.col, e.pos && e.pos.file);
    if (e.table) { const r = rt.lookup(e.target, args[0]); return e.target.outs.length === 1 ? r[0] : r; }
    const r = runFn(e.target, args, null);
    // an inout input's value goes back into the caller's variable (copy in, copy out: no other input names it)
    if (e.inout) e.inoutArgs.forEach((i, k) => env.set(e.args[i].name, clone(r.inouts[k])));
    return e.target.outs.length === 1 ? r[0] : r;
  }
  function exec(stmts, env, st) {
    const local = new Map(env);
    const writeBack = () => { for (const k of env.keys()) env.set(k, local.get(k)); };
    for (const s of stmts) {
      switch (s.s) {
        case "let": {
          const v = ev(s.e, local);
          if (s.names.length > 1) s.names.forEach((n, i) => local.set(n, clone(v[i])));
          else local.set(s.names[0], clone(v));
          break;
        }
        case "state": local.set(s.name, st.vals[s.name]); break;
        case "set": {
          const v = ev(s.e, local);
          if (s.targets.length > 1) s.targets.forEach((lv, i) => assign(lv, clone(v[i]), local));
          else assign(s.targets[0], clone(v), local);
          break;
        }
        case "if": {
          let done = false;
          for (const arm of s.arms) if (ev(arm.c, local)) { exec(arm.body, local, st); done = true; break; }
          if (!done && s.els) exec(s.els, local, st);
          break;
        }
        case "for": {
          const a = ev(s.a, local), b = ev(s.b, local);
          for (let i = a; i < b; i++) { const m = new Map(local); m.set(s.v, i); exec(s.body, m, st); for (const k of local.keys()) local.set(k, m.get(k)); }
          break;
        }
        case "settle": {
          const n = ev(s.n, local); let k = 0;
          for (;;) {
            exec(s.body, local, st); k++;
            if (ev(s.c, local)) break;
            if (k >= n) { if (s.els) exec(s.els, local, st); break; }
          }
          break;
        }
      }
    }
    if (st) for (const name of Object.keys(st.vals)) if (local.has(name)) st.vals[name] = local.get(name);
    writeBack();
  }
  function assign(lv, v, env) {
    if (lv.e === "var") { env.set(lv.name, v); return; }
    const path = []; let x = lv;
    while (x.e !== "var") { path.unshift(x); x = x.a; }
    const root = env.get(x.name);
    let o = root;
    for (let i = 0; i < path.length; i++) {
      const p = path[i]; const key = p.e === "index" ? ev(p.i, env) : p.f;
      if (p.e === "index" && !(key >= 0 && key < o.length)) throw new RunError(`index ${key} outside 0..${o.length - 1} (line ${p.pos.line})`);
      if (i === path.length - 1) o[key] = v; else o = o[key];
    }
    env.set(x.name, root);
  }
  function runFn(fn, args, state) {
    const env = new Map();
    fn.params.forEach((p, i) => env.set(p.name, clone(args[i])));
    fn.outs.forEach((o) => env.set(o.name, zeroOf(o.ty, prog)));
    let st = null;
    if (fn.kind === "proc") {
      st = state || newState(fn);
      for (const s of fn.states) env.set(s.name, st.vals[s.name]);
    }
    exec(fn.body, env, st);
    const outs = fn.outs.map((o) => env.get(o.name));
    outs.inouts = fn.params.filter((p) => p.inout).map((p) => env.get(p.name));
    return outs;
  }
  function newState(fn) {
    const vals = {};
    for (const s of fn.states) vals[s.name] = clone(ev(s.e, new Map()));
    return { fn: fn.name, vals };
  }
  return {
    // call a fn with SI inputs; returns the outputs, in order, then each inout input's value after the call
    call(name, args, state = null) {
      const fn = prog.fns[name];
      if (!fn) throw new RunError(`no fn ${name}`);
      if (args.length !== fn.params.length) throw new RunError(`${name} takes ${fn.params.length} inputs`);
      const r = runFn(fn, args, state);
      // a record's fields in the order the record declares them, whatever order its input's were given in
      const ordered = (v, t) => (t.k === "rec" && v && typeof v === "object" ? Object.fromEntries(prog.records[t.name].fields.map((f) => [f.name, ordered(v[f.name], f.ty)]))
        : t.k === "arr" && Array.isArray(v) ? v.map((x) => ordered(x, t.of)) : v);
      return [...fn.outs.map((o, i) => ordered(r[i], o.ty)), ...fn.params.filter((p) => p.inout).map((p, i) => ordered(r.inouts[i], p.ty))];
    },
    newState(name) { return newState(prog.fns[name]); },
    lookup(name, x) { return rt.lookup(prog.tables[name], x); },
  };
}

// ------------------------------------------------------------------ one call: parse and check
export function compile(sources) {   // [{ file, text }]
  const parsed = [], errors = [];
  for (const s of sources) {
    try { parsed.push(parse(s.text, s.file)); } catch (e) { if (e instanceof PcodeError) errors.push(e); else throw e; }
  }
  if (errors.length) return { program: null, errors };
  // a program the checker found a problem in is refused, not handed on: a call it could not resolve (a function of a
  // module the caller did not give) has no target, and an interpreter or a translator would fail on it far from the cause
  const r = check(parsed);
  return r.errors.length ? { program: null, errors: r.errors } : r;
}

// a deterministic generator for test vectors (xorshift64*)
export function prng(seed) {
  let s = BigInt.asUintN(64, BigInt(seed) * 0x9E3779B97F4A7C15n + 1n);
  return () => {
    s ^= s >> 12n; s ^= BigInt.asUintN(64, s << 25n); s ^= s >> 27n;
    const r = BigInt.asUintN(64, s * 0x2545F4914F6CDD1Dn);
    return Number(r >> 11n) / 9007199254740992;
  };
}
