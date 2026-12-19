// search.js -- TRI-NETRA 3.0, the shell's search (docs/PLAN_3_0.md §5 C2): one box, opened with "/", across the open design's
// nodes, chapters (a chapter is a group, D2), cases and scenarios, and the installed app's runs. Each hit names its kind and
// where choosing it leads. Workstream C.
//
//   searchIndex(see, runs)  every searchable thing of a design: [{ kind, id, label, detail, to }]
//   search(index, query)    the hits for a query, best first (every word must appear; a key that starts with it first)
//   searchBox(ctx)          the box and its list; ctx = { see, runs(), open(hit) }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, field, button, badge } from "./tn_ui.js";

export const KINDS = { node: "Node", chapter: "Chapter", case: "Case", scenario: "Scenario", run: "Run" };

/** The scenarios the open design holds (its engine inputs, data/scenarios/<id>.json), each with the case it flies. */
export function designScenarios(db) {
  const out = [];
  if (!db) return out;
  let st;
  try {
    st = db.prepare("SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE 'data/scenarios/%.json' ORDER BY \"path\"");
    while (st.step()) {
      const [p, body] = st.get();
      let s = {};
      try { s = JSON.parse(typeof body === "string" ? body : new TextDecoder().decode(body)); } catch (e) { s = {}; }
      out.push({ id: p.slice("data/scenarios/".length, -".json".length), case: s.case || "", label: s.label || "" });
    }
  } catch (e) { return out; } finally { if (st) st.free(); }
  return out;
}

/** Everything a person can search for in the open design; `runs` are the installed app's kept runs (none as a page). */
export function searchIndex(see, runs = []) {
  const out = [];
  if (!see) return out;
  for (const g of see.groups) out.push({ kind: "chapter", id: g.id, label: `Chapter ${g.id}`, detail: `${(see.perGroup.get(g.id) || { ids: [] }).ids.length} nodes · release ${g.version || "—"}`, to: "learn" });
  for (const n of see.nodes.values()) out.push({ kind: "node", id: n.id, label: n.label || n.id, detail: `${n.group} · ${n.kind || ""}`.trim(), to: "node" });
  for (const c of see.cases.keys()) out.push({ kind: "case", id: c, label: c, detail: `${see.cases.get(c).length} lines`, to: "system" });
  for (const s of designScenarios(see.db)) out.push({ kind: "scenario", id: s.id, label: s.label || s.id, detail: s.case ? `flies ${s.case}` : "", to: "explore" });
  for (const r of runs) out.push({ kind: "run", id: r.run, label: `${r.scenario || "run"} on ${r.case || "—"}`, detail: (r.created || "").replace("T", " ").replace("Z", ""), to: "explore" });
  return out;
}

/** The hits for a query: every word of it in the key, label or detail; a key that is, or starts with, the query first. */
export function search(index, query, limit = 40) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const scored = [];
  for (const x of index) {
    const id = x.id.toLowerCase(), text = `${id} ${x.label.toLowerCase()} ${x.detail.toLowerCase()}`;
    if (!words.every((w) => text.includes(w))) continue;
    const score = id === q ? 0 : id.startsWith(q) ? 1 : x.label.toLowerCase().startsWith(q) ? 2 : 3;
    scored.push([score, x]);
  }
  scored.sort((a, b) => a[0] - b[0] || (a[1].id < b[1].id ? -1 : a[1].id > b[1].id ? 1 : 0));
  return scored.slice(0, limit).map(([, x]) => x);
}

const WHERE = { learn: "opens in Learn", node: "opens its page", system: "opens in System", explore: "opens in Explore" };

/** The search box: type, or press "/" anywhere, and choose a hit. */
export function searchBox(ctx) {
  const list = h("div", { class: "tn-search-hits", "data-testid": "search-hits" });
  let index = null;
  const show = (q) => {
    if (!ctx.see()) { fill(list, q.trim() ? h("p", { class: "tn-help" }, "Open a design first: the search looks through the design that is open.") : null); return; }
    if (!index) index = searchIndex(ctx.see(), ctx.runs());
    const hits = search(index, q);
    if (!q.trim()) { fill(list); return; }
    fill(list, hits.length
      ? h("ul", { class: "tn-search-list" }, hits.map((x) => h("li", {},
        button([badge(KINDS[x.kind]), " ", x.label], () => { fill(list); box.input.value = ""; ctx.open(x); }, { kind: "quiet", testid: `hit-${x.kind}`, title: `${x.id}: ${WHERE[x.to]}` }),
        h("span", { class: "tn-help" }, ` ${x.id === x.label ? "" : x.id + " · "}${x.detail}`))))
      : h("p", { class: "tn-help", "data-testid": "search-none" }, `Nothing in this design has “${q.trim()}”.`));
  };
  const box = field("Search", { testid: "search", placeholder: "Search nodes, chapters, cases, scenarios and runs  ( / )", onInput: show,
    help: "Press / anywhere to search. Every node, chapter, case and scenario of the open design is searched, and the installed app's runs; choose one to go to it." });
  return { el: h("div", { class: "tn-search", "data-testid": "search-box" }, box.el, list), input: box.input, reset() { index = null; fill(list); } };
}
