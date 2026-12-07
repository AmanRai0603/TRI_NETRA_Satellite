// see.js -- TRI-NETRA, Explore -> See and the Node workspace's read-only view (docs/S8_INVENTORY.md S8.3).
// The design database (format 3), read with sql.js whether it came from a file, a drive folder or the
// installed app's /v1/design/file: one code path. Nothing here changes the design.
//   loadDesign(db, meta)            what the screens need, read once from the open database
//   exploreView(model, go)          the search and the five views: Tree, Wires, Closures and loops, Cases, Groups and releases
//   nodeView(model, id, go)         one node, whole: values, method, wires, closures, loops, cases it feeds, release
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, badge, section, table, kv, tabs } from "./tn_ui.js";

const DASH = "—";
const show = (v) => (v === null || v === undefined || v === "" ? DASH : String(v));
const SHOWN = 200;

function rows(db, sql, params = []) {
  const st = db.prepare(sql);
  try { st.bind(params); const out = []; while (st.step()) out.push(st.get()); return out; } finally { st.free(); }
}
function tryRows(db, sql) { try { return rows(db, sql); } catch (e) { return []; } }
function json(text, fallback) { try { const v = JSON.parse(text); return v === null || v === undefined ? fallback : v; } catch (e) { return fallback; } }

/** Everything the See screens show, read once from the open database. */
export function loadDesign(db, meta) {
  const groups = rows(db, 'SELECT "id", "version", "fingerprint", "merged_at" FROM design_group ORDER BY "id"')
    .map(([id, version, fingerprint, mergedAt]) => ({ id, version, fingerprint, mergedAt }));
  const nodes = new Map();
  for (const [id, group, stage, layer, kind, label, release, content] of rows(db, 'SELECT "id", "group_id", "stage", "layer", "kind", "label", "release", "content" FROM design_node ORDER BY "id"')) {
    const doc = json(content, {});
    const body = doc.body || {};
    const blk = (body.block && body.block[0]) || [];
    const author = body.node && body.node.author;
    nodes.set(id, { id, group, stage, layer, kind, label, release, body, why: doc.why || [], sealed: doc.sealed_as || "",
      parent: blk[1] || null, perspective: blk[2] || "", behaviour: blk[3] || "", owner: blk[4] || author || "", estimate: blk[5] || "" });
  }
  const children = new Map();
  for (const n of nodes.values()) if (n.parent && nodes.has(n.parent)) { if (!children.has(n.parent)) children.set(n.parent, []); children.get(n.parent).push(n.id); }
  const edges = rows(db, 'SELECT "from_node", "to_node", "kind", "label" FROM edge ORDER BY "from_node", "to_node", "kind"')
    .map(([from, to, kind, label]) => ({ from, to, kind, label }));
  const cases = new Map();
  for (const r of rows(db, 'SELECT "case_id", "ord", "section", "key", "label", "unit", "value", "lo", "hi", "level", "note", "node" FROM design_case ORDER BY "case_id", "ord"')) {
    if (!cases.has(r[0])) cases.set(r[0], []);
    cases.get(r[0]).push({ ord: r[1], section: r[2], key: r[3], label: r[4], unit: r[5], value: r[6], lo: r[7], hi: r[8], level: r[9], note: r[10], node: r[11] });
  }
  const offered = new Map();
  for (const [node, output, unit, version, readers] of rows(db, 'SELECT "node", "output", "unit", "version", "readers" FROM catalogue_output ORDER BY "node", "output"')) {
    if (!offered.has(node)) offered.set(node, []);
    offered.get(node).push({ output, unit, version, readers });
  }
  const closures = [];
  for (const n of nodes.values()) for (const [id, requirement, achieved, sense, by, metric, campaign] of n.body.closure || []) closures.push({ id, node: n.id, requirement, achieved, sense, by, metric, campaign });
  const loops = [];
  const seen = new Set();
  for (const l of json(meta.loops, [])) { loops.push({ id: l.id, block: l.block, settles: l.settles || [], tolerance: l.tolerance, max: l.max_iterations, note: l.note || l.iterated || "" }); seen.add(`${l.block}/${l.id}`); }
  for (const n of nodes.values()) for (const [id, settles, tolerance, max, note] of n.body.loop || []) {
    if (!seen.has(`${n.id}/${id}`)) { loops.push({ id, block: n.id, settles: json(settles, []), tolerance, max, note: note || "" }); seen.add(`${n.id}/${id}`); }
  }
  const mounts = [];
  for (const n of nodes.values()) {
    const p = n.parent && nodes.get(n.parent);
    if (p && p.group !== n.group) mounts.push({ group: n.group, node: n.id, on: p.id, onGroup: p.group });
  }
  const perGroup = new Map();
  for (const g of groups) perGroup.set(g.id, { ids: [], releases: new Set(), owners: new Map() });
  for (const n of nodes.values()) {
    if (!perGroup.has(n.group)) perGroup.set(n.group, { ids: [], releases: new Set(), owners: new Map() });
    const p = perGroup.get(n.group);
    p.ids.push(n.id);
    if (n.release) p.releases.add(n.release);
    if (n.owner) p.owners.set(n.owner, (p.owners.get(n.owner) || 0) + 1);
  }
  return {
    meta, groups, nodes, children, edges, cases, offered, closures, loops, mounts, perGroup,
    refused: json(meta.refused, []), releasesUsed: json(meta.releases_used, {}),
    designRelease: tryRows(db, 'SELECT "version", "kind", "built_at", "built_by", "needs_application", "toolbox" FROM design_release'),
    integration: tryRows(db, 'SELECT "n", "at", "by", "release", "check", "result", "note" FROM integration_record ORDER BY "n"'),
    signatures: tryRows(db, 'SELECT "n", "role", "signer", "at", "statement" FROM key_signature ORDER BY "n"'),
    engineInputs: tryRows(db, 'SELECT COUNT(*) FROM engine_input')[0]?.[0] ?? 0,
    state: { query: "", group: groups.length ? groups[0].id : "" },
  };
}

// ------------------------------------------------------------------ small pieces
const nodeLink = (m, go, id) => (m.nodes.has(id) ? button(id, () => go(id), { kind: "quiet", title: `Open ${id}: ${m.nodes.get(id).label}` }) : show(id));
const nameOf = (m, id) => (m.nodes.has(id) ? m.nodes.get(id).label : DASH);
const clip = (s, n = 400) => { const t = show(s); return t.length > n ? `${t.slice(0, n)}… (${t.length - n} more characters)` : t; };

function rangeText(lo, hi) {
  const some = (v) => v !== null && v !== undefined && v !== "";
  if (!some(lo) && !some(hi)) return "none stated";
  if (!some(hi)) return `at least ${lo}`;
  if (!some(lo)) return `at most ${hi}`;
  return `${lo} to ${hi}`;
}

function ownersText(p) {
  if (!p || !p.owners.size) return "none named yet";
  return [...p.owners].map(([o, k]) => `${o} (${k})`).join(", ");
}

/** The tree of one group: its nodes by what they sit under, indented; a node under a block of another group is a root (a mount). */
function treeRows(m, groupId) {
  const mine = (m.perGroup.get(groupId) || { ids: [] }).ids;
  const inGroup = new Set(mine);
  const kids = new Map();
  const roots = [];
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

// ------------------------------------------------------------------ the views of Explore -> See
function treeTab(m, go) {
  const st = m.state;
  const holder = h("div", {});
  const pick = choice("Group", m.groups.map((g) => [g.id, `${g.id} (${(m.perGroup.get(g.id) || { ids: [] }).ids.length} nodes)`]),
    { value: st.group, testid: "see-group", help: "The group whose nodes are listed below, each under the block it sits under.", onChange: (v) => { st.group = v; draw(); } });
  function draw() {
    const g = m.groups.find((x) => x.id === st.group);
    const p = m.perGroup.get(st.group);
    const list = treeRows(m, st.group);
    fill(holder,
      g ? kv([["Release", `${g.version || DASH} (merged ${show(g.mergedAt)})`], ["Nodes", String(list.length)],
        ["Owners", ownersText(p)], ["Nodes come from", p && p.releases.size ? [...p.releases].join(", ") : DASH]]) : null,
      table([
        { label: "Node", render: (r) => h("span", {}, "  ".repeat(r.depth), nodeLink(m, go, r.id)) },
        { label: "Name", render: (r) => m.nodes.get(r.id).label },
        { label: "Kind", render: (r) => `${m.nodes.get(r.id).layer} ${m.nodes.get(r.id).kind}` },
        { label: "Behaviour", render: (r) => show(m.nodes.get(r.id).behaviour) },
        { label: "Owner", render: (r) => show(m.nodes.get(r.id).owner) },
        { label: "Release", render: (r) => show(m.nodes.get(r.id).release) },
      ], list, { testid: "tree", empty: "This group has no nodes in the design." }));
  }
  draw();
  return h("div", {}, pick.el, holder);
}

function wiresTab(m, go) {
  return h("div", {},
    h("p", { class: "tn-help" }, `${m.edges.length} wires. A wire runs from the node that gives a value to the node that reads it (or contributes to it).`),
    table([
      { label: "From", render: (e) => nodeLink(m, go, e.from) }, { label: "From name", render: (e) => nameOf(m, e.from) },
      { label: "To", render: (e) => nodeLink(m, go, e.to) }, { label: "To name", render: (e) => nameOf(m, e.to) },
      { label: "Kind", key: "kind" }, { label: "What it carries", render: (e) => show(e.label) },
    ], m.edges, { testid: "wires", empty: "No wires in this design." }));
}

function closuresTab(m, go) {
  return h("div", {},
    h("p", { class: "tn-help" }, "A closure sets a requirement against the value achieved, by analysis or by evidence."),
    table([
      { label: "Closure", render: (c) => nodeLink(m, go, c.node) },
      { label: "Requirement", render: (c) => nodeLink(m, go, c.requirement) }, { label: "Requirement name", render: (c) => nameOf(m, c.requirement) },
      { label: "Achieved", render: (c) => nodeLink(m, go, c.achieved) }, { label: "Achieved name", render: (c) => nameOf(m, c.achieved) },
      { label: "Sense", key: "sense" }, { label: "By", render: (c) => show(c.by) }, { label: "Metric", render: (c) => show(c.metric) }, { label: "Campaign", render: (c) => show(c.campaign) },
    ], m.closures, { testid: "closures", empty: "No closure is declared in this design." }),
    section("Loops", table([
      { label: "Loop", key: "id" }, { label: "On block", render: (l) => nodeLink(m, go, l.block) },
      { label: "Settles", render: (l) => l.settles.join(", ") || DASH }, { label: "Tolerance", render: (l) => show(l.tolerance) },
      { label: "At most iterations", render: (l) => show(l.max) }, { label: "How it is settled", render: (l) => show(l.note) },
    ], m.loops, { testid: "loops", empty: "No loop is declared in this design." })));
}

function casesTab(m, go) {
  const ids = [...m.cases.keys()];
  if (!ids.length) return banner("info", "No case in this design.", "The design holds no case the engine flies.");
  const st = m.state;
  if (!ids.includes(st.case)) st.case = ids[0];
  const holder = h("div", {});
  const pick = choice("Case", ids.map((id) => [id, `${id} (${m.cases.get(id).length} lines)`]),
    { value: st.case, testid: "see-case", help: "A case the engine flies: its lines as the case states them, with the node that declares each value.", onChange: (v) => { st.case = v; draw(); } });
  function draw() {
    fill(holder, table([
      { label: "Line", render: (l) => String(l.ord) }, { label: "Section", render: (l) => show(l.section) }, { label: "Key", mono: true, render: (l) => show(l.key) },
      { label: "Label", render: (l) => show(l.label) }, { label: "Unit", render: (l) => show(l.unit) }, { label: "Value", render: (l) => show(l.value) },
      { label: "Low", render: (l) => show(l.lo) }, { label: "High", render: (l) => show(l.hi) }, { label: "Level", render: (l) => show(l.level) },
      { label: "Note", render: (l) => show(l.note) }, { label: "Node", render: (l) => (l.node ? nodeLink(m, go, l.node) : "") },
    ], m.cases.get(st.case), { testid: "case-lines" }));
  }
  draw();
  return h("div", {}, pick.el, holder);
}

function groupsTab(m, go) {
  const d = m.meta;
  const rel = m.designRelease[0];
  const refusedText = (x) => (typeof x === "string" ? x : JSON.stringify(x));
  return h("div", {},
    kv([["Design", `${show(d.id)} (${show(d.design_kind)})`], ["Built", rel ? `${show(rel[2])} by ${show(rel[3])}` : DASH], ["Needs application", show(d.needs_application)],
      ["Toolbox", show(d.toolbox)], ["Engine inputs held", String(m.engineInputs)]]),
    h("div", { "data-testid": "refused-releases" }, m.refused.length
      ? banner("warn", "Releases refused.", `${m.refused.length} release(s) failed their checks and are not in this design: ${m.refused.map(refusedText).join("; ")}`)
      : banner("ok", "No release was refused.", "Every group's latest sealed release passed its checks and is in this design.")),
    section("Groups, who owns what, and the release each comes from", table([
      { label: "Group", key: "id" }, { label: "Version", render: (g) => show(g.version) },
      { label: "Nodes", render: (g) => String((m.perGroup.get(g.id) || { ids: [] }).ids.length) },
      { label: "Nodes come from", render: (g) => [...((m.perGroup.get(g.id) || { releases: new Set() }).releases)].join(", ") || DASH },
      { label: "Owners", render: (g) => ownersText(m.perGroup.get(g.id)) },
      { label: "Fingerprint", mono: true, render: (g) => show(g.fingerprint).slice(0, 12) }, { label: "Merged", render: (g) => show(g.mergedAt) },
    ], m.groups, { testid: "groups", empty: "No group in this design." })),
    section("Mounts", h("p", { class: "tn-help" }, "A group's block that sits under a block of another group: the place two groups meet."),
      table([{ label: "Group", key: "group" }, { label: "Block it mounts", render: (x) => nodeLink(m, go, x.node) },
        { label: "On block", render: (x) => nodeLink(m, go, x.on) }, { label: "Block's group", key: "onGroup" }],
      m.mounts, { testid: "mounts", empty: "No group mounts on another in this design." })),
    m.integration.length ? section("What integration checked", table([
      { label: "Release", render: (r) => show(r[3]) }, { label: "Check", render: (r) => show(r[4]) }, { label: "Result", render: (r) => show(r[5]) },
      { label: "By", render: (r) => show(r[2]) }, { label: "At", render: (r) => show(r[1]) }, { label: "Note", render: (r) => show(r[6]) },
    ], m.integration, { testid: "integration" })) : null,
    m.signatures.length ? section("Signatures", table([
      { label: "Role", render: (r) => show(r[1]) }, { label: "Signer", render: (r) => show(r[2]) }, { label: "At", render: (r) => show(r[3]) }, { label: "Said", render: (r) => show(r[4]) },
    ], m.signatures, { testid: "signatures" })) : null);
}

/** Explore -> See: the search, then the five views. */
export function exploreView(m, go) {
  const st = m.state;
  const hits = h("div", {});
  const count = h("p", { "data-testid": "see-count", "aria-live": "polite" }, "");
  function find() {
    const q = st.query.trim().toLowerCase();
    if (!q) { fill(count, "Type part of a node's name or key to find it."); fill(hits); return; }
    const found = [];
    for (const n of m.nodes.values()) if (n.id.toLowerCase().includes(q) || (n.label || "").toLowerCase().includes(q)) found.push(n);
    fill(count, `${found.length} found${found.length > SHOWN ? ` (the first ${SHOWN} are shown; type more to narrow it)` : ""}`);
    fill(hits, table([
      { label: "Node", render: (n) => nodeLink(m, go, n.id) }, { label: "Name", key: "label" }, { label: "Group", key: "group" },
      { label: "Behaviour", render: (n) => show(n.behaviour) }, { label: "Release", render: (n) => show(n.release) },
    ], found.slice(0, SHOWN), { testid: "see-hits", empty: "No node has that in its name or key." }));
  }
  const search = field("Find a node by name or key", { testid: "see-search", value: st.query, placeholder: "for example: ring, gf_0",
    help: "Part of a node's name or key; every node of the design that has it is listed, and one opens on its own page.", onInput: (v) => { st.query = v; find(); } });
  find();
  const views = tabs([["Tree", () => treeTab(m, go)], ["Wires", () => wiresTab(m, go)], ["Closures and loops", () => closuresTab(m, go)],
    ["Cases", () => casesTab(m, go)], ["Groups and releases", () => groupsTab(m, go)]], { testid: "see-views" });
  return h("div", { "data-testid": "see" },
    h("p", {}, `${m.groups.length} groups, ${m.nodes.size} nodes, ${m.edges.length} wires, ${m.cases.size} case(s). Everything here is read-only.`),
    search.el, count, hits, views.el);
}

// ------------------------------------------------------------------ one node, read-only
function valueRows(m, n) {
  const b = n.body;
  const content = new Map();
  for (const [s, f, v, o] of b.content || []) content.set(`${s}/${f}`, { v, o });
  const ports = new Map();
  for (const p of b.port || []) ports.set(`${p[1]}/${p[0]}`, p);
  const stated = content.get("value/number");
  const src = content.get("value/source");
  const outs = b.output || [];
  const out = [];
  const used = new Set();
  for (const [name, unit, lo, hi, rl, ru] of outs) {
    const p = ports.get(`out/${name}`);
    used.add(`out/${name}`);
    const own = outs.length === 1 && stated;
    const where = own ? [src && src.v, (src || stated).o].filter(Boolean) : [];
    out.push({ name, dir: "gives", value: own ? stated.v : null, unit, state: p ? p[3] : null, maturity: p ? p[4] : null, range: rangeText(lo, hi),
      source: where.length ? `${where[0]}${where[1] ? ` (${where[1]})` : ""}` : n.behaviour === "method" ? "calculated by its method" : ((content.get("output/unit") || content.get("identity/label") || {}).o || null),
      why: [rl && `below: ${rl}`, ru && `above: ${ru}`].filter(Boolean).join("; "), owner: p ? p[6] : null });
  }
  for (const [name, from, unit] of b.input || []) {
    const p = ports.get(`in/${name}`);
    used.add(`in/${name}`);
    out.push({ name, dir: "reads", value: null, unit, state: p ? p[3] : null, maturity: p ? p[4] : null, range: "none stated", source: `from ${show(from)}`, why: "", owner: p ? p[6] : null });
  }
  for (const [k, p] of ports) if (!used.has(k)) out.push({ name: p[0], dir: p[1] === "out" ? "gives" : "reads", value: null, unit: null, state: p[3], maturity: p[4], range: "none stated", source: null, why: "", owner: p[6] });
  return out;
}

/** One node, whole, read-only; a node that is not in the design is named. */
export function nodeView(m, id, go) {
  const n = m.nodes.get(id);
  if (!n) return h("div", { "data-testid": "node-missing" }, banner("warn", "No such node.", `${id} is not in this design. It may be in a group whose release was refused, or spelled differently; search for it in Explore.`));
  const b = n.body;
  const content = (b.content || []);
  const pseudo = content.find((c) => c[0] === "code" && c[1] === "pseudocode");
  const parent = n.parent && m.nodes.get(n.parent);
  const reads = m.edges.filter((e) => e.to === id), feeds = m.edges.filter((e) => e.from === id);
  const wireTable = (list, side, testid) => table([
    { label: side, render: (e) => nodeLink(m, go, side === "From" ? e.from : e.to) }, { label: "Name", render: (e) => nameOf(m, side === "From" ? e.from : e.to) },
    { label: "Kind", key: "kind" }, { label: "What it carries", render: (e) => show(e.label) },
  ], list, { testid, empty: side === "From" ? "Nothing is wired into this node." : "Nothing reads this node." });
  const stated = content.find((c) => c[0] === "value" && c[1] === "number");
  return h("div", { "data-testid": "node-view" },
    section(n.label,
      kv([["Key", h("span", { class: "tn-mono", "data-testid": "node-title" }, n.id)], ["Group", h("span", { "data-testid": "node-group" }, n.group)],
        ["Stage", show(n.stage)], ["Kind", `${n.layer} ${n.kind}`], ["Behaviour", show(n.behaviour)], ["Perspective", show(n.perspective)],
        ["Sits under", parent ? nodeLink(m, go, parent.id) : DASH], ["Owner", show(n.owner)],
        ["Release", h("span", { "data-testid": "node-release" }, show(n.release))], ["Signed", badge(n.sealed || "unknown", n.sealed === "unconfirmed" ? "warn" : "ok")],
        stated ? ["Stated value", String(stated[2])] : null].filter(Boolean)),
      parent && parent.group !== n.group ? banner("info", "A mount.", `This node sits under ${parent.id} (${parent.label}) of group ${parent.group}: the place the two groups meet.`) : null),
    section("Values", table([
      { label: "Name", mono: true, key: "name" }, { label: "Direction", key: "dir" }, { label: "Value", render: (r) => show(r.value) }, { label: "Unit", render: (r) => show(r.unit) },
      { label: "State", render: (r) => show(r.state) }, { label: "Maturity", render: (r) => show(r.maturity) }, { label: "Range", key: "range" },
      { label: "Source", render: (r) => show(r.source) }, { label: "Why that range", render: (r) => show(r.why) }, { label: "Owner", render: (r) => show(r.owner) },
    ], valueRows(m, n), { testid: "node-values", empty: "This node gives and reads no value." })),
    section("Method", pseudo
      ? h("div", { class: "tn-code", "data-testid": "node-method", tabindex: "0" }, String(pseudo[2]))
      : h("p", { "data-testid": "node-nomethod" }, `This node has no pseudocode: its behaviour is ${show(n.behaviour)}.`),
    pseudo ? h("p", { class: "tn-help" }, `Source: ${show(pseudo[3])}. Read-only here.`) : null),
    section("Reads", wireTable(reads, "From", "node-reads")),
    section("Is read by", wireTable(feeds, "To", "node-feeds")),
    (m.offered.get(id) || []).length ? section("Offered to other groups", table([
      { label: "Output", key: "output" }, { label: "Unit", render: (o) => show(o.unit) }, { label: "Version", render: (o) => show(o.version) }, { label: "Read by", render: (o) => show(o.readers) },
    ], m.offered.get(id), { testid: "node-offered" })) : null,
    m.closures.some((c) => c.node === id || c.requirement === id || c.achieved === id) ? section("Closure", table([
      { label: "Requirement", render: (c) => nodeLink(m, go, c.requirement) }, { label: "Achieved", render: (c) => nodeLink(m, go, c.achieved) }, { label: "Sense", key: "sense" },
      { label: "By", render: (c) => show(c.by) }, { label: "Metric", render: (c) => show(c.metric) }, { label: "Campaign", render: (c) => show(c.campaign) },
    ], m.closures.filter((c) => c.node === id || c.requirement === id || c.achieved === id), { testid: "node-closures" })) : null,
    m.loops.some((l) => l.block === id) ? section("Loop", table([
      { label: "Loop", key: "id" }, { label: "Settles", render: (l) => l.settles.join(", ") || DASH }, { label: "Tolerance", render: (l) => show(l.tolerance) }, { label: "How it is settled", render: (l) => show(l.note) },
    ], m.loops.filter((l) => l.block === id), { testid: "node-loops" })) : null,
    (m.children.get(id) || []).length ? section("Sits above", h("p", {}, (m.children.get(id) || []).map((c) => nodeLink(m, go, c)))) : null,
    (b.fixture || []).length ? section("Expected values from outside the code", table([
      { label: "Name", render: (f) => show(f[0]) }, { label: "Inputs", mono: true, render: (f) => clip(f[1], 200) }, { label: "Expected", render: (f) => show(f[2]) },
      { label: "Tolerance", render: (f) => show(f[3]) }, { label: "Source", render: (f) => clip(f[4], 200) },
    ], b.fixture, { testid: "node-fixtures" })) : null,
    n.why.length ? section("Why it is as it is", h("ul", {}, n.why.map((w) => h("li", {}, clip(w, 600))))) : null,
    section("Everything written on it", table([
      { label: "Part", key: "s" }, { label: "Field", mono: true, key: "f" }, { label: "Value", render: (r) => clip(r.v) }, { label: "Where it comes from", render: (r) => show(r.o) },
    ], content.filter((c) => !(c[0] === "code" && c[1] === "pseudocode")).map(([s, f, v, o]) => ({ s, f, v, o })), { testid: "node-content" })));
}
