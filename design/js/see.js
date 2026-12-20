// see.js -- TRI-NETRA, Explore -> See and the Node workspace's read-only view (docs/S8_INVENTORY.md S8.3).
// The design database (format 3), read with sql.js whether it came from a file, a drive folder or the
// installed app's /v1/design/file: one code path. Nothing here changes the design.
//   loadDesign(db, meta)            what the screens need, read once from the open database
//   exploreView(model, go, ctx)     the search and the seven views: Tree, Wires, Closures and loops, Cases, Health, Run, Groups and releases
//                                   (Run is S8.5: run.js; ctx.mode is "app" or "page", ctx.fingerprint the open design's)
//                                   (Health is S8.4: health.js, run here on the open database; ctx.screen(name) says which tour applies)
//   nodeView(model, id, go)         one node, whole: values, method, wires, closures, loops, cases it feeds, release
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, fileButton, field, choice, banner, badge, section, table, kv, tabs } from "./tn_ui.js";
import { readDesign, health, walk, rootOf, ORDER } from "./health.js";
import { runTab } from "./run.js";
import { variationTab } from "./variation_view.js";
import { flightTab } from "./flight.js";
import { releasedTab } from "./compare_view.js";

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
    db, evidence: { bundle: null, from: "" }, healthCache: new Map(),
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

// ------------------------------------------------------------------ Health: the map, the trace to cause, the range verdict and tornado
const HEALTH = {
  fails: ["error", "✕", "a closure it decides does not hold"],
  refused: ["error", "✕", "it refused: its value is outside its own range, or its method stopped"],
  blocked: ["warn", "■", "it cannot run: a node it reads has no value; it names that node"],
  open: ["warn", "○", "not decided yet: an open block, a value nobody states yet, or evidence no run gives yet"],
  unproven: ["", "?", "its release is not signed by a person (a converted baseline), or its cases are not reproduced"],
  tight: ["warn", "▲", "it closes, but only for part of the range its inputs may still take"],
  closes: ["ok", "✓", "answered, and every closure it feeds holds"],
};
export const healthBadge = (c) => badge(`${HEALTH[c][1]} ${c}`, HEALTH[c][0]);
const RANGE_WORDS = { whole: "closes for the whole range", part: "closes for part of the range", fails: "fails for all of it", blocked: "blocked" };
const NO_EVIDENCE = "The closures and the health map judge the runs of a case (the design loop's Monte Carlo, the edge campaigns, the sensitivity studies). The design database does not hold them: the installed application serves them, or you can open the evidence files (python3 tools/evidence_files.py bundle CASE --out FILE makes them). Until then every row that needs a run says 'evidence not in the opened design', by name.";
const fmt4 = (v) => (v === null || v === undefined ? DASH : String(Number(Number(v).toPrecision(4))));

export function healthOf(m, caseId) {
  const hit = m.healthCache.get(caseId);
  if (hit && hit.bundle === m.evidence.bundle) return hit;
  if (!m.hd) m.hd = readDesign(m.db);
  const r = { bundle: m.evidence.bundle };
  try { r.result = health(m.hd, caseId, m.evidence.bundle); } catch (e) { if (e && e.constructor && e.constructor.name === "Refused") r.error = e.message; else throw e; }
  m.healthCache.set(caseId, r);
  return r;
}

function healthTab(m, go, ctx) {
  const ids = [...m.cases.keys()].filter((c) => c !== "case_template");
  if (!ids.length) return banner("info", "No case in this design.", "The health map is worked out for a case: this design holds none.");
  const st = m.state;
  if (!ids.includes(st.healthCase)) st.healthCase = ids[0];
  const holder = h("div", {});
  const pick = choice("Case", ids.map((id) => [id, id]), { value: st.healthCase, testid: "health-case",
    help: "The case the health map is worked out for: its stated values, and the runs that judge it.", onChange: (v) => { st.healthCase = v; st.healthClosure = null; draw(); } });
  const loadFile = async (files) => {
    const f = files[0];                       // the list is emptied once the picker is reset: keep the file
    try {
      const j = JSON.parse(await f.text());
      if (!j || typeof j !== "object" || !j.files || typeof j.files !== "object") throw new Error("it is not an evidence file: it has no files");
      m.evidence = { bundle: j, from: f.name };
      draw();
    } catch (e) { fill(holder, banner("error", "Not opened.", `${f.name}: ${e.message}`)); }
  };
  const open = h("div", { class: "tn-stack" }, fileButton("Open evidence files…", loadFile, { accept: ".json", testid: "health-evidence-file" }),
    h("p", { class: "tn-help" }, "The runs that judge a case, as python3 tools/evidence_files.py bundle CASE writes them; the installed application serves them itself."));
  function draw() {
    const caseId = st.healthCase;
    const got = healthOf(m, caseId);
    const evBanner = m.evidence.bundle
      ? banner("ok", "Run evidence loaded.", `From ${m.evidence.from || "the evidence files"}: ${Object.keys(m.evidence.bundle.files).length} files.`)
      : banner("info", "No run evidence.", NO_EVIDENCE);
    if (got.error) { fill(holder, evBanner, banner("error", "The health map cannot be worked out.", got.error)); return; }
    const r = got.result;
    const count = {};
    for (const n of r.nodes) count[n.health] = (count[n.health] || 0) + 1;
    const rows = ORDER.map((c) => ({ c, n: count[c] || 0 }));
    const detail = h("div", { "data-testid": "health-trace" });
    const showClosure = (c) => { st.healthClosure = c.id; fill(detail, traceView(m, go, r, c)); };
    const filter = choice("Show nodes that", [["bad", "fail, refuse, are blocked or tight"], ...ORDER.map((c) => [c, c]), ["all", "(every node)"]],
      { value: st.healthFilter || "bad", testid: "health-filter", help: "Which nodes are listed below: the worst first, or every node of one health.", onChange: (v) => { st.healthFilter = v; list(); } });
    const find = field("Narrow the list by name or key", { testid: "health-find", value: st.healthFind || "", placeholder: "for example: p1a_0",
      help: "Part of a node's name or key; only the nodes of the health chosen above that have it are listed.", onInput: (v) => { st.healthFind = v; list(); } });
    const nodes = h("div", {});
    function list() {
      const f = st.healthFilter || "bad";
      const q = (st.healthFind || "").trim().toLowerCase();
      const found = r.nodes.filter((n) => (f === "all" ? true : f === "bad" ? ["fails", "refused", "blocked", "tight"].includes(n.health) : n.health === f)
        && (!q || n.id.toLowerCase().includes(q) || (n.label || "").toLowerCase().includes(q)))
        .sort((a, b) => ORDER.indexOf(a.health) - ORDER.indexOf(b.health));
      fill(nodes, h("p", { "data-testid": "health-nodes-count", "aria-live": "polite" }, `${found.length} node(s)${found.length > SHOWN ? ` (the first ${SHOWN} are shown)` : ""}`),
        table([{ label: "Node", render: (n) => nodeLink(m, go, n.id) }, { label: "Name", key: "label" }, { label: "Group", key: "group" },
          { label: "Health", render: (n) => healthBadge(n.health) }, { label: "Why", render: (n) => clip(n.why[0], 160) },
          { label: "Caused by", render: (n) => (n.cause.length ? n.cause.map((x) => nodeLink(m, go, x)) : DASH) }],
        found.slice(0, SHOWN), { testid: "health-nodes", empty: "No node has that health." }));
    }
    fill(holder, evBanner,
      section(`The ADCS for ${caseId}`,
        h("p", {}, "The ADCS is ", h("span", { "data-testid": "health-adcs" }, healthBadge(r.adcs)), `: the worst of its groups. ${r.nodes.length} nodes in all.`),
        table([{ label: "Health", render: (x) => healthBadge(x.c) }, { label: "Nodes", render: (x) => h("span", { "data-testid": `health-count-${x.c}` }, String(x.n)) },
          { label: "What it says", render: (x) => HEALTH[x.c][2] }], rows, { testid: "health-counts" })),
      section("Group by group", table([{ label: "Group", key: "group" }, { label: "Health", render: (g) => healthBadge(g.health) },
        { label: "Nodes by health", render: (g) => ORDER.filter((c) => g.count[c]).map((c) => `${g.count[c]} ${c}`).join(", ") }], r.groups, { testid: "health-groups" })),
      section("Each closure: its answer, its range and what causes it",
        h("p", { class: "tn-help" }, "Choose a closure to walk its trace to the cause, and to see its range verdict and tornado."),
        table([{ label: "Closure", mono: true, key: "id" }, { label: "KPI", key: "kpi" }, { label: "Answer", key: "answer" },
          { label: "Range", render: (c) => RANGE_WORDS[c.verdict] || c.verdict }], r.closures, { testid: "health-closures", onRow: showClosure, empty: "This design holds no KPI plan, so it has no closure to answer." }),
        detail),
      section("Nodes", filter.el, find.el, nodes));
    list();
    const again = st.healthClosure && r.closures.find((c) => c.id === st.healthClosure);
    if (again) showClosure(again);
  }
  draw();
  // the installed app's runs may arrive after this is drawn (the shell keeps its fetch as m.evidenceWaiting): draw again then
  if (!m.evidence.bundle && m.evidenceWaiting) m.evidenceWaiting.then(() => { if (m.evidence.bundle && holder.isConnected) draw(); });
  if (ctx && ctx.screen) ctx.screen("health");
  return h("div", { "data-testid": "health" }, pick.el, open, holder);
}

/** One closure: what it says, its range verdict, its tornado, and the walk from it to the cause. */
function traceView(m, go, r, c) {
  const parts = [kv([["Closure", h("span", { class: "tn-mono", "data-testid": "trace-id" }, c.id)], ["KPI", c.kpi], ["Answer", h("span", { "data-testid": "trace-answer" }, c.answer)],
    ["Range verdict", h("span", { "data-testid": "trace-verdict" }, RANGE_WORDS[c.verdict] || c.verdict)], ["What the range says", h("span", { "data-testid": "trace-range" }, c.range)],
    ["Why", c.why], ["Requirement", c.requirement ? nodeLink(m, go, c.requirement) : DASH], ["Achieved by", c.achieved ? nodeLink(m, go, c.achieved) : DASH]])];
  if (c.verdict === "blocked") {
    const root = rootOf(c);
    const steps = root ? walk(r, root) : [];
    parts.push(section("Trace to the cause", h("p", { class: "tn-help" }, "Each step is a row that has no value because of the row beneath it; the last of each branch is the cause."),
      table([{ label: "Step", render: (s) => h("span", {}, "  ".repeat(s.depth), nodeLink(m, go, s.node)) }, { label: "Name", render: (s) => show(s.label) },
        { label: "Group", render: (s) => show(s.group) }, { label: "Is it", render: (s) => (s.cause ? badge("cause", "error") : badge("waits", "warn")) },
        { label: "Why", render: (s) => clip(s.why, 300) }], steps, { testid: "trace-steps", empty: "This closure names no row it waits for." }),
      h("p", { "data-testid": "trace-causes" }, "Cause: ", (c.cause || []).length ? (c.cause || []).map((x) => nodeLink(m, go, x.node)) : DASH)));
  } else {
    parts.push(section("Tornado: how far each dispersion moves the margin", (c.tornado || []).length
      ? table([{ label: "Dispersion", key: "dispersion" }, { label: "Campaign", key: "campaign" }, { label: "Range", render: (t) => t.range.map(String).join(" to ") },
        { label: "Margin at its low end", render: (t) => fmt4(t.margin_low) }, { label: "Margin at its high end", render: (t) => fmt4(t.margin_high) },
        { label: "Width", render: (t) => fmt4(t.width) }], c.tornado, { testid: "trace-tornado" })
      : h("p", { "data-testid": "trace-tornado", class: "tn-help" }, "No edge campaign judges it, so there is no tornado: the answer is by analysis or by the design loop's runs alone."),
    h("p", { class: "tn-help" }, `Range from: ${(c.range_from || []).join("; ") || "the design graph"}.`)));
    if ((c.cause || []).length) parts.push(section("What causes it", table([{ label: "Cause", key: "dispersion" }, { label: "Campaign or study", key: "campaign" }, { label: "Why", key: "why" }], c.cause, { testid: "trace-cause" })));
    if (c.drivers && c.drivers.length) parts.push(section("Drivers, by Morris's mu*", table([{ label: "Factor", key: "factor" }, { label: "mu*", render: (d) => fmt4(d.mu_star) }, { label: "Unit", key: "unit" }, { label: "Study", key: "campaign" }], c.drivers.slice(0, 10), { testid: "trace-drivers" })));
  }
  return h("div", {}, parts);
}

/** Explore -> See: the search, then the six views. */
export function exploreView(m, go, ctx = null) {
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
    ["Cases", () => casesTab(m, go)], ["Health", () => healthTab(m, go, ctx)], ["Run", () => runTab(m, ctx)], ["Variations", () => variationTab(m, ctx)], ["Flight build", () => flightTab(m, ctx)], ["Groups and releases", () => groupsTab(m, go)], ["Released and compare", () => releasedTab(m, ctx || {})]], { testid: "see-views" });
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
