// catalogue.js -- TRI-NETRA 3.0.0, stage C5 (docs/PLAN_3_0.md §5 C5): the Catalogue screen, a sheet for every part the design holds.
//
// The catalogue is design data: the converted design carries it in its engine inputs, as tools/convert_2_0.py wrote it from
// catalogue/**/*.toml and data/catalogue/*.json. The sheets read it from there and nothing else:
//   data/parts/<PN>.json        a TRI-NETRA part: nominal values, dispersion, interface, the families it serves, its status
//   data/components/<id>.json   a component kind: its model, its levels, the HAL output, the parts that fill it, its chain
//   data/products/<PN>.json     a product: its family, the classes it fits, its algorithms, and the part in each slot
//   data/catalogue/<id>.json    a vendor's datasheet (adcs-datasheet/1): its source, how it was verified, the values it states
// The owner's answers for C5: the TRI-NETRA parts and the vendor datasheets both get sheets, kept apart; the components and products
// get sheets that link to their parts; a part whose status is "synthetic" opens with a warning, in the part's own words.
// A value the record does not state is shown as "not stated", never as a number. Each key is shown as the record writes it (its unit
// is in its name, e.g. mass_kg), so no unit is added here.
//
//   readCatalogue(db)       { parts, components, products, datasheets }: Maps id -> record, each in the order of its path
//   usesOf(cat, pn)         { components: [id], products: [{ id, slot }] } that name the part pn
//   partNode(pn)            the design node that holds the part's record (lib_catalogue_parts_<pn>), as the conversion names it
//   sheet(ctx, cat, kind, id)  the sheet of one record
//   view(ctx)               the screen; ctx.handed { kind, id } opens a sheet (the Case screen hands a part over)
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, choice, banner, badge, section, table, kv, tabs } from "./tn_ui.js";

export const SCREEN = { id: "catalogue", label: "Catalogue", workstream: "C",
  what: "A sheet for every part: the TRI-NETRA parts with their values, dispersions and interfaces, the components and products they fill, and the vendors' datasheets with their sources." };

const DASH = "—";
const NOT_STATED = "not stated";
export const KINDS = [["parts", "Parts"], ["components", "Components"], ["products", "Products"], ["datasheets", "Vendor datasheets"]];
const DIRS = { parts: "data/parts/", components: "data/components/", products: "data/products/", datasheets: "data/catalogue/" };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

function text(body) { return typeof body === "string" ? body : new TextDecoder().decode(body); }

/** Every catalogue record of the design, read from its engine inputs. */
export function readCatalogue(db) {
  const cat = { parts: new Map(), components: new Map(), products: new Map(), datasheets: new Map() };
  if (!db) return cat;
  let st;
  try { st = db.prepare("SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE 'data/%/%.json' ORDER BY \"path\""); } catch (e) { return cat; }
  try {
    while (st.step()) {
      const [path, body] = st.get();
      const kind = Object.keys(DIRS).find((k) => path.startsWith(DIRS[k]) && !path.slice(DIRS[k].length).includes("/"));
      if (!kind) continue;
      let j;
      try { j = JSON.parse(text(body)); } catch (e) { continue; }
      if (!j || typeof j !== "object") continue;
      const file = path.slice(DIRS[kind].length, -".json".length);
      const id = kind === "parts" || kind === "datasheets" ? (j.part_number || file) : (j.id || file);
      cat[kind].set(String(id), { ...j, _path: path, _id: String(id), _file: file });
    }
  } finally { st.free(); }
  return cat;
}

/** The components and products that name the part. */
export function usesOf(cat, pn) {
  const components = [...cat.components.values()].filter((c) => (c.parts || []).includes(pn)).map((c) => c._id);
  const products = [];
  for (const p of cat.products.values()) for (const f of p.fill || []) if (f.part === pn) products.push({ id: p._id, slot: f.slot });
  return { components, products };
}

export const partNode = (pn) => `lib_catalogue_parts_${slug(pn)}`;
const nodeOf = (kind, rec) => (kind === "parts" ? partNode(rec._id) : kind === "components" ? `lib_catalogue_components_${slug(rec._id)}`
  : kind === "products" ? `lib_catalogue_products_${slug(rec._id)}` : null);

/** A value as the record writes it: numbers as written, lists joined, an empty or null value "not stated". */
export function shown(v) {
  if (v === null || v === undefined || v === "") return NOT_STATED;
  if (Array.isArray(v)) return v.length ? v.map((x) => (x && typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ") : NOT_STATED;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export const isSynthetic = (rec) => String(rec.status || "").toLowerCase() === "synthetic";

function valueTable(obj, testid, empty) {
  const rows = Object.entries(obj || {}).map(([k, v]) => ({ k, v }));
  return table([{ label: "Key", mono: true, render: (r) => r.k }, { label: "Value", render: (r) => h("span", { "data-testid": `${testid}-${r.k}` }, shown(r.v)) }],
    rows, { testid, empty });
}

/** The sheet of one record. ctx: { design (see.js model, or null), go, open(kind, id) }. */
export function sheet(ctx, cat, kind, id) {
  const rec = cat[kind].get(id);
  if (!rec) return banner("error", "Not in the catalogue.", `The design holds no ${kind.replace(/s$/, "")} called ${id}.`);
  const open = ctx.open;
  const link = (k, i, label = i) => (cat[k].has(i) ? button(label, () => open(k, i), { kind: "quiet", testid: `cat-link-${k}-${i}`, title: `Open the sheet of ${i}` }) : h("span", { "data-testid": `cat-missing-${i}` }, `${label} (not in the catalogue)`));
  const node = nodeOf(kind, rec);
  const m = ctx.design;
  const nodeLine = node && m && m.nodes && m.nodes.has(node) && ctx.go
    ? ["Design node", button(node, () => ctx.go(node), { kind: "quiet", testid: "cat-node", title: `Open ${node}, which holds this record in the design` })]
    : null;
  const parts = [];
  const head = h("h2", { "data-testid": "cat-sheet-title" }, kind === "datasheets" ? `${rec.vendor || ""} ${rec.model || rec._id}`.trim() : (rec.name || rec.label || rec._id));
  parts.push(head);
  if (kind === "parts") {
    if (isSynthetic(rec)) parts.push(h("div", { "data-testid": "cat-synthetic" }, banner("warn", "Synthetic part, for tests only.", `${rec.name || rec._id}: its status is "${rec.status}" and its source is ${shown(rec.source)}. Its values are made up for the tests; no vendor states them.`)));
    const u = usesOf(cat, rec._id);
    parts.push(section("Identity", kv([["Part number", h("span", { "data-testid": "cat-pn" }, rec._id)], ["Name", shown(rec.name)], ["Kind", shown(rec.kind)],
      ["Made", shown(rec.made)], ["Status", h("span", { "data-testid": "cat-status" }, shown(rec.status))], ["Source", shown(rec.source)],
      ["Families it serves", h("span", { "data-testid": "cat-families" }, shown(rec.families))], ["Record version", shown(rec.descriptor_version)],
      ["Read from", h("code", {}, rec._path)], nodeLine].filter(Boolean))));
    parts.push(section("Nominal values", valueTable(rec.nominal, "cat-nominal", "The record states no nominal value.")));
    const disp = Object.entries(rec.dispersion || {}).map(([k, d]) => ({ k, d: d && typeof d === "object" ? d : { value: d } }));
    parts.push(section("Dispersion", table([
      { label: "Key", mono: true, render: (r) => r.k }, { label: "Distribution", render: (r) => shown(r.d.dist) },
      { label: "Its parameters", render: (r) => h("span", { "data-testid": `cat-dispersion-${r.k}` }, Object.entries(r.d).filter(([p]) => p !== "dist").map(([p, v]) => `${p} = ${shown(v)}`).join(", ") || NOT_STATED) },
    ], disp, { testid: "cat-dispersion", empty: "The record states no dispersion: the part flies at its nominal values." })));
    parts.push(section("Interface", valueTable(rec.interface, "cat-interface", "The record states no interface.")));
    parts.push(section("Used by", h("div", { "data-testid": "cat-used-by" },
      h("p", {}, "Components: ", u.components.length ? u.components.map((c) => link("components", c)) : "none names it."),
      h("p", {}, "Products: ", u.products.length ? u.products.map((p) => [link("products", p.id), ` (slot ${p.slot}) `]) : "none fills a slot with it."))));
  } else if (kind === "components") {
    parts.push(section("Identity", kv([["Component", h("span", { "data-testid": "cat-pn" }, rec._id)], ["Kind", shown(rec.kind)], ["In house", shown(rec.in_house)],
      ["Model", h("code", {}, shown(rec.model))], ["Levels", shown(rec.levels)], ["HAL output", shown(rec.hal_output)], ["Read from", h("code", {}, rec._path)], nodeLine].filter(Boolean))));
    parts.push(section("Parts that fill it", h("div", { "data-testid": "cat-parts" }, (rec.parts || []).length ? rec.parts.map((p) => link("parts", p)) : "The record names no part.")));
    parts.push(section("Its chain", table([{ label: "Node", mono: true, render: (r) => shown(r.node) }, { label: "What", render: (r) => shown(r.what) },
      { label: "Status", render: (r) => shown(r.status) }, { label: "File", mono: true, render: (r) => shown(r.file) }], rec.chain || [], { testid: "cat-chain", empty: "The record states no chain." })));
  } else if (kind === "products") {
    const algs = (rec.algorithms || []).map((a) => {
      const n = `lib_catalogue_algorithms_${slug(a)}`;
      return m && m.nodes && m.nodes.has(n) && ctx.go ? button(a, () => ctx.go(n), { kind: "quiet", testid: `cat-alg-${a}`, title: `Open ${n}` }) : h("span", { "data-testid": `cat-alg-${a}` }, `${a} `);
    });
    parts.push(section("Identity", kv([["Product", h("span", { "data-testid": "cat-pn" }, rec._id)], ["Label", shown(rec.label)], ["Family", h("span", { "data-testid": "cat-family" }, shown(rec.family))],
      ["Classes it fits", h("span", { "data-testid": "cat-classes" }, shown(rec.classes))], ["Status", shown(rec.status)], ["Origin", shown(rec.origin)],
      ["Source", shown(rec.source)], ["Payload boresight (body)", shown(rec.payload_boresight_body)], ["Algorithms", algs.length ? h("span", {}, algs) : NOT_STATED],
      ["Read from", h("code", {}, rec._path)], nodeLine].filter(Boolean))));
    parts.push(section("Slots", table([{ label: "Slot", mono: true, render: (f) => h("span", { "data-testid": `cat-slot-${f.slot}` }, shown(f.slot)) },
      { label: "Part", render: (f) => (f.part ? link("parts", f.part) : NOT_STATED) },
      { label: "Placement", render: (f) => Object.entries(f).filter(([k]) => k !== "slot" && k !== "part").map(([k, v]) => `${k}: ${shown(v)}`).join("; ") || DASH }],
    rec.fill || [], { testid: "cat-fill", empty: "The product fills no slot." })));
    if (rec.counts) parts.push(section("Counts", valueTable(rec.counts, "cat-counts", "")));
  } else {
    parts.push(section("Identity", kv([["Part number", h("span", { "data-testid": "cat-pn" }, rec._id)], ["Vendor", shown(rec.vendor)], ["Model", shown(rec.model)], ["Type", shown(rec.type)],
      ["Selectable", h("span", { "data-testid": "cat-selectable" }, shown(rec.selectable))], ["Read from", h("code", {}, rec._path)]])));
    parts.push(section("Source", kv([["Where", h("code", { "data-testid": "cat-source-url" }, shown(rec.source_url))], ["What it is", shown(rec.source_kind)],
      ["How it was verified", h("span", { "data-testid": "cat-verification" }, shown(rec.verification))], ["Retrieved", shown(rec.retrieved)],
      ["Its words", h("q", { "data-testid": "cat-quote" }, shown(rec.quote))]])));
    parts.push(section("What the datasheet states", valueTable(rec.datasheet, "cat-datasheet", "The datasheet states no value.")));
    if (rec.derived && Object.keys(rec.derived).length) parts.push(section("Worked out from it", valueTable(rec.derived, "cat-derived", "")));
    if ((rec.missing || []).length) parts.push(section("Not on the datasheet", h("p", { "data-testid": "cat-missing" }, shown(rec.missing))));
    if ((rec.assumptions || []).length || (rec.assumptions && typeof rec.assumptions === "object" && Object.keys(rec.assumptions).length)) parts.push(section("Assumptions", h("p", { "data-testid": "cat-assumptions" }, shown(rec.assumptions))));
  }
  return h("div", { class: "tn-stack", "data-testid": "cat-sheet", "data-kind": kind, "data-id": id }, parts);
}

const LIST_COLUMNS = {
  parts: [["Part number", (r) => r._id], ["Name", (r) => shown(r.name)], ["Kind", (r) => shown(r.kind)], ["Status", (r) => (isSynthetic(r) ? badge("synthetic", "warn") : shown(r.status))]],
  components: [["Component", (r) => r._id], ["Kind", (r) => shown(r.kind)], ["Parts", (r) => shown(r.parts)]],
  products: [["Product", (r) => r._id], ["Label", (r) => shown(r.label)], ["Family", (r) => shown(r.family)], ["Classes", (r) => shown(r.classes)]],
  datasheets: [["Part number", (r) => r._id], ["Vendor", (r) => shown(r.vendor)], ["Model", (r) => shown(r.model)], ["Type", (r) => shown(r.type)], ["Verified", (r) => shown(r.verification)]],
};

export function view(ctx) {
  const m = ctx.design;
  if (!m || !m.db) return h("div", { "data-testid": "screen-catalogue" }, section(SCREEN.label, h("p", {}, SCREEN.what),
    banner("info", "No design is open.", "Open a design above first: its catalogue is shown here.")));
  if (!m.catalogue) m.catalogue = readCatalogue(m.db);
  const cat = m.catalogue;
  const st = m.state || (m.state = {});
  const total = KINDS.reduce((n, [k]) => n + cat[k].size, 0);
  const root = h("div", { class: "tn-stack", "data-testid": "screen-catalogue" });
  if (!total) { fill(root, banner("info", "No catalogue in this design.", "The design's engine inputs hold no part, component, product or datasheet.")); return root; }
  const handed = ctx.handed && ctx.handed.to === "catalogue" ? ctx.handed : null;
  if (handed && handed.kind && cat[handed.kind] && cat[handed.kind].has(handed.id)) st.catalogue = { kind: handed.kind, id: handed.id };
  const synth = [...cat.parts.values()].filter(isSynthetic).length;
  const counts = h("p", { "data-testid": "cat-counts" }, `${cat.parts.size} parts (${synth} synthetic, for tests only), ${cat.components.size} components, ${cat.products.size} products, and ${cat.datasheets.size} vendor datasheets.`);
  const holder = h("div", {});
  const open = (kind, id) => { st.catalogue = { kind, id }; draw(); };
  const sctx = { design: m, go: ctx.go, open };
  function list(kind) {
    return table([...LIST_COLUMNS[kind].map(([label, f], i) => ({ label, render: (r) => (i === 0 ? h("span", { "data-testid": `cat-row-${kind}`, "data-id": r._id }, f(r)) : f(r)) }))],
      [...cat[kind].values()], { testid: `cat-list-${kind}`, onRow: (r) => open(kind, r._id), empty: `The design holds no ${kind}.` });
  }
  function draw() {
    const cur = st.catalogue;
    if (cur && cat[cur.kind] && cat[cur.kind].has(cur.id)) {
      const ids = [...cat[cur.kind].keys()];
      const i = ids.indexOf(cur.id);
      const pick = choice(KINDS.find(([k]) => k === cur.kind)[1], ids.map((x) => [x, x]), { value: cur.id, testid: "cat-pick",
        help: "The record whose sheet is shown; Previous and Next walk the same list.", onChange: (v) => open(cur.kind, v) });
      fill(holder, h("div", { class: "tn-toolbar", role: "toolbar" },
        button("All of the catalogue", () => { st.catalogue = null; draw(); }, { kind: "quiet", testid: "cat-back" }),
        button("Previous", () => open(cur.kind, ids[(i - 1 + ids.length) % ids.length]), { testid: "cat-prev", disabled: ids.length < 2 }),
        button("Next", () => open(cur.kind, ids[(i + 1) % ids.length]), { testid: "cat-next", disabled: ids.length < 2 })), pick.el, sheet(sctx, cat, cur.kind, cur.id));
      return;
    }
    const keep = Math.max(0, KINDS.findIndex(([k]) => k === st.catalogueTab));
    const t = tabs(KINDS.map(([k, label]) => [`${label} (${cat[k].size})`, () => (st.catalogueTab = k, h("div", {}, k === "datasheets"
      ? h("p", { class: "tn-help" }, "Vendors' own datasheets, kept apart from the TRI-NETRA parts: each with where it was read and how it was verified.")
      : null, list(k)))]), { testid: "cat-tabs" });
    fill(holder, t.el);
    t.show(keep);
  }
  fill(root, h("h1", {}, "Catalogue"), counts, holder);
  draw();
  return root;
}
