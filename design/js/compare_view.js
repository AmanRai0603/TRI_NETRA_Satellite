// compare_view.js -- TRI-NETRA, Explore -> Released and compare (docs/OPERATING_2_0.md section 4: Explore holds "today's design or any
// released one: ... compare"; S8.15b in docs/S8_INVENTORY.md). The same screen installed and as a page:
//   - the released designs of the drive (design/design-<version>.tnrel and design/archive/, release_edit.js's releasedDesigns: version,
//     who released it, whether its signature holds), each opened in Explore as the open design (its tree, health, runs, variations), or a
//     released design's file opened from disk;
//   - any two designs side by side (the open design, a released one, a file): their facts, the group releases, the values, the case rows
//     and the closures and verdicts that differ, and the rows table by table as `tndb compare` counts them (compare.js).
// It writes nothing.
//   releasedTab(model, ctx)   ctx: { mode, SQL, screen(name), drive (drive_edit.js Drive, or null), openDesign(name, bytes), design: {name} }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, fileButton, choice, banner, badge, section, table, toolbar } from "./tn_ui.js";
import { checkBytes } from "./tnfile.js";
import { releasedDesigns } from "./release_edit.js";
import { designSide, compareDesigns, closureWords } from "./compare.js";

const DASH = "—";
const OPEN = "(the open design)";

async function bytesOf(drive, file) {
  const parts = file.split("/");
  const d = await drive.dir(parts.slice(0, -1).join("/"));
  return new Uint8Array(await (await (await d.getFileHandle(parts.at(-1))).getFile()).arrayBuffer());
}

export function releasedTab(m, ctx) {
  if (ctx && ctx.screen) ctx.screen("compare");
  const st = m.state;
  if (!st.compare) st.compare = { a: OPEN, b: "", files: new Map(), caseId: "" };
  const C = st.compare;
  const listBox = h("div", { "data-testid": "rel-list" }, h("p", { class: "tn-dim" }, "Reading the drive's released designs…"));
  const refused = h("div", { "data-testid": "rel-refused" });
  const pickBox = h("div", {});
  const out = h("div", { "data-testid": "cmp-out" });
  const evidenceBox = h("div", { "data-testid": "cmp-evidence" });
  let released = [];

  function drawEvidence() {
    const load = async (files) => {
      const f = files[0];
      try {
        const j = JSON.parse(await f.text());
        if (!j || typeof j !== "object" || !j.files || typeof j.files !== "object") throw new Error("it is not an evidence file: it has no files");
        m.evidence = { bundle: j, from: f.name };
        m.healthCache.clear();
        drawEvidence();
      } catch (e) { fill(evidenceBox, banner("error", "Not opened.", `${f.name}: ${e.message}`)); }
    };
    fill(evidenceBox, m.evidence.bundle ? banner("ok", "Evidence loaded.", `From ${m.evidence.from || "the evidence files"}: ${Object.keys(m.evidence.bundle.files).length} files. Both designs are judged on it.`)
      : banner("info", "No run evidence.", "The closures judged by runs need the runs of the case (the installed app serves them; as a page, open the evidence files). Without them they say so by name, on both sides alike."),
    h("div", { class: "tn-stack" }, fileButton("Open evidence files…", load, { accept: ".json", testid: "cmp-evidence-file" })));
  }

  const openIt = async (label, getBytes) => {
    try {
      const bytes = await getBytes();
      const r = checkBytes(ctx.SQL, bytes, { name: label, expectKind: "design" });
      if (r.db) r.db.close();
      if (r.problems.length) { fill(refused, banner("error", "Not opened.", r.problems.join(" "))); return; }
      fill(refused);
      await ctx.openDesign(label, bytes);
    } catch (e) { fill(refused, banner("error", "Not opened.", `${label}: ${e.message}`)); }
  };

  async function list() {
    if (!ctx.drive) {
      fill(listBox, banner("info", "No drive is open.", ctx.mode === "app"
        ? "Build today's design from the drive's folder (above) to list its released designs (design/ and design/archive/); or open a released design's file."
        : "Open the drive's folder (above) to list its released designs (design/ and design/archive/); or open a released design's file."));
      return;
    }
    try {
      released = await releasedDesigns(ctx.drive, await ctx.drive.groups());
    } catch (e) { fill(listBox, banner("error", "The released designs could not be read.", e.message)); return; }
    fill(listBox, table([{ key: "version", label: "Version", mono: true }, { key: "file", label: "File", mono: true },
      { label: "Where", render: (r) => (r.folder === "design/archive" ? "archive" : r.current ? "released (design.tnrel)" : "released") },
      { label: "Released by, at", render: (r) => `${r.by || DASH}, ${(r.at || DASH).replace("T", " ").replace("Z", "")}` },
      { label: "Signature", render: (r) => badge(r.verdict || DASH, r.ok ? "ok" : "warn") },
      { label: "", render: (r) => button("Open in Explore", () => openIt(r.file, () => bytesOf(ctx.drive, r.file)), { testid: "rel-open", title: `Open ${r.file} as the design Explore shows: its tree, health, runs and variations` }) }],
    released, { testid: "rel-designs", empty: "This drive holds no released design yet (design/design-<version>.tnrel): the system engineer releases one in System." }));
    drawPick();
  }

  function sideOptions() {
    return [[OPEN, `${OPEN}: ${(ctx.design && ctx.design.name) || "the design"}`], ...released.map((r) => [r.file, `${r.file} (${r.version})`]),
      ...[...C.files.keys()].map((n) => [`file:${n}`, `${n} (a file)`])];
  }

  function drawPick() {
    const opts = sideOptions();
    if (!C.b || !opts.some(([v]) => v === C.b)) C.b = (opts.find(([v]) => v !== C.a) || [""])[0];
    const a = choice("Left", opts, { value: C.a, testid: "cmp-a", onChange: (v) => { C.a = v; } , help: "The design on the left: the open one, a released one of the drive, or a file." });
    const b = choice("Right", opts, { value: C.b, testid: "cmp-b", onChange: (v) => { C.b = v; }, help: "The design on the right." });
    const cases = [...m.cases.keys()].filter((c) => c !== "case_template");
    if (!C.caseId || !cases.includes(C.caseId)) C.caseId = cases[0] || "";
    const cs = choice("Case", cases.map((c) => [c, c]), { value: C.caseId, testid: "cmp-case", onChange: (v) => { C.caseId = v; },
      help: "The case whose closures are compared, as health.js judges each design (the open design's cases)." });
    const addFile = fileButton("Add a design file to compare…", async (files) => {
      const f = files[0];
      C.files.set(f.name, new Uint8Array(await f.arrayBuffer()));
      drawPick();
    }, { accept: ".tnrel,.tndb", testid: "cmp-file" });
    fill(pickBox, a.el, b.el, cs.el, toolbar(button("Compare", compare, { kind: "primary", testid: "cmp-go", title: "Put the two designs side by side: what differs" }), addFile));
  }

  async function sideFor(v) {
    if (v === OPEN) return designSide(m.db, m.meta || {}, `${OPEN} ${(ctx.design && ctx.design.name) || ""}`.trim());
    const name = v.startsWith("file:") ? v.slice(5) : v;
    const bytes = v.startsWith("file:") ? C.files.get(name) : await bytesOf(ctx.drive, v);
    const r = checkBytes(ctx.SQL, bytes, { name, expectKind: "design" });
    if (r.problems.length) { if (r.db) r.db.close(); throw new Error(r.problems.join(" ")); }
    return designSide(r.db, r.meta, name);
  }

  async function compare() {
    if (C.a === C.b) { fill(out, banner("error", "Not compared.", "Left and right are the same design: choose two.")); return; }
    fill(out, h("p", { class: "tn-dim", "data-testid": "cmp-working" }, "Reading both designs and judging each…"));
    let A = null, B = null;
    drawEvidence();
    try {
      A = await sideFor(C.a);
      B = await sideFor(C.b);
      const r = compareDesigns(A, B, { caseId: C.caseId, evidence: m.evidence && m.evidence.bundle });
      show(r, A, B);
    } catch (e) { fill(out, banner("error", "Not compared.", e.message)); }
    finally { for (const s of [A, B]) if (s && s.db !== m.db) s.db.close(); }
  }

  function show(r, A, B) {
    const L = A.label, R = B.label;
    const cell = (x) => (x ? `${x.value || DASH}${x.lo || x.hi ? ` [${x.lo || DASH}, ${x.hi || DASH}]` : ""}` : "(not in it)");
    fill(out,
      h("p", { "data-testid": "cmp-summary" }, `${L} (left) and ${R} (right): ${r.nodes.length} node(s), ${r.cases.length} case row(s), ${r.closures.length} closure(s) of ${r.caseId || DASH} and ${r.tables.length} table(s) differ.`),
      section("What each design is", table([{ key: "what", label: "" }, { label: "Left", render: (x) => x.a || DASH, mono: true }, { label: "Right", render: (x) => x.b || DASH, mono: true },
        { label: "", render: (x) => (x.differs ? badge("differs", "warn") : "") }], r.facts, { testid: "cmp-facts" })),
      section("Group releases that differ", table([{ key: "group", label: "Group", mono: true }, { label: "Left", render: (x) => x.a || "(none)" }, { label: "Right", render: (x) => x.b || "(none)" }],
        r.groups, { testid: "cmp-groups", empty: "Both hold the same release of every group." })),
      section("Values that differ, node by node", table([{ key: "id", label: "Node", mono: true }, { key: "change", label: "Change" },
        { label: "What differs", render: (x) => x.fields.join(", ") || DASH }, { label: "Value, left", render: (x) => x.a || DASH }, { label: "Value, right", render: (x) => x.b || DASH }],
      r.nodes.slice(0, 500), { testid: "cmp-nodes", empty: "Every node is the same in both." })),
      section("Case rows that differ", table([{ key: "case", label: "Case", mono: true }, { key: "key", label: "Row", mono: true }, { key: "unit", label: "Unit" },
        { label: "Left", render: (x) => cell(x.a) }, { label: "Right", render: (x) => cell(x.b) }], r.cases, { testid: "cmp-cases", empty: "Every case row is the same in both." })),
      section(`Closures and verdicts that differ (case ${r.caseId || DASH})`,
        r.adcs ? h("p", { "data-testid": "cmp-adcs" }, `The ADCS is ${r.adcs.a} on the left, ${r.adcs.b} on the right.`) : banner("info", "", "The case is not in both designs: no closure is compared."),
        table([{ key: "id", label: "Closure", mono: true }, { key: "kpi", label: "KPI" }, { label: "Left", render: (x) => closureWords(x.a) }, { label: "Right", render: (x) => closureWords(x.b) },
          { label: "Why, right", render: (x) => (x.b ? x.b.why : DASH) }], r.closures, { testid: "cmp-closures", empty: "No closure differs." }),
        h("p", { class: "tn-help" }, "Each design is judged by health.js, as Explore, Health judges the open one; a closure judged by runs is judged on the open design's run evidence, the same for both.")),
      section("Rows that differ, table by table", table([{ key: "table", label: "Table", mono: true }, { label: "Only on the left", render: (x) => String(x.onlyA) }, { label: "Only on the right", render: (x) => String(x.onlyB) }],
        r.tables, { testid: "cmp-tables", empty: "The two hold the same rows (tndb compare: the same content)." }),
      h("p", { class: "tn-help" }, "As tndb compare counts them (every table but meta, a row as all its cells).")));
  }

  list();
  drawPick();
  drawEvidence();
  return h("div", { "data-testid": "released" },
    section("Released designs", h("p", { class: "tn-help" }, "Every design the system engineer has released: the latest in design/, every earlier one in design/archive/. Open one, and Explore shows it in place of today's design; open today's design again from the drive above."),
      listBox, toolbar(fileButton("Open a released design's file…", (files) => openIt(files[0].name, async () => new Uint8Array(await files[0].arrayBuffer())), { accept: ".tnrel,.tndb", testid: "rel-open-file" })), refused),
    section("Compare two designs side by side", h("p", { class: "tn-help" }, "Any two: the open design, a released one, a design file. Their values, case rows, closures and verdicts that differ are listed; nothing is changed."),
      evidenceBox, pickBox, out));
}
