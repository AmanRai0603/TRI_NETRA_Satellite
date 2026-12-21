// learn.js -- TRI-NETRA 3.0, the Learn screen (docs/PLAN_3_0.md §5 C4). One chapter per group, one section per node in tree
// order, each in four parts:
//   Learn      the node's explanation, assumptions, validity, relation (typeset offline with KaTeX when relation.latex is
//              written) and its sources, cited in IEEE style;
//   Algorithm  its pseudocode beside the C, Rust and MATLAB the translator generates from it (design/js/pcode_c.js,
//              pcode_gen.js: the same translator tools/pcode.py runs), for the node's own module;
//   Validate   its test vectors run in the page's interpreter (design/js/pcode.js), each pass or fail, and its results table;
//   Simulate   the scenarios that use it directly (the owner's answer for C4): a scenario whose case has a line naming the
//              node, whose flight software picks the node's algorithm (lib_catalogue_algorithms_<id>), or which judges a
//              requirement of a closure the node is in (the closure's requirement, the case line naming it, the scenario's
//              metric judged against that key); each links to Run and Visualise.
// The Learn rows are design/schema.toml [[learn]] (D5: tncontent.js learnOf). A row not written is a visible gap, "not written
// yet: propose it", which opens D's Edit screen with { path: "learn", node, key } handed to it (ctx.handoff, shell_app.js).
// The gap count (the owner's answer): the nodes with no explanation written (no explain.* row of any field), and the Learn rows not
// written across every node; per chapter and per node as well.
//   SCREEN, view(ctx)                 the screen (the contract every 3.0 screen keeps with the shell, below)
//   learnIndex(m)                     every node in tree order, chapter by chapter, with its Learn rows and gaps, and the counts
//   cite(id, extra)                   a source in IEEE style: { text, known }
//   generated(m, id)                  { pseudocode, c, rust, matlab, error } of a node, its own module's files
//   vectors(m, id)                    its test vectors run: [{ name, pass, got, expected, why }]
//   scenariosOf(m, id)                the scenarios that use it directly: [{ id, label, case, why }]
// ctx (the shell's): { design (see.js's model, or null), db, SQL, mode, identity, groups, drive, go(nodeKey), show(screenId),
//   screen(name), rolesOf, chapter (a chapter a search chose, or null), rerender(), handoff(screenId, hint) }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, section, banner, button, choice, badge, table, kv, tabs, toolbar } from "./tn_ui.js";
import { learnOf, isGap } from "./tncontent.js";
import { TNDB_SCHEMA } from "./tndb_schema.js";
import { readDesign } from "./health.js";
import { compile, makeInterpreter } from "./pcode.js";
import { toRust, toMatlab } from "./pcode_gen.js";
import { toC } from "./pcode_c.js";
import { TOOLBOX } from "./toolbox.js";
import { CATALOG } from "./node_catalog.js";

export const SCREEN = { id: "learn", label: "Learn", workstream: "C",
  what: "One chapter per group, one section per node in tree order, each in four parts: Learn, Algorithm, Validate and Simulate. Missing content shows as a visible gap you can propose." };

const DASH = "—";
const PARTS = [["learn", "Learn"], ["algorithm", "Algorithm"], ["validate", "Validate"], ["simulate", "Simulate"]];
const fmt = (n) => Number(n).toLocaleString("en-GB");
const json = (t, fb) => { try { const v = JSON.parse(t); return v === null || v === undefined ? fb : v; } catch (e) { return fb; } };

// ------------------------------------------------------------------ the index: tree order, Learn rows, gaps
/** A group's nodes in tree order: by what they sit under, depth first, the roots (and a mount) in key order (see.js's Tree). */
function treeOrder(m, group) {
  const mine = (m.perGroup.get(group) || { ids: [] }).ids;
  const inGroup = new Set(mine), kids = new Map(), roots = [];
  for (const id of mine) {
    const p = m.nodes.get(id).parent;
    if (p && inGroup.has(p) && p !== id) { if (!kids.has(p)) kids.set(p, []); kids.get(p).push(id); } else roots.push(id);
  }
  const out = [], seen = new Set();
  const walk = (start) => {
    const stack = [[start, 0]];
    while (stack.length) {
      const [id, depth] = stack.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, depth });
      const k = kids.get(id) || [];
      for (let i = k.length - 1; i >= 0; i--) stack.push([k[i], depth + 1]);
    }
  };
  for (const r of roots) walk(r);
  for (const id of mine) if (!seen.has(id)) walk(id);
  return out;
}

/** Every node in tree order, chapter by chapter, with its Learn rows: { order: [{ id, group, depth }], at: Map(id → index),
 *  rows: Map(id → [{ row, value, gap }]), chapters: Map(group → { ids, unexplained, gaps }), nodes, unexplained, gaps, perNode }. */
export function learnIndex(m) {
  if (m.learnIndex) return m.learnIndex;
  const order = [], at = new Map(), rows = new Map(), chapters = new Map();
  let unexplained = 0, gaps = 0;
  for (const g of m.groups) {
    const ch = { ids: [], unexplained: 0, gaps: 0 };
    for (const { id, depth } of treeOrder(m, g.id)) {
      const n = m.nodes.get(id);
      const fx = n.body.fixture || [];
      const r = learnOf(n.body.content || [], fx.length ? JSON.stringify(fx.map((f) => String(f[0] ?? ""))) : null);
      rows.set(id, r);
      at.set(id, order.length);
      order.push({ id, group: g.id, depth });
      ch.ids.push(id);
      const gp = r.filter((x) => x.gap).length;
      const unexp = !(n.body.content || []).some((c) => c[0] === "explain" && !isGap(c[2]));   // any explain.* row (theory too)
      ch.gaps += gp; gaps += gp;
      if (unexp) { ch.unexplained++; unexplained++; }
    }
    chapters.set(g.id, ch);
  }
  m.learnIndex = { order, at, rows, chapters, nodes: order.length, unexplained, gaps, perNode: (TNDB_SCHEMA.learn || []).length };
  return m.learnIndex;
}

// ------------------------------------------------------------------ sources, in IEEE style
const CATALOGUE = new Map((CATALOG.sources || []).map(([id, text]) => [id, text]));
/** "Ogata, K." → "K. Ogata"; "Markley, F. L. and Crassidis, J. L." → "F. L. Markley and J. L. Crassidis"; three or more joined
 *  "A, B, and C"; "et al." kept, "(ed.)" → ", Ed."; anything not written as "Surname, Initials" (an organisation) as written. */
function ieeeAuthors(text) {
  let t = text.trim(), tail = "";
  const suf = /\s*(et al\.|\(eds?\.\))\s*$/.exec(t);
  if (suf) { t = t.slice(0, suf.index).trim(); tail = suf[1] === "et al." ? " et al." : suf[1] === "(ed.)" ? ", Ed." : ", Eds."; }
  const tokens = t.split(/\s+and\s+|,\s*/).map((x) => x.trim()).filter(Boolean);
  const initials = (x) => /^(?:[A-Z]\.\s*(?:-\s*)?)+$/.test(x);
  const names = [];
  for (let i = 0; i < tokens.length; i += 2) {
    if (initials(tokens[i]) || !tokens[i + 1] || !initials(tokens[i + 1])) return text.trim();
    names.push(`${tokens[i + 1].replace(/\s+/g, " ")} ${tokens[i]}`);
  }
  if (!names.length) return text.trim();
  const joined = names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  return joined + tail;
}
/** A source in IEEE style: a catalogue id ("Authors — Title" → authors, the title in italics), a new source written on the node
 *  ({ id, title, authors, venue, year, where }), or text as written. { parts: [text | {i: text}], known } */
export function cite(id, extra = null) {
  if (extra && (extra.title || extra.authors)) {
    const p = [];
    if (extra.authors) p.push(`${extra.authors}, `);
    p.push(`“${extra.title || extra.id}”`);
    if (extra.venue) p.push(`, `, { i: extra.venue });
    if (extra.year) p.push(`, ${extra.year}`);
    if (extra.where) p.push(`, ${extra.where}`);
    p.push(".");
    return { parts: p, known: true };
  }
  const text = CATALOGUE.get(id);
  if (text === undefined) return { parts: [String(id)], known: false };
  const end = (s) => (/[.?!]$/.test(s) ? "" : ".");
  const i = text.indexOf(" — ");
  if (i < 0) return { parts: [{ i: text }, end(text)], known: true };
  const who = text.slice(0, i), title = text.slice(i + 3);
  return { parts: [`${ieeeAuthors(who)}, `, { i: title }, end(title)], known: true };
}
const citeEl = (c) => c.parts.map((p) => (typeof p === "string" ? p : h("i", {}, p.i)));

/** The node's sources, numbered in the order they first appear: relation.source, value.source, sources.cited, sources.new. */
function sourcesOf(rowsOfNode) {
  const val = (k) => (rowsOfNode.find((x) => x.row.key === k) || {}).value;
  const list = [], index = new Map();
  const add = (id, extra = null) => {
    const k = String(id).trim();
    if (!k || index.has(k)) return index.get(k);
    index.set(k, list.length + 1);
    list.push({ id: k, ...cite(k, extra) });
    return index.get(k);
  };
  const rel = val("relation.source"), vs = val("value.source");
  if (rel) add(rel);
  if (vs) add(vs);
  for (const id of json(val("sources.cited"), [])) add(id);
  for (const s of json(val("sources.new"), [])) if (s && (s.id || s.title)) add(s.id || s.title, s);
  return { list, index };
}

// ------------------------------------------------------------------ the pseudocode: compiled once a node, generated, run
function byPath(m) {
  const hd = m.hd || (m.hd = readDesign(m.db));
  if (!m.learnByPath) {
    m.learnByPath = new Map();
    for (const n of hd.nodes.values()) if (n.content["code.pseudocode"]) m.learnByPath.set((n.origin["code.pseudocode"] || "").split(" ")[0], n);
  }
  return { hd, paths: m.learnByPath };
}
const dirOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
/** The files a node's pseudocode compiles with: its own and what code.uses names, as health.js reads them; with folder, every
 *  module of its own folder as well (and what those use), as tools/pcode.py builds a folder's modules together. */
function filesOf(m, id, folder = false) {
  const { hd, paths } = byPath(m);
  const n = hd.nodes.get(id);
  const path = (n.origin["code.pseudocode"] || "").split(" ")[0] || `${id}.pc`;
  const got = new Map(), todo = [[path, n.content["code.pseudocode"], n.content["code.uses"]]];
  if (folder) {
    const d = dirOf(path), same = (q) => dirOf(q) === d && q.endsWith(".pc");
    for (const [q, u] of paths) if (same(q)) todo.push([q, u.content["code.pseudocode"], u.content["code.uses"]]);
    for (const [q, text] of hd.held) if (same(q)) todo.push([q, text, null]);
    for (const q of Object.keys(TOOLBOX)) if (same(q)) todo.push([q, TOOLBOX[q], null]);
  }
  while (todo.length) {
    const [p, text, uses] = todo.shift();
    if (got.has(p)) continue;
    got.set(p, text);
    for (let q of uses ? json(uses, []) : []) {
      if (!q.includes("/")) { const d = dirOf(p); q = d ? `${d}/${q}` : q; }
      if (got.has(q)) continue;
      if (Object.prototype.hasOwnProperty.call(TOOLBOX, q)) todo.push([q, TOOLBOX[q], null]);
      else if (paths.has(q)) { const u = paths.get(q); todo.push([q, u.content["code.pseudocode"], u.content["code.uses"]]); }
      else if (hd.held.has(q)) todo.push([q, hd.held.get(q), null]);
      else throw new Error(`the opened design holds no ${q}, a module this pseudocode uses`);
    }
  }
  return { path, files: got };
}
/** The fns a program calls that the checker left without a target (a module its file uses but does not name in code.uses). */
function unresolved(prog) {
  const out = new Set();
  const walk = (x) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (x.e === "call" && !x.builtin && !x.table && !x.record && !x.target) out.add(x.f || x.name || x.fn || "?");
    for (const k of Object.keys(x)) if (!["target", "ty", "pos", "vty"].includes(k)) walk(x[k]);
  };
  for (const f of Object.values(prog.fns)) walk(f.body);
  return [...out];
}
function compiled(m, id) {
  const cache = m.learnCompiled || (m.learnCompiled = new Map());
  if (cache.has(id)) return cache.get(id);
  const once = (folder) => {
    const { path, files } = filesOf(m, id, folder);
    const c = compile([...files].map(([file, text]) => ({ file, text })));
    if (!c.program) { const e = c.errors[0]; return { error: `it does not compile: ${e ? `${e.where ? e.where() : `line ${e.line}`}: ${e.message}` : "the checker stopped"}` }; }
    const mod = Object.values(c.program.modules).find((x) => x.file === path);
    return { program: c.program, module: mod ? mod.name : null, path, missing: unresolved(c.program) };
  };
  let out;
  try {
    out = once(false);
    if (out.program && out.missing.length) {
      const wide = once(true);
      if (wide.program && !wide.missing.length) out = { ...wide, undeclared: out.missing, folder: dirOf(out.path) };
      else out = { error: `it calls ${out.missing.join(", ")}, which no module it uses defines` };
    }
  } catch (e) { out = { error: String(e.message || e) }; }
  cache.set(id, out);
  return out;
}
/** A note when the node's pseudocode was compiled with its whole folder. */
function undeclaredNote(m, id) {
  const c = compiled(m, id);
  return c.undeclared ? h("p", { class: "tn-help", "data-testid": "learn-undeclared" },
    `Its pseudocode calls ${c.undeclared.join(", ")}, from modules its code.uses does not name; it is compiled here with every module of ${c.folder}, as tools/pcode.py builds them.`) : null;
}

/** The C, Rust and MATLAB generated from a node's pseudocode, its own module's files: { pseudocode, c, rust, matlab, error }
 *  (each language { path: text }); null when it has no pseudocode. */
export function generated(m, id) {
  const n = m.nodes.get(id);
  const row = (n.body.content || []).filter((r) => r[0] === "code" && r[1] === "pseudocode").pop();   // the last written holds
  if (!row || !String(row[2] || "").trim()) return null;
  const c = compiled(m, id);
  const out = { pseudocode: String(row[2]), origin: row[3] || "", c: {}, rust: {}, matlab: {}, error: c.error || null };
  if (c.error) return out;
  const mine = (files, own) => { const e = Object.entries(files).filter(([p]) => own(p)); return Object.fromEntries(e.length ? e : Object.entries(files)); };
  const mod = c.module;
  for (const [lang, gen, own] of [
    ["c", (p) => toC(p), (p) => mod && p === `src/${mod}.c`],
    ["rust", (p) => toRust(p), (p) => mod && p === `src/${mod}.rs`],
    ["matlab", (p) => toMatlab(p), (p) => mod && p.startsWith(`+${mod}/`)],
  ]) {
    try { out[lang] = mine(gen(c.program), own); }
    catch (e) { out[lang] = null; out.error = out.error || `the ${lang === "c" ? "C" : lang === "rust" ? "Rust" : "MATLAB"} translator stopped on it: ${e.message || e}`; }
  }
  return out;
}

// a value as numbers (pcode_cli.mjs vectors): arrays element by element, a record field by field, a buffer its length first
const flatten = (v) => (Array.isArray(v) ? v.flatMap(flatten) : typeof v === "boolean" ? [v ? 1 : 0] : v && typeof v === "object" ? Object.values(v).flatMap(flatten) : [v]);
const flatT = (v, t) => (t.k === "buf" ? [v.length, ...v.flatMap(flatten)] : flatten(v));
function take(t, xs, prog) {
  switch (t.k) {
    case "real": case "int": case "choice": return xs.a[xs.i++];
    case "bool": return xs.a[xs.i++] !== 0;
    case "arr": return Array.from({ length: t.n }, () => take(t.of, xs, prog));
    case "buf": { const n = xs.a[xs.i++]; return Array.from({ length: n }, () => take(t.of, xs, prog)); }
    case "rec": return Object.fromEntries(prog.records[t.name].fields.map((f) => [f.name, take(f.ty, xs, prog)]));
    case "stream": return Array.from({ length: 6 }, () => xs.a[xs.i++]);
  }
  throw new Error(`no input of type ${t.k}`);
}
const fromHex = (w) => { const d = new DataView(new ArrayBuffer(8)); d.setBigUint64(0, BigInt(`0x${w}`)); return d.getFloat64(0); };
const toHex = (x) => { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, x); return d.getBigUint64(0).toString(16).padStart(16, "0"); };

/** A node's test vectors run in the interpreter: [{ name, pass, got, expected, why }]. A vector of named inputs (the node app's)
 *  is held to its tolerance relative to the answer (absolute when the answer is zero), as node_model.js tryIt; a vector of
 *  IEEE-754 words (the flight algorithms', tools/pcode.py: "module::fn exact set"), bit for bit when exact, else to its
 *  tolerance; a proc's calls of one set run in order on one state. A vector that cannot run says why (pass false). */
export function vectors(m, id) {
  const n = m.nodes.get(id);
  const fx = n.body.fixture || [];
  if (!fx.length) return [];
  const c = compiled(m, id);
  if (c.error) return fx.map((f) => ({ name: String(f[0]), pass: false, why: c.error }));
  const prog = c.program, I = makeInterpreter(prog), fns = Object.values(prog.fns);
  const content = Object.fromEntries((n.body.content || []).map((r) => [r[1] ? `${r[0]}.${r[1]}` : r[0], r[2]]));
  const states = new Map();
  return fx.map((f) => {
    const name = String(f[0]);
    try {
      const ins = json(f[1], null), tol = Number(f[3]) || 0;
      if (Array.isArray(ins)) {                                   // the flight algorithms' words
        const [qual, exact, set] = name.split(" ");
        const [mod, fname] = qual.split("::");
        const fn = fns.find((x) => x.name === fname && (x.module === mod || !mod)) || fns.find((x) => x.name === fname);
        if (!fn) return { name, pass: false, why: `no fn ${qual} in its pseudocode` };
        const xs = { a: ins.map(fromHex), i: 0 };
        const args = fn.params.map((p) => take(p.ty, xs, prog));
        let st;
        if (fn.kind === "proc") { const k = `${qual} ${set}`; if (!states.has(k)) states.set(k, I.newState(fn.name)); st = states.get(k); }
        const outTys = [...fn.outs, ...fn.params.filter((p) => p.inout)].map((o) => o.ty);
        const r = st ? I.call(fn.name, args, st) : I.call(fn.name, args);
        const got = r.flatMap((v, j) => flatT(v, outTys[j]));
        const want = json(f[2], []);
        if (got.length !== want.length) return { name, pass: false, why: `${got.length} outputs, the vector has ${want.length}` };
        const pass = exact === "1" ? got.every((v, j) => toHex(v) === want[j])
          : got.every((v, j) => { const e = fromHex(want[j]); return Math.abs(v - e) <= Math.max(tol, 1e-12) * Math.max(1, Math.abs(e)); });
        return { name, pass, got: got.length === 1 ? String(got[0]) : `${got.length} values`, expected: want.length === 1 ? String(fromHex(want[0])) : `${want.length} values`,
          why: exact === "1" ? "bit for bit" : `within ${Math.max(tol, 1e-12)}, relative` };
      }
      // the node app's: named inputs, one answer
      const symbol = content["code.output"] || content["output.symbol"];
      const fn = (content["code.function"] && fns.find((x) => x.name === content["code.function"])) || fns.find((x) => x.outs.some((o) => o.name === symbol)) || (fns.length === 1 ? fns[0] : null);
      if (!fn) return { name, pass: false, why: `no fn of its pseudocode gives ${symbol || "its answer"}` };
      const args = fn.params.map((p) => { const v = Number((ins || {})[p.name]); if (!Number.isFinite(v)) throw new Error(`the vector gives no number for ${p.name}`); return v; });
      const at = Math.max(0, fn.outs.findIndex((o) => o.name === symbol));
      const got = I.call(fn.name, args)[at];
      const exp = Number(f[2]);
      const pass = Number.isFinite(got) && Math.abs(got - exp) <= tol * Math.max(Math.abs(exp), exp === 0 ? 1 : 0);
      return { name, pass, got: String(got), expected: String(f[2]), why: `within ${tol} of the answer, relative` };
    } catch (e) { return { name, pass: false, why: `it did not run: ${e.message || e}` }; }
  });
}

// ------------------------------------------------------------------ Simulate: the scenarios that use a node directly
function scenarios(m) {
  if (m.learnScenarios) return m.learnScenarios;
  const out = [];
  try {
    const st = m.db.prepare("SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE 'data/scenarios/%.json' ORDER BY \"path\"");
    try {
      while (st.step()) {
        const [path, body] = st.get();
        const text = typeof body === "string" ? body : new TextDecoder().decode(body);
        const s = json(text, null);
        if (s && s.id) out.push(s);
        else if (s) out.push({ ...s, id: path.replace(/^.*\//, "").replace(/\.json$/, "") });
      }
    } finally { st.free(); }
  } catch (e) { /* a design without engine inputs has no scenario */ }
  m.learnScenarios = out;
  return out;
}
/** The scenarios that use a node directly: [{ id, label, case, why }]. */
export function scenariosOf(m, id) {
  const all = scenarios(m), why = new Map();
  const say = (s, w) => { if (!why.has(s.id)) why.set(s.id, { s, w: [] }); const x = why.get(s.id); if (!x.w.includes(w)) x.w.push(w); };
  const lines = [];
  for (const [caseId, ls] of m.cases) for (const l of ls) if (l.node) lines.push({ caseId, key: l.key, node: l.node });
  for (const l of lines) if (l.node === id) for (const s of all) if (s.case === l.caseId) say(s, `its case ${l.caseId} has the line ${l.key}`);
  const alg = id.startsWith("lib_catalogue_algorithms_") ? id.slice("lib_catalogue_algorithms_".length) : null;
  if (alg) for (const s of all) for (const [slot, a] of Object.entries(((s.fsw || {}).algorithms) || {})) if (a === alg) say(s, `its flight software picks ${alg} for ${slot}`);
  for (const cl of m.closures) {
    if (cl.node !== id && cl.requirement !== id && cl.achieved !== id) continue;
    const keys = lines.filter((l) => l.node === cl.requirement);
    for (const s of all) for (const mt of s.metrics || []) for (const k of keys) {
      if (s.case === k.caseId && mt.requirement === k.key) say(s, `it judges ${mt.id || mt.kind} against ${k.key}, the requirement of closure ${cl.node}`);
    }
  }
  return [...why.values()].map(({ s, w }) => ({ id: s.id, label: s.label || "", case: s.case || "", why: w.join("; ") })).sort((a, b) => a.id.localeCompare(b.id));
}

// ------------------------------------------------------------------ drawing
function state(m) { return m.learn || (m.learn = { group: m.groups.length ? m.groups[0].id : "", node: null, lastChapter: null }); }

function gapLine(ctx, id, r) {
  return h("div", { class: "tn-gap", "data-testid": "learn-gap", "data-key": r.row.key },
    h("span", {}, `${r.row.label}: not written yet — `),
    button("propose it", () => propose(ctx, id, r.row.key), { kind: "quiet", testid: "learn-propose", title: `Propose ${r.row.label.toLowerCase()} for ${id} on the Edit screen` }));
}
function propose(ctx, id, key) {
  const hint = { path: "learn", node: id, key };
  if (ctx.handoff) ctx.handoff("edit", hint); else if (ctx.show) ctx.show("edit");
}

function typeset(tex) {
  const el = h("div", { class: "tn-math", "data-testid": "learn-latex" });
  const K = globalThis.katex;
  if (K && typeof K.render === "function") {
    try { K.render(String(tex), el, { throwOnError: false, displayMode: true, output: "htmlAndMathml" }); return el; } catch (e) { /* shown as written, below */ }
  }
  return fill(el, h("code", { class: "tn-mono" }, String(tex)));
}

function valueEl(r, src) {
  const v = r.value;
  switch (r.row.type) {
    case "list": { const l = json(v, null); return Array.isArray(l) ? h("ol", {}, l.map((x) => h("li", {}, typeof x === "string" ? x : JSON.stringify(x)))) : h("p", {}, String(v)); }
    case "pairs": {
      const l = json(v, null);
      if (!Array.isArray(l) || !l.length) return h("p", {}, String(v));
      if (l.every((x) => Array.isArray(x))) return table(l[0].map((_, j) => ({ label: j === 0 ? "Assumes" : j === 1 ? "Until" : `${j + 1}`, render: (x) => String(x[j] ?? "") })), l);
      const keys = [...new Set(l.flatMap((x) => (x && typeof x === "object" ? Object.keys(x) : [])))];
      return table(keys.map((k) => ({ label: k, render: (x) => (x && x[k] !== undefined ? String(x[k]) : DASH) })), l);
    }
    case "equation": return h("div", { class: "tn-code", "data-testid": "learn-expression" }, String(v));
    case "latex": return typeset(v);
    case "source": { const n = src.index.get(String(v).trim()); return h("p", {}, n ? `[${n}] ` : "", citeEl(cite(String(v).trim()))); }
    case "sources": { const l = json(v, []); return h("p", {}, l.map((x) => `[${src.index.get(String(x))}]`).join(", ")); }
    case "code": return h("div", { class: "tn-code" }, String(v));
    case "table": return resultsEl(v);
    default: return h("p", { class: r.row.type === "long" ? "tn-prose" : "" }, String(v));
  }
}

function resultsEl(v) {
  const t = json(v, null);
  if (!t || !Array.isArray(t.columns) || !Array.isArray(t.rows)) return h("p", {}, String(v));
  return table(t.columns.map((c, j) => ({ label: `${c.name}${c.unit ? ` (${c.unit})` : ""}`, render: (r) => String(r[j] ?? "") })), t.rows, { testid: "learn-results" });
}

function learnPart(ctx, id, rs, src) {
  const mine = rs.filter((r) => r.row.part === "learn");
  const written = mine.filter((r) => !r.gap), gaps = mine.filter((r) => r.gap);
  return h("div", { "data-testid": "learn-part-learn" },
    h("h3", {}, "Learn"),
    written.map((r) => h("div", { class: "tn-learn-row", "data-key": r.row.key }, h("h4", {}, r.row.label), valueEl(r, src))),
    src.list.length ? h("div", { "data-testid": "learn-sources" }, h("h4", {}, "References"),
      h("ol", { class: "tn-refs" }, src.list.map((s) => h("li", { "data-known": s.known ? "1" : "0" }, citeEl(s), s.known ? "" : " (not in the catalogue)")))) : null,
    gaps.length ? h("div", { class: "tn-gaps" }, gaps.map((r) => gapLine(ctx, id, r))) : null);
}

function algorithmPart(ctx, m, id, rs) {
  const box = h("div", { "data-testid": "learn-part-algorithm" }, h("h3", {}, "Algorithm"));
  const g = generated(m, id);
  if (!g) {
    const r = rs.find((x) => x.row.key === "code.pseudocode");
    const n = m.nodes.get(id);
    box.append(h("p", { class: "tn-help" }, `This node has no pseudocode (its behaviour is ${n.behaviour || "not stated"}), so no C, Rust or MATLAB is generated from it.`));
    if (r) box.append(gapLine(ctx, id, r));
    return box;
  }
  const code = (files, testid) => () => h("div", { "data-testid": testid }, files === null ? h("p", {}, "The translator stopped: see above.")
    : Object.entries(files).map(([p, t]) => h("div", {}, h("p", { class: "tn-help tn-mono" }, p), h("div", { class: "tn-code", tabindex: "0" }, t))));
  const note = undeclaredNote(m, id);
  if (note) box.append(note);
  if (g.error) box.append(h("div", { "data-testid": "learn-generated-error" }, banner("warn", "Not all of it could be generated.", g.error)));
  box.append(
    h("div", { class: "tn-side" },
      h("div", {}, h("h4", {}, "Pseudocode"), h("p", { class: "tn-help" }, `From ${g.origin || "the node"}.`), h("div", { class: "tn-code", tabindex: "0", "data-testid": "learn-pseudocode" }, g.pseudocode)),
      h("div", {}, h("h4", {}, "Generated"), h("p", { class: "tn-help" }, "By the same translator the repository's tools run, for this node's own module."),
        tabs([["C", code(g.c, "learn-gen-c")], ["Rust", code(g.rust, "learn-gen-rust")], ["MATLAB", code(g.matlab, "learn-gen-matlab")]], { testid: "learn-generated" }).el)));
  return box;
}

function validatePart(ctx, m, id, rs) {
  const box = h("div", { "data-testid": "learn-part-validate" }, h("h3", {}, "Validate"));
  const runs = vectors(m, id);
  const fxRow = rs.find((x) => x.row.key === "fixtures");
  if (runs.length) {
    const passN = runs.filter((r) => r.pass).length;
    box.append(h("p", { "data-testid": "learn-validate-count" }, `${passN} of ${runs.length} test vector${runs.length === 1 ? "" : "s"} pass${passN === 1 && runs.length === 1 ? "es" : ""}, run here in the interpreter.`),
      table([
        { label: "Vector", render: (r) => r.name },
        { label: "Expected", render: (r) => r.expected ?? DASH }, { label: "Got", render: (r) => r.got ?? DASH },
        { label: "Result", render: (r) => badge(r.pass ? "pass" : "fail", r.pass ? "ok" : "error") }, { label: "How it is held", render: (r) => r.why || DASH },
      ], runs, { testid: "learn-vectors" }));
  } else if (fxRow) box.append(gapLine(ctx, id, fxRow));
  const res = rs.find((x) => x.row.key === "results.table");
  if (res && !res.gap) box.append(h("h4", {}, res.row.label), resultsEl(res.value));
  else if (res) box.append(gapLine(ctx, id, res));
  return box;
}

function simulatePart(ctx, m, id) {
  const list = scenariosOf(m, id);
  const go = (screen, s) => { if (ctx.handoff) ctx.handoff(screen, { scenario: s.id, case: s.case }); else if (ctx.show) ctx.show(screen); };
  return h("div", { "data-testid": "learn-part-simulate" }, h("h3", {}, "Simulate"),
    list.length ? [h("p", { "data-testid": "learn-scenario-count" }, `${list.length} scenario${list.length === 1 ? "" : "s"} use${list.length === 1 ? "s" : ""} this node directly.`),
      table([
        { label: "Scenario", mono: true, render: (s) => s.id }, { label: "What it flies", render: (s) => s.label || DASH }, { label: "Case", render: (s) => s.case || DASH },
        { label: "Why it uses this node", render: (s) => s.why },
        { label: "", render: (s) => toolbar(button("Run", () => go("explore", s), { kind: "quiet", title: `Fly ${s.id} (Explore, Run)` }), button("Visualise", () => go("visualise", s), { kind: "quiet", title: `See ${s.id}'s runs drawn` })) },
      ], list, { testid: "learn-scenarios" })]
      : h("p", { "data-testid": "learn-no-scenario" }, "No scenario uses this node directly: no case line names it, no flight software picks it, and no scenario judges a closure it is in."));
}

function nodeSection(ctx, m, idx, id, redraw) {
  const n = m.nodes.get(id), rs = idx.rows.get(id), src = sourcesOf(rs);
  const k = idx.at.get(id), gaps = rs.filter((r) => r.gap).length;
  const prev = k > 0 ? idx.order[k - 1].id : null, next = k < idx.order.length - 1 ? idx.order[k + 1].id : null;
  const open = (x) => { const st = state(m); st.node = x; st.group = m.nodes.get(x).group; redraw(); };
  const el = h("div", { "data-testid": "learn-node", "data-node": id },
    section(`${n.label || id}`,
      kv([["Node", h("span", { class: "tn-mono" }, id)], ["Chapter", n.group], ["Kind", `${n.layer || ""} ${n.kind || ""}`.trim() || DASH],
        ["In tree order", `${k + 1} of ${idx.nodes}`], ["Learn rows not written", h("span", { "data-testid": "learn-node-gaps" }, `${gaps} of ${idx.perNode}`)]]),
      toolbar(button("Previous", () => prev && open(prev), { disabled: !prev, testid: "learn-prev", title: prev ? `Go to ${prev}` : "This is the first node" }),
        button("Next", () => next && open(next), { disabled: !next, testid: "learn-next", title: next ? `Go to ${next}` : "This is the last node" }),
        button("Open its page", () => ctx.go && ctx.go(id), { kind: "quiet", testid: "learn-node-page" }),
        button("Back to the chapter", () => { state(m).node = null; redraw(); }, { kind: "quiet", testid: "learn-node-close" })),
      learnPart(ctx, id, rs, src), algorithmPart(ctx, m, id, rs), validatePart(ctx, m, id, rs), simulatePart(ctx, m, id)));
  return el;
}

function chapterView(ctx, m, idx, redraw) {
  const st = state(m);
  const ch = idx.chapters.get(st.group) || { ids: [], unexplained: 0, gaps: 0 };
  const one = (id) => { const r = idx.rows.get(id).find((x) => x.row.key === "explain.one_line"); return r && !r.gap ? String(r.value) : null; };
  const depth = new Map(idx.order.filter((o) => o.group === st.group).map((o) => [o.id, o.depth]));
  return h("div", { "data-testid": "learn-chapter", "data-chapter": st.group },
    h("p", { "data-testid": "learn-chapter-gaps" }, `Chapter ${st.group}: ${fmt(ch.ids.length)} node${ch.ids.length === 1 ? "" : "s"}; ${fmt(ch.unexplained)} with no explanation written yet; ${fmt(ch.gaps)} Learn rows not written.`),
    table([
      { label: "Node", render: (id) => h("span", {}, "  ".repeat(depth.get(id) || 0), button(id, () => { st.node = id; redraw(); }, { kind: "quiet", testid: "learn-toc-node", title: `Read ${id}` })) },
      { label: "Name", render: (id) => m.nodes.get(id).label || DASH },
      { label: "In one line", render: (id) => one(id) || h("span", { class: "tn-help" }, "not written yet") },
      { label: "Not written", render: (id) => `${idx.rows.get(id).filter((r) => r.gap).length} of ${idx.perNode}` },
    ], ch.ids, { testid: "learn-toc", empty: "This chapter has no nodes in the design." }));
}

export function view(ctx) {
  const box = h("div", { "data-testid": "screen-learn" });
  if (!ctx || !ctx.design) {
    return fill(box, section(SCREEN.label, h("p", {}, SCREEN.what), banner("info", "Open a design first.", "Every chapter is a group of the open design, and every section one of its nodes.")));
  }
  const m = ctx.design, idx = learnIndex(m), st = state(m);
  if (ctx.chapter && ctx.chapter !== st.lastChapter && idx.chapters.has(ctx.chapter)) { st.group = ctx.chapter; st.node = null; st.lastChapter = ctx.chapter; }
  if (!idx.chapters.has(st.group) && m.groups.length) st.group = m.groups[0].id;
  const holder = h("div", {});
  const pick = choice("Chapter", m.groups.map((g) => { const c = idx.chapters.get(g.id); return [g.id, `${g.id} (${c.ids.length} nodes, ${c.unexplained} not explained)`]; }),
    { value: st.group, testid: "learn-chapter-pick", help: "A chapter is a group of the open design; its sections are the group's nodes in tree order.", onChange: (v) => { st.group = v; st.node = null; draw(); } });
  function draw() {
    pick.input.value = st.group;
    fill(holder, st.node && m.nodes.has(st.node) ? nodeSection(ctx, m, idx, st.node, draw) : chapterView(ctx, m, idx, draw));
  }
  draw();
  return fill(box, section(SCREEN.label,
    h("p", {}, SCREEN.what),
    h("p", { "data-testid": "learn-gaps" },
      `${fmt(idx.unexplained)} of ${fmt(idx.nodes)} nodes have no explanation written yet. ${fmt(idx.gaps)} of ${fmt(idx.nodes * idx.perNode)} Learn rows are not written (${idx.perNode} a node).`),
    pick.el, holder));
}
