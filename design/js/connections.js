// connections.js -- TRI-NETRA 3.0, Connections (docs/PLAN_3_0.md, workstream C, C3): how the design's nodes are wired.
//   the group N2: one row and one column per group; a cell is the number of wires from the row's group to the column's group,
//     coloured by the worst health of the nodes those wires feed (health.js's order, its word shown too), in the case chosen;
//   the node N2 of one group: every node of the group, the same way, with the wires to and from other groups counted beside it;
//   the node graph: the nodes 1 to 3 wires upstream and downstream of one node, with the closures and loops among them;
//   the impact overlay: a value typed here, for one field of one node (nothing is written), worked out by the live impact the
//     node editor uses (ease.js liveImpact, health.js underneath); every node and closure it moves is marked on the N2s and the graph.
//
// The contract every 3.0 screen keeps with the shell:
//   SCREEN = { id, label, workstream, what }: its place on the rail (id is also its data-screen and its testid, screen-<id>);
//   view(ctx) returns the screen's element. ctx is the shell's: { design (the open design, see.js's model, or null), db (its
//   sql.js database, or null), SQL, mode ("page" | "app"), identity, groups, drive (the drive the editing code writes, or null),
//   go(nodeKey) (open a node's page), show(screenId) (open another screen of the rail), screen(name) (name the screen for its
//   tour and guide), rolesOf (mywork.js's), chapter (the chapter a search chose, or null), rerender() (draw this screen again) }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, section, banner, button, field, choice, table, badge, toolbar, graph } from "./tn_ui.js";
import { readDesign, health, ORDER } from "./health.js";
import { liveImpact } from "./ease.js";

export const SCREEN = { id: "connections", label: "Connections", workstream: "C",
  what: "The group N2 and each group's node N2, a node's graph upstream and downstream with its closures and loops, and the impact of a change drawn over them." };

const KIND = { fails: "error", refused: "error", blocked: "warn", open: "warn", unproven: "", tight: "warn", closes: "ok" };
const worst = (a, b) => (!a ? b : !b ? a : ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b);
export const DEPTHS = [1, 2, 3];

const hdOf = (m) => { if (!m.hd) m.hd = readDesign(m.db); return m.hd; };

/** The health map of a case, kept with the design as Explore, Health keeps it ({ bundle, result | error }). */
function healthOf(m, caseId) {
  const hit = m.healthCache.get(caseId);
  if (hit && hit.bundle === m.evidence.bundle) return hit;
  const r = { bundle: m.evidence.bundle };
  try { r.result = health(hdOf(m), caseId, m.evidence.bundle); } catch (e) { r.error = e && e.message ? e.message : String(e); }
  m.healthCache.set(caseId, r);
  return r;
}

/** The group N2: { groups, cells: Map("a>b" -> { n, health }), total, inside }. health: the worst of the nodes the wires feed. */
export function groupN2(m, healthById = null) {
  const groups = m.groups.map((g) => g.id);
  for (const n of m.nodes.values()) if (!groups.includes(n.group)) groups.push(n.group);
  const cells = new Map();
  let total = 0, inside = 0;
  for (const e of m.edges) {
    const a = m.nodes.get(e.from), b = m.nodes.get(e.to);
    if (!a || !b) continue;
    const k = `${a.group}>${b.group}`;
    const c = cells.get(k) || { n: 0, health: null, to: new Set() };
    c.n++; c.to.add(e.to);
    if (healthById) c.health = worst(c.health, healthById.get(e.to));
    cells.set(k, c);
    total++; if (a.group === b.group) inside++;
  }
  return { groups, cells, total, inside };
}

/** The node N2 of one group: { ids, cells: Map("a>b" -> { n, health }), inside, comeIn, goOut }. */
export function nodeN2(m, group, healthById = null) {
  const ids = [...m.nodes.values()].filter((n) => n.group === group).map((n) => n.id);
  const mine = new Set(ids);
  const cells = new Map();
  let inside = 0, comeIn = 0, goOut = 0;
  for (const e of m.edges) {
    const a = mine.has(e.from), b = mine.has(e.to);
    if (a && b) {
      const k = `${e.from}>${e.to}`;
      const c = cells.get(k) || { n: 0, health: null };
      c.n++;
      if (healthById) c.health = worst(c.health, healthById.get(e.to));
      cells.set(k, c);
      inside++;
    } else if (b) comeIn++;
    else if (a) goOut++;
  }
  return { ids, cells, inside, comeIn, goOut };
}

/** The nodes within `depth` wires of a node: { up: [[ids at 1], [at 2], ...], down: [...], edges among them }. */
export function neighbourhood(m, id, depth) {
  const step = (from, dir) => {
    const levels = [], seen = new Set([id]);
    let front = [id];
    for (let d = 0; d < depth; d++) {
      const next = new Set();
      for (const x of front) for (const e of m.edges) {
        const y = dir === "up" ? (e.to === x ? e.from : null) : (e.from === x ? e.to : null);
        if (y && !seen.has(y) && m.nodes.has(y)) { seen.add(y); next.add(y); }
      }
      if (!next.size) break;
      levels.push([...next].sort());
      front = [...next];
    }
    return levels;
  };
  const up = step(id, "up"), down = step(id, "down");
  const all = new Set([id, ...up.flat(), ...down.flat()]);
  return { up, down, all, edges: m.edges.filter((e) => all.has(e.from) && all.has(e.to)) };
}

/** The fields of a node a test value can be typed for: its content rows that hold a short value (not its code, text or tables). */
export function editableFields(m, id) {
  const n = hdOf(m).nodes.get(id);
  if (!n) return [];
  return Object.entries(n.content).filter(([k, v]) => !/^(code|explain|table|data)\b/.test(k) && (v === null || v === undefined || String(v).length <= 120))
    .map(([k]) => k).sort();
}

const show = (v) => (v === null || v === undefined || v === "" ? "none" : String(v));
const hb = (c) => (c ? badge(c, KIND[c] || "") : badge("no health", ""));

export function view(ctx) {
  const m = ctx && ctx.design;
  if (!m) {
    return h("div", { "data-testid": "screen-connections" },
      section(SCREEN.label, h("p", {}, SCREEN.what), banner("info", "No design is open.", "Open a design above first: Connections draws its wires.")));
  }
  const cases = [...m.cases.keys()].filter((c) => c !== "case_template");
  const st = m.connections || (m.connections = { caseId: cases[0] || "", group: null, node: null, depth: 3, edit: null, impact: null });
  if (st.caseId && !cases.includes(st.caseId)) st.caseId = cases[0] || "";
  const root = h("div", { "data-testid": "screen-connections" });
  const draw = () => fill(root, ...body(ctx, m, st, cases, draw));
  draw();
  return root;
}

function body(ctx, m, st, cases, draw) {
  const got = st.caseId ? healthOf(m, st.caseId) : null;
  const healthById = got && got.result ? new Map(got.result.nodes.map((n) => [n.id, n.health])) : null;
  const moved = impactSets(st.impact);
  const out = [];
  const pick = cases.length ? choice("Case", cases.map((c) => [c, c]), { value: st.caseId, testid: "conn-case",
    help: "The case the colours and the impact are worked out in (health.js, as Explore, Health).", onChange: (v) => { st.caseId = v; st.impact = null; draw(); } }) : null;
  out.push(section(SCREEN.label,
    h("p", {}, "How the design's nodes are wired: a wire runs from the node that gives a value to the node that reads it. Each cell counts wires; its colour is the worst health of the nodes those wires feed."),
    pick ? pick.el : banner("info", "No case in this design.", "The colours need a case: the counts are shown without them."),
    got && got.error ? banner("warn", "The health map cannot be worked out for this case.", got.error) : null,
    legend()));
  out.push(groupSection(m, st, healthById, moved, draw));
  if (st.group) out.push(nodeN2Section(m, st, healthById, moved, draw));
  if (st.node) out.push(graphSection(ctx, m, st, healthById, moved, got, draw));
  out.push(impactSection(m, st, draw));
  return out;
}

function legend() {
  return h("p", { class: "tn-help", "data-testid": "conn-legend" }, "Health, worst first: ", ORDER.map((c) => [hb(c), " "]),
    " A cell marked ", badge("moves", "error"), " holds a wire into a node the test value below moves.");
}

/** What a test value moves, as sets: the node typed into, the other nodes, the closures. */
function impactSets(L) {
  const nodes = new Set(), closures = new Set();
  if (L && L.node) { for (const n of L.nodes) nodes.add(n.id); for (const c of L.closures) closures.add(c.id); }
  return { nodes, closures, edited: L && L.node ? L.nodeId : null };
}

function cell(c, movedHere) {
  if (!c) return h("td", { class: "tn-n2-cell" }, "");
  return h("td", { class: `tn-n2-cell tn-n2-${c.health || "none"}${movedHere ? " tn-n2-moved" : ""}`, title: `${c.n} wire(s); worst health of what they feed: ${c.health || "not worked out"}${movedHere ? "; the test value moves a node they feed" : ""}`,
    "data-n": c.n, "data-health": c.health || "", "data-moved": movedHere ? "1" : null }, String(c.n), movedHere ? "*" : "");
}

function groupSection(m, st, healthById, moved, draw) {
  const G = groupN2(m, healthById);
  const head = h("tr", {}, h("th", { scope: "col" }, "from \\ to"), G.groups.map((g) => h("th", { scope: "col", class: "tn-n2-col" }, g)));
  const rows = G.groups.map((a) => h("tr", {}, h("th", { scope: "row" }, button(a, () => { st.group = a; draw(); }, { kind: st.group === a ? "primary" : "quiet", testid: `conn-group-${a}`, title: `${a}: open its node N2` })),
    G.groups.map((b) => { const c = G.cells.get(`${a}>${b}`); return cell(c, c && [...c.to].some((t) => moved.nodes.has(t) || t === moved.edited)); })));
  return section("Group N2",
    h("p", { "data-testid": "conn-n2-total" }, `${G.total} wires in all: ${G.inside} inside a group, ${G.total - G.inside} between groups; ${G.groups.length} groups.`),
    h("p", { class: "tn-help" }, "A row is the group the wires leave, a column the group they reach; the diagonal is the wires inside a group. Pick a group to open its node N2."),
    h("div", { class: "tn-n2-wrap" }, h("table", { class: "tn-n2", "data-testid": "conn-n2" }, h("thead", {}, head), h("tbody", {}, rows))));
}

function nodeN2Section(m, st, healthById, moved, draw) {
  const N = nodeN2(m, st.group, healthById);
  const mark = (id) => moved.nodes.has(id) || id === moved.edited;
  const head = h("tr", {}, h("th", { scope: "col" }, "from \\ to"), N.ids.map((id) => h("th", { scope: "col", class: "tn-n2-col", title: (m.nodes.get(id) || {}).label || id }, id)));
  const rows = N.ids.map((a) => h("tr", {}, h("th", { scope: "row" }, button(a, () => { st.node = a; draw(); }, { kind: st.node === a ? "primary" : "quiet", testid: "conn-pick-node", title: `${(m.nodes.get(a) || {}).label || a}: open its graph` }),
    mark(a) ? [" ", badge("moves", "error")] : null),
    N.ids.map((b) => { const c = N.cells.get(`${a}>${b}`); return cell(c, c && mark(b)); })));
  return section(`Node N2: ${st.group}`,
    h("p", { "data-testid": "conn-node-n2-total" }, `${N.ids.length} nodes; ${N.inside} wires inside ${st.group}, ${N.comeIn} come in from other groups, ${N.goOut} go out to them.`),
    toolbar(button("Close the node N2", () => { st.group = null; draw(); }, { kind: "quiet", testid: "conn-group-close" })),
    h("p", { class: "tn-help" }, "Every node of the group, the ones with no wire too. Pick a node to open its graph."),
    h("div", { class: "tn-n2-wrap" }, h("table", { class: "tn-n2", "data-testid": "conn-node-n2" }, h("thead", {}, head), h("tbody", {}, rows))));
}

function graphSection(ctx, m, st, healthById, moved, got, draw) {
  const id = st.node;
  const nb = neighbourhood(m, id, st.depth);
  const kindOf = (x) => [x === id ? "selected" : "", healthById && healthById.get(x) ? `h-${healthById.get(x)}` : "", moved.nodes.has(x) || x === moved.edited ? "moved" : ""].join(" ").trim();
  const box = (x) => ({ id: x, label: `${x}${moved.nodes.has(x) || x === moved.edited ? " *" : ""} ${(m.nodes.get(x) || {}).label || ""}`.trim(), kind: kindOf(x) });
  const columns = [
    ...nb.up.map((ids, i) => ({ label: `${i + 1} up`, nodes: ids.map(box) })).reverse(),
    { label: "this node", nodes: [box(id)] },
    ...nb.down.map((ids, i) => ({ label: `${i + 1} down`, nodes: ids.map(box) })),
  ];
  const depth = choice("Levels each way", DEPTHS.map((d) => [String(d), String(d)]), { value: String(st.depth), testid: "conn-depth",
    help: "How many wires upstream (what it reads) and downstream (what reads it) are drawn.", onChange: (v) => { st.depth = Number(v); draw(); } });
  const closures = got && got.result ? got.result.closures.filter((c) => nb.all.has(c.id) || nb.all.has(c.achieved) || nb.all.has(c.requirement)) : [];
  const loops = m.loops.filter((l) => nb.all.has(l.block) || (l.settles || []).some((s) => nb.all.has(s)));
  const n = m.nodes.get(id) || {};
  return section(`Node graph: ${id}`,
    h("p", { "data-testid": "conn-graph-count" }, `${n.label || id} (${n.group || "no group"}): ${nb.up.flat().length} node(s) upstream and ${nb.down.flat().length} downstream within ${st.depth} wire(s); ${nb.edges.length} wires among them.`),
    toolbar(depth.el, button("Open its page", () => ctx.go(id), { testid: "conn-node-page" }), button("Close the graph", () => { st.node = null; draw(); }, { kind: "quiet", testid: "conn-graph-close" })),
    graph(columns, nb.edges, { onNode: (x) => { st.node = x; draw(); }, testid: "conn-graph" }),
    h("h3", {}, "Closures among them"),
    table([{ key: "id", label: "Closure", mono: true }, { label: "Answer", render: (c) => show(c.answer) }, { label: "Range", render: (c) => show(c.verdict) },
      { label: "Test value", render: (c) => (moved.closures.has(c.id) ? badge("moves", "error") : "") }],
      closures, { testid: "conn-graph-closures", empty: got && got.result ? "No closure among these nodes." : "Pick a case above to see the closures." }),
    h("h3", {}, "Loops among them"),
    table([{ key: "id", label: "Loop", mono: true }, { key: "block", label: "Block", mono: true }, { label: "Settles", render: (l) => (l.settles || []).join(", ") }, { label: "Tolerance", render: (l) => show(l.tolerance) }],
      loops, { testid: "conn-graph-loops", empty: "No loop among these nodes." }));
}

function impactSection(m, st, draw) {
  const e = st.edit || (st.edit = { node: st.node || "", field: "", value: "" });
  const fieldsBox = h("div", {});
  const result = h("div", { "data-testid": "conn-impact" });
  const drawFields = () => {
    const keys = e.node && m.nodes.has(e.node) ? editableFields(m, e.node) : [];
    if (!keys.includes(e.field)) e.field = keys[0] || "";
    const cur = keys.length ? hdOf(m).nodes.get(e.node).content[e.field] : null;
    fill(fieldsBox, keys.length
      ? [choice("Field", keys.map((k) => [k, k]), { value: e.field, testid: "conn-edit-field", help: `Today it holds: ${show(cur)}.`, onChange: (v) => { e.field = v; drawFields(); } }).el]
      : h("p", { class: "tn-help", "data-testid": "conn-edit-nofield" }, e.node ? (m.nodes.has(e.node) ? `${e.node} has no field a value can be typed for.` : `There is no node ${e.node} in this design.`) : "Type a node's key first."));
  };
  drawFields();
  const nodeF = field("Node", { value: e.node, testid: "conn-edit-node", mono: true, placeholder: "for example: gc_2", help: "The node's key; its fields are listed below.", onChange: (v) => { e.node = v.trim(); drawFields(); } });
  const valueF = field("Test value", { value: e.value, testid: "conn-edit-value", help: "What the field would hold. Nothing is written: the design is worked out with it, and what it moves is marked above.", onInput: (v) => { e.value = v; } });
  const work = () => {
    if (!st.caseId) { fill(result, banner("info", "", "The impact needs a case, and this design has none.")); return; }
    if (!e.node || !e.field) { fill(result, banner("warn", "Not worked out.", "Type a node's key and pick one of its fields.")); return; }
    const L = liveImpact(m, e.node, { [e.field]: e.value }, st.caseId);
    st.impact = L.node ? { ...L, nodeId: e.node } : L;
    if (L.node && !st.node) st.node = e.node;
    draw();
  };
  const clear = () => { st.impact = null; draw(); };
  const L = st.impact;
  if (L && !L.node) fill(result, banner("info", "", L.why));
  else if (L) {
    fill(result,
      h("p", { "data-testid": "conn-impact-answer" }, `${L.nodeId} in ${L.case}: its answer ${show(L.node.after)}${L.node.before !== L.node.after ? ` (it was ${show(L.node.before)})` : ""}; its health ${L.node.health}${L.node.was && L.node.was !== L.node.health ? ` (it was ${L.node.was})` : ""}.`),
      h("p", { "data-testid": "conn-impact-count" }, `It moves ${L.nodes.length} other node(s) and ${L.closures.length} closure(s); each is marked above.`),
      table([{ key: "id", label: "Node it moves", mono: true }, { label: "Was", render: (r) => show(r.before) }, { label: "Now", render: (r) => show(r.after) }, { label: "Health", render: (r) => (r.was === r.health ? r.health : `${r.was} → ${r.health}`) }],
        L.nodes, { testid: "conn-impact-nodes", empty: "No other node moves." }),
      table([{ key: "id", label: "Closure it moves", mono: true }, { label: "Was", render: (r) => `${show(r.was)}${r.before ? ` (${r.before})` : ""}` }, { label: "Now", render: (r) => `${show(r.answer)}${r.after ? ` (${r.after})` : ""}` }],
        L.closures, { testid: "conn-impact-closures", empty: "No closure moves." }));
  }
  return section("Impact of a test value",
    h("p", {}, "Type a value for one field of one node: the design is worked out with it, as the node editor's live view does, and every node and closure it moves is marked on the N2s and the graph. Nothing is written."),
    nodeF.el, fieldsBox, valueF.el,
    toolbar(button("Work it out", work, { kind: "primary", testid: "conn-edit-go" }), L ? button("Clear the overlay", clear, { kind: "quiet", testid: "conn-edit-clear" }) : null),
    result);
}
