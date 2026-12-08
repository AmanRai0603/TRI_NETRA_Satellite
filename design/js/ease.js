// ease.js -- TRI-NETRA, making it easy to use (docs/OPERATING_2_0.md section 8; docs/S8_INVENTORY.md S8.13): the logic of the points
// that need code, without the screens.
//
//   8.1 My work first, 8.2 one next step, named     firstWork(work), nodeNextStep(state)
//   8.3 checked as you type, in plain words           plainProblem(problem, steps), vectorWords(run, unit)
//   8.4 live                                          liveImpact(model, nodeId, content, caseId): the node, every node and closure it moves
//   8.7 the guide for the screen one click away       pageFor(screen)
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readDesign, health } from "./health.js";

// ------------------------------------------------------------------ 8.3 in plain words, with the fix

/** A check as a person reads it: where it is (the step's title) and what to do; never its rule code. */
export function plainProblem(p, steps) {
  const st = steps.find((s) => s.id === p.step);
  return `${st ? st.title : p.step}: ${p.text}`;
}

/** A number as people write it: 2.1e-6, 0.25, 550000. */
export function num(x) {
  if (x === null || x === undefined || !Number.isFinite(x)) return String(x);
  if (x !== 0 && (Math.abs(x) < 1e-3 || Math.abs(x) >= 1e6)) return x.toExponential(4).replace(/\.?0+e/, "e").replace("e+", "e");
  return String(Number(x.toPrecision(6)));
}
const pct = (x) => `${Number((x * 100).toPrecision(2))}%`;

/** A test vector run by "try it", in words: what it expects, what the method gives, and how far apart, against its tolerance. */
export function vectorWords(r, unit = "") {
  const u = unit ? ` ${unit}` : "";
  if (r.error) return `Test vector ${r.name} could not be run: ${r.error}.`;
  const tol = Number(r.tolerance) || 0;
  const head = `Test vector ${r.name} expects ${num(r.expected)}${u} and the method gives ${num(r.got)}${u}`;
  if (r.pass) return `${head}: it agrees, within its tolerance of ${pct(tol)}.`;
  const rel = r.expected === 0 ? Math.abs(r.got) : Math.abs(r.got - r.expected) / Math.abs(r.expected);
  return `${head}: they differ by ${pct(rel)}, more than its tolerance of ${pct(tol)}.`;
}

// ------------------------------------------------------------------ 8.1 and 8.2 one next step, named

/** The one next step for a node being written. state: { bad (checks to fix), dirty (changes not saved), saved (its newest revision),
 *  signedAt (the revision its newest signature stands behind, or null) }. */
export function nodeNextStep({ bad = 0, dirty = false, saved = 0, signedAt = null }) {
  if (bad > 0) return `Fix ${bad} check${bad === 1 ? "" : "s"}`;
  if (dirty) return `Save revision ${saved + 1}`;
  if (saved && signedAt === saved) return `Nothing to do: revision ${saved} is signed`;
  if (saved) return `Sign revision ${saved}`;
  return "Write the node: nothing is saved yet";
}

/** The one thing My work opens on: the worst node behind, else the first unsigned one; null when nothing needs you. */
export function firstWork(w) {
  const x = (w.behind && w.behind[0]) || (w.unsigned && w.unsigned[0]) || null;
  return x ? { id: x.id, text: x.next } : null;
}

// ------------------------------------------------------------------ 8.4 live

function hdOf(m) { if (!m.hd) m.hd = readDesign(m.db); return m.hd; }

/** The node's inputs as the design holds them ([binding, node read, quantity, unit]), from the editor's ({ name, from_node, quantity, unit }). */
const designInputs = (inputs) => inputs.map((i) => [i.name || "", i.from_node || "", i.quantity === undefined ? null : i.quantity, i.unit === undefined ? null : i.unit]);
const bound = (rows) => rows.filter((r) => (r[1] || "").trim());          // a binding reads another node; an input with none is the node's own parameter
const inputKey = (rows) => JSON.stringify(bound(rows).map((r) => [r[0] || "", r[1] || ""]).sort());

/** What the inputs typed change against today's design, in words: each binding added, taken away, or reading another node. */
export function inputChanges(before, after) {
  const b = new Map(bound(before).map((r) => [r[0], r[1]])), a = new Map(bound(after).map((r) => [r[0], r[1]]));
  const out = [];
  for (const [k, v] of a) {
    if (!b.has(k)) out.push(`${k} now reads ${v || "nothing"} (a new binding)`);
    else if ((b.get(k) || "") !== (v || "")) out.push(`${k} now reads ${v || "nothing"}, not ${b.get(k) || "nothing"}`);
  }
  for (const [k, v] of b) if (!a.has(k)) out.push(`${k} no longer reads ${v || "anything"} (the binding is gone)`);
  return out;
}

/** What typing into a node does to today's design, now: the design with the node's typed content and inputs in it (nothing is
 *  written), worked by the health map's own code (health.js, as Explore, Health). `inputs` (optional) is the node's inputs as the
 *  editor holds them, { name, from_node, quantity, unit }: a binding added, taken away or reading another node is worked out too.
 *  { case, node: { before, after, health }, nodes (others that move), closures (that move: answer and verdict before and after),
 *  inputs (what changed in them, in words) }. Only what was typed changes; the design itself is not touched. */
export function liveImpact(m, nodeId, content, caseId, inputs = null) {
  const hd = hdOf(m);
  const n = hd.nodes.get(nodeId);
  if (!n) return { case: caseId, node: null, nodes: [], closures: [], inputs: [], why: `${nodeId} is not in today's design yet: it shows once its group's release joins it` };
  if (!hd.cases.has(caseId)) return { case: caseId, node: null, nodes: [], closures: [], inputs: [], why: `no case ${caseId} in today's design` };
  if (!m.liveBase) m.liveBase = new Map();
  if (!m.liveBase.has(caseId)) m.liveBase.set(caseId, health(hd, caseId, m.evidence ? m.evidence.bundle : null));
  const base = m.liveBase.get(caseId);
  const typed = Object.entries(content || {}).filter(([k, v]) => n.content[k] !== v);
  const ins = inputs ? designInputs(inputs.filter((i) => (i.name || "").trim() || (i.from_node || "").trim())) : null;
  // only the bindings are worked out: the bindings typed, with the node's own parameters (inputs that read no node) as the design has them
  const rebound = ins && inputKey(ins) !== inputKey(n.inputs) ? [...bound(ins), ...n.inputs.filter((r) => !(r[1] || "").trim() && !bound(ins).some((x) => x[0] === r[0]))] : null;
  const said = rebound ? inputChanges(n.inputs, rebound) : [];
  const mine = (h) => h.nodes.find((x) => x.id === nodeId) || null;
  const b = mine(base);
  if (!typed.length && !rebound) return { case: caseId, node: b ? { before: b.value, after: b.value, health: b.health, was: b.health } : null, nodes: [], closures: [], inputs: [], why: "" };
  const nodes = new Map(hd.nodes);
  nodes.set(nodeId, { ...n, content: { ...n.content, ...Object.fromEntries(typed) }, ...(rebound ? { inputs: rebound } : {}) });
  const after = health({ ...hd, nodes }, caseId, m.evidence ? m.evidence.bundle : null);
  const a = mine(after);
  const bn = new Map(base.nodes.map((x) => [x.id, x]));
  const moved = after.nodes.filter((x) => x.id !== nodeId && bn.has(x.id) && (bn.get(x.id).value !== x.value || bn.get(x.id).health !== x.health))
    .map((x) => ({ id: x.id, label: x.label, before: bn.get(x.id).value, after: x.value, was: bn.get(x.id).health, health: x.health }));
  const bc = new Map(base.closures.map((c) => [c.id, c]));
  const closures = after.closures.filter((c) => { const o = bc.get(c.id); return !o || o.answer !== c.answer || o.verdict !== c.verdict || o.why !== c.why; })
    .map((c) => ({ id: c.id, before: bc.get(c.id) ? bc.get(c.id).verdict : null, after: c.verdict, was: bc.get(c.id) ? bc.get(c.id).answer : null, answer: c.answer,
      whyBefore: bc.get(c.id) ? bc.get(c.id).why : null, why: c.why }));
  return { case: caseId, node: a ? { before: b ? b.value : null, after: a.value, health: a.health, was: b ? b.health : null, why: a.why ? a.why[0] : "" } : null, nodes: moved, closures, inputs: said, why: "" };
}

// ------------------------------------------------------------------ 8.7 the guide for the screen, one click away

const PAGES = { "node-edit": "data-in", "data-in": "data-in", "case-in": "data-in" };
/** The manual's page for a screen (design/manual/, tools/manual.py): Help opens on it. */
export function pageFor(screen) { return PAGES[screen] || "application"; }
