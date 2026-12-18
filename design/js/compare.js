// compare.js -- TRI-NETRA, two designs side by side (docs/OPERATING_2_0.md section 4, Explore: "today's design or any released one: ...
// compare"; S8.15b in docs/S8_INVENTORY.md). The logic without the screen (design/js/compare_view.js shows it). Any two designs compare:
// today's design, a released design (design/design-<version>.tnrel, or one of design/archive/), a design file opened from disk. Nothing
// is written.
//
//   designSide(db, meta, label)          one side: its facts, its nodes and case rows, the model health.js reads
//   compareDesigns(a, b, { caseId, evidence })
//       { facts, groups, nodes, cases, closures, adcs, tables }:
//         facts     what each design is (kind, version, fingerprint, toolbox, counts), side by side
//         groups    the group releases each holds, where they differ
//         nodes     node by node, release.js's compare (the one a group's releases are compared with): added, removed, or changed with
//                   the parts that differ, and the stated value on each side
//         cases     the case rows (value and range) that differ
//         closures  health.js on each design, the case's closures whose answer, verdict or why differ, and the ADCS's verdict on each;
//                   closures judged by runs are judged on the same evidence for both (the open design's)
//         tables    table by table, the rows only one design holds, as `tndb compare A B` counts them (trinetra-design compare.rs)
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readDesign, health } from "./health.js";
import { compare as compareNodes } from "./release.js";
import { TNDB_SCHEMA } from "./tndb_schema.js";

const str = (v) => (v === null || v === undefined ? "" : String(v));
function rowsOf(db, sql, params = []) {
  const st = db.prepare(sql);
  try { st.bind(params); const out = []; while (st.step()) out.push(st.get()); return out; } finally { st.free(); }
}
const statedOf = (body) => { const r = (body.content || []).find((c) => c[0] === "value" && c[1] === "number"); return r ? str(r[2]) : ""; };

/** One side of a comparison, read from an open design database. */
export function designSide(db, meta, label) {
  const nodes = new Map();
  for (const [id, content] of rowsOf(db, 'SELECT "id", "content" FROM design_node')) {
    let body = null;
    try { body = JSON.parse(content).body; } catch (e) { body = null; }
    if (!body) continue;
    const text = JSON.stringify(body);
    nodes.set(id, { bodyFp: text, body: text, value: statedOf(body) });
  }
  const cases = new Map();
  for (const [c, key, value, lo, hi, unit] of rowsOf(db, 'SELECT "case_id", "key", "value", "lo", "hi", "unit" FROM design_case ORDER BY "case_id", "ord"')) {
    cases.set(`${c}\u0000${key}`, { case: c, key, value: str(value), lo: str(lo), hi: str(hi), unit: str(unit) });
  }
  const rel = rowsOf(db, 'SELECT "version", "kind", "built_at", "built_by" FROM design_release')[0] || [];
  let used = {};
  try { used = JSON.parse(meta.releases_used || "{}"); } catch (e) { used = {}; }
  return { label, db, meta, nodes, cases, hd: null,
    facts: { kind: str(meta.design_kind || rel[1]), version: str(rel[0]), at: str(rel[2]), by: str(rel[3]), fingerprint: str(meta.inputs_fingerprint),
      toolbox: str(meta.toolbox), nodes: nodes.size, groups: Object.keys(used).length }, used };
}

/** Every table of the design format but meta, the rows only one side holds (as sets of rows, as compare.rs takes them). */
function tableDiff(a, b) {
  const out = [];
  for (const t of TNDB_SCHEMA.formats.design.tables.filter((x) => x !== "meta")) {
    const cols = TNDB_SCHEMA.tables[t].map(([c]) => `"${c}"`).join(", ");
    const enc = (db) => new Set(rowsOf(db, `SELECT ${cols} FROM "${t}"`).map((r) => JSON.stringify(r.map((x) => (x instanceof Uint8Array ? [...x] : x)))));
    const x = enc(a.db), y = enc(b.db);
    const onlyA = [...x].filter((r) => !y.has(r)).length, onlyB = [...y].filter((r) => !x.has(r)).length;
    if (onlyA || onlyB) out.push({ table: t, onlyA, onlyB });
  }
  return out;
}

const RANGE_WORDS = { whole: "closes for the whole range", part: "closes for part of the range", fails: "fails for all of it", blocked: "blocked" };
export const closureWords = (c) => (c ? `${c.answer} · ${RANGE_WORDS[c.verdict] || c.verdict}` : "—");

/** Two designs, side by side. caseId: the case whose closures are compared (one both hold); evidence: the run evidence both are judged on. */
export function compareDesigns(a, b, { caseId = "", evidence = null } = {}) {
  const F = ["kind", "version", "at", "by", "fingerprint", "toolbox", "nodes", "groups"];
  const facts = F.map((k) => ({ what: k, a: str(a.facts[k]), b: str(b.facts[k]), differs: str(a.facts[k]) !== str(b.facts[k]) }));
  const groups = [...new Set([...Object.keys(a.used), ...Object.keys(b.used)])].sort()
    .filter((g) => a.used[g] !== b.used[g]).map((g) => ({ group: g, a: a.used[g] || "", b: b.used[g] || "" }));
  const nodes = compareNodes(a.nodes, b.nodes).filter((x) => x.change !== "same")
    .map((x) => ({ ...x, a: (a.nodes.get(x.id) || {}).value || "", b: (b.nodes.get(x.id) || {}).value || "" }));
  const cases = [...new Set([...a.cases.keys(), ...b.cases.keys()])].sort().map((k) => [a.cases.get(k), b.cases.get(k)])
    .filter(([x, y]) => !x || !y || x.value !== y.value || x.lo !== y.lo || x.hi !== y.hi)
    .map(([x, y]) => ({ case: (x || y).case, key: (x || y).key, unit: (x || y).unit, a: x || null, b: y || null }));
  let closures = [], adcs = null;
  const both = caseId && [...a.cases.values()].some((r) => r.case === caseId) && [...b.cases.values()].some((r) => r.case === caseId);
  if (both) {
    if (!a.hd) a.hd = readDesign(a.db);
    if (!b.hd) b.hd = readDesign(b.db);
    const ha = health(a.hd, caseId, evidence), hb = health(b.hd, caseId, evidence);
    const cb = new Map(hb.closures.map((c) => [c.id, c]));
    const ids = [...new Set([...ha.closures.map((c) => c.id), ...hb.closures.map((c) => c.id)])];
    const ca = new Map(ha.closures.map((c) => [c.id, c]));
    closures = ids.map((id) => ({ id, kpi: (ca.get(id) || cb.get(id)).kpi, a: ca.get(id) || null, b: cb.get(id) || null }))
      .filter((x) => !x.a || !x.b || x.a.answer !== x.b.answer || x.a.verdict !== x.b.verdict || x.a.why !== x.b.why);
    adcs = { a: ha.adcs, b: hb.adcs, closures: ha.closures.length };
  }
  return { facts, groups, nodes, cases, closures, adcs, caseId: both ? caseId : "", tables: tableDiff(a, b) };
}
