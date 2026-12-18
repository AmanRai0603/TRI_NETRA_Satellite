// variation_view.js -- TRI-NETRA, Explore -> Variations (docs/S8_INVENTORY.md S8.7; decision D4): make or open a variation of a case (a
// .tncase: its base, the design it was made on, the values and ranges it changes), see its impact on the closures, the nodes and the
// budgets against the design as it is (in the page, as a page or installed: variation.js), and, in the installed app, fly it beside its
// base (same flight software, seed and duration; soft OILS too) to see each KPI of the two runs and the budget lines the runs give.
// S8.15b: as a page that carries the engine (tools/engine_wasm.py page), it flies the two in the browser instead, with the Rust
// flight software (engine_wasm.js): the base case as the design holds it, and the variation as POST /v1/variation/run flies it
// (its case rows in a case of its own, its settings as --set, a stated node named as not taken by the run); both runs are kept
// in this browser, tagged with the variation, and listed in Explore, Run with the runs flown in the page.
// It never edits the design: Save keeps the variation as a file of its own, in the person's folder.
//   variationTab(model, ctx)   ctx: { mode: "app" | "page", fingerprint, SQL, screen(name) }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, fileButton, field, choice, banner, badge, section, table, toolbar, download } from "./tn_ui.js";
import { impact, readVariation, variationBytes, scenariosOf, checkVariation, flownOf, KIND_WORDS, VariationRefused } from "./variation.js";
import { sha256 } from "./tnfile.js";
import { designInputs, flightRequest, flyInWorker, pageEngine, withCase, keptRuns } from "./engine_wasm.js";

const DASH = "—";
const RANGE_WORDS = { whole: "closes for the whole range", part: "closes for part of the range", fails: "fails for all of it", blocked: "blocked" };
const fmt = (v) => (v === null || v === undefined || !Number.isFinite(v) ? DASH : Math.abs(v) !== 0 && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e5) ? v.toExponential(3) : String(Number(v.toPrecision(4))));
const verdictWord = (p) => (p === 1 || p === true ? "pass" : p === 0 || p === false ? "fail" : "not judged");
const verdictBadge = (p) => badge(verdictWord(p), p === 1 ? "ok" : p === 0 ? "error" : "");
const closureText = (c) => (c ? `${c.answer} · ${RANGE_WORDS[c.verdict] || c.verdict}` : DASH);

async function call(path, body) {
  const r = body === undefined ? await fetch(path)
    : await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-Trinetra": "1" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ ok: false, error: `${r.status} ${r.statusText}` }));
  if (!r.ok || j.ok === false) throw new Error(j.error || `${r.status} ${r.statusText}`);
  return j;
}

function blankVariation(m) {
  const base = [...m.cases.keys()].find((c) => c !== "case_template") || "";
  return { id: "", base, scenario: (scenariosOf(m, base)[0] || {}).id || "", label: "", note: "", design: "", lines: [], bytes: null, file: "", runs: null };
}

export function variationTab(m, ctx) {
  if (ctx && ctx.screen) ctx.screen("variation");
  const app = ctx && ctx.mode === "app";
  const st = m.state;
  if (!st.variation) st.variation = blankVariation(m);
  const V = st.variation;
  const form = h("div", {});
  const refused = h("div", { "data-testid": "var-refused" });
  const linesBox = h("div", {});
  const designBox = h("div", { "data-testid": "var-design" });
  const evidenceBox = h("div", {});
  const impactBox = h("div", { "data-testid": "var-impact" });
  const flyRefused = h("div", { "data-testid": "var-fly-refused" });
  const progress = h("div", {});
  const kpiBox = h("div", {});
  const runsBox = h("div", {});
  const ids = [...m.cases.keys()].filter((c) => c !== "case_template");
  let flying = false;

  /** A change to the variation: the bytes it was saved or flown as no longer stand for it. */
  const changed = () => { V.bytes = null; V.runs = null; fill(kpiBox); };

  function drawForm() {
    const idF = field("Name of the variation", { value: V.id, testid: "var-id", mono: true, placeholder: "for example: power_tight",
      help: "Letters, digits, _ - and . only: it names the file (<name>.tncase) and tags every run flown for it. A case's own name is refused.", onInput: (v) => { V.id = v.trim(); changed(); } });
    const scenOpts = () => [["", "(none yet: choose one to fly it)"], ...scenariosOf(m, V.base).map((s) => [s.id, `${s.id} — ${s.label}`])];
    const scenBox = h("div", {});
    const drawScen = () => fill(scenBox, choice("Scenario to fly", scenOpts(), { value: V.scenario, testid: "var-scenario",
      help: "The flight the variation and its base are flown in, from the scenarios of the base case. The closures and budgets do not need one.", onChange: (v) => { V.scenario = v; changed(); recompute(); } }).el);
    const baseF = choice("Base case", ids.map((c) => [c, c]), { value: V.base, testid: "var-base",
      help: "The case the variation changes. Its other rows stay as the design holds them.",
      onChange: (v) => { V.base = v; V.scenario = (scenariosOf(m, v)[0] || {}).id || ""; changed(); drawScen(); recompute(); } });
    drawScen();
    const label = field("What it tries", { value: V.label, testid: "var-label", help: "A few words a reader of the file sees first, for example: a lighter satellite.", onInput: (v) => { V.label = v; changed(); } });
    const note = field("Note", { value: V.note, multiline: true, rows: 2, testid: "var-note", help: "Anything else the variation's reader should know: why it was tried, what it is compared with.", onInput: (v) => { V.note = v; changed(); } });
    const key = field("Key", { testid: "var-key", mono: true, placeholder: "req.ape, orbit.alt, fsw_tune_mtq_wn, fsw.bdot_gain_scale",
      help: "What to change: a row of the base case (its key, such as orbit.alt), a stated node of the design (its id), or a run setting (engine.<name>, fsw.<name>, time.<name>, as adcs run --set takes it). Anything else is refused by name." });
    const value = field("New value", { testid: "var-value", help: "The value it takes in the variation; blank keeps the value and changes only the range." });
    const lo = field("Range, low end", { testid: "var-lo", help: "A case row's range, low end; blank keeps it. A node or a setting has no range here." });
    const hi = field("Range, high end", { testid: "var-hi", help: "A case row's range, high end; blank keeps it." });
    const add = button("Add the change", () => {
      const ln = { key: key.value.trim(), value: value.value.trim(), lo: lo.value.trim(), hi: hi.value.trim() };
      const others = V.lines.filter((x) => x.key !== ln.key);
      const { problems } = checkVariation(m, { ...V, id: V.id || "x_try", lines: [...others, ln] });
      const mine = problems.filter((p) => p.includes(ln.key) || /changes nothing/.test(p));
      if (mine.length || !ln.key) { fill(refused, banner("error", "Not taken.", mine.join(" ") || "Key: name what to change.")); return; }
      fill(refused);
      V.lines = [...others, ln];
      changed();
      for (const f of [key, value, lo, hi]) f.input.value = "";
      drawLines(); recompute();
    }, { kind: "primary", testid: "var-add", title: "Check the change against the open design and add it to the variation" });
    const save = button("Save the variation (.tncase)", saveFile, { testid: "var-save", title: "Keep the variation as a case file in your folder; it never changes the design" });
    const opener = fileButton("Open a variation…", openFile, { accept: ".tncase", testid: "var-open-file" });
    const fresh = button("Start a new one", () => { st.variation = blankVariation(m); Object.assign(V, st.variation); st.variation = V; fill(refused); drawForm(); drawLines(); recompute(); },
      { kind: "quiet", testid: "var-new", title: "Clear the form" });
    fill(form, toolbar(opener, fresh), idF.el, baseF.el, scenBox, label.el, note.el,
      h("h3", {}, "Its changes"), key.el, value.el, lo.el, hi.el, toolbar(add), refused, linesBox, toolbar(save));
  }

  function drawLines() {
    fill(linesBox, table([{ key: "key", label: "Key", mono: true }, { label: "New value", render: (l) => l.value || "(kept)" },
      { label: "Range", render: (l) => (l.lo || l.hi ? `[${l.lo || "kept"}, ${l.hi || "kept"}]` : "(kept)") },
      { label: "", render: (l) => button("Remove", () => { V.lines = V.lines.filter((x) => x.key !== l.key); changed(); drawLines(); recompute(); }, { kind: "quiet", testid: "var-remove", title: `Take ${l.key} out of the variation` }) }],
    V.lines, { testid: "var-lines", empty: "No change yet: add one above." }));
  }

  async function saveFile() {
    try {
      const bytes = V.bytes || variationBytes(ctx.SQL, m, V, {});
      V.bytes = bytes;
      download(`${V.id}.tncase`, bytes, "application/vnd.sqlite3");
      fill(refused, banner("ok", "Saved.", `${V.id}.tncase: keep it in your own folder (or the drive's cases folder). The design is not changed.`));
    } catch (e) { fill(refused, banner("error", "Not saved.", e.message)); if (!(e instanceof VariationRefused)) throw e; }
  }

  async function openFile(files) {
    const f = files[0];
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const v = readVariation(ctx.SQL, bytes, f.name);
      Object.assign(V, { id: v.id, base: v.base, scenario: v.scenario, label: v.label, note: v.note, design: v.design,
        lines: v.lines.map(({ key, value, lo, hi }) => ({ key, value, lo, hi })), bytes, file: f.name, runs: null });
      fill(refused); fill(kpiBox);
      drawForm(); drawLines(); recompute();
    } catch (e) { fill(refused, banner("error", "Not opened.", `${f.name}: ${e.message}`)); }
  }

  function drawEvidence() {
    const load = async (files) => {
      const f = files[0];
      try {
        const j = JSON.parse(await f.text());
        if (!j || typeof j !== "object" || !j.files || typeof j.files !== "object") throw new Error("it is not an evidence file: it has no files");
        m.evidence = { bundle: j, from: f.name };
        m.healthCache.clear();
        drawEvidence(); recompute();
      } catch (e) { fill(evidenceBox, banner("error", "Not opened.", `${f.name}: ${e.message}`)); }
    };
    fill(evidenceBox, m.evidence.bundle ? banner("ok", "Evidence loaded.", `From ${m.evidence.from || "the evidence files"}: ${Object.keys(m.evidence.bundle.files).length} files.`)
      : banner("info", "No run evidence.", "The closures judged by runs and the budgets' values need the runs of the case (the installed app serves them; as a page, open the evidence files). Without them they say so by name, before and after alike."),
    h("div", { class: "tn-stack" }, fileButton("Open evidence files…", load, { accept: ".json", testid: "var-evidence-file" })));
  }

  const budgetCols = [{ key: "id", label: "Line", mono: true }, { key: "group", label: "Group" }, { key: "label", label: "Budget" },
    { label: "Value before", render: (b) => (b.before ? b.before.valueText : DASH) }, { label: "Value after", render: (b) => (b.after ? b.after.valueText : DASH) },
    { label: "Limit before", render: (b) => (b.before ? b.before.limitText : DASH) }, { label: "Limit after", render: (b) => (b.after ? b.after.limitText : DASH) },
    { label: "Verdict before", render: (b) => (b.before ? b.before.verdict : DASH) }, { label: "Verdict after", render: (b) => (b.after ? b.after.verdict : DASH) }];

  function recompute() {
    if (!V.lines.length) { fill(designBox); fill(impactBox, h("p", { class: "tn-help" }, "Add a change, or open a variation, to see what it moves.")); return; }
    {
      let r;
      try { r = impact(m, { ...V, id: V.id || "x_unnamed" }, { bundle: m.evidence.bundle, scenario: V.scenario, runs: V.runs }); }
      catch (e) { fill(impactBox, banner("error", "The impact cannot be worked out.", e.message)); return; }
      fill(designBox, r.design.same ? null : banner("warn", "Made on another design.",
        `This variation was made on the design ${r.design.madeOn}; the open design is ${r.design.open}. Its changes are applied to the design as it is now.`));
      const moved = r.closures.filter((c) => c.moved);
      const mb = r.budgets.filter((b) => b.moved);
      fill(impactBox,
        section("Where each change acts", table([{ key: "key", label: "Change", mono: true }, { label: "What it is", render: (l) => `${KIND_WORDS[l.kind]}: ${l.line}${l.was && l.was.value ? ` (was ${l.was.value})` : ""}` },
          { key: "acts", label: "Acts on" }], r.lines, { testid: "var-acts" })),
        section("Closures", h("p", { "data-testid": "var-closures-count" }, `${moved.length} of ${r.closures.length} closures move. The ADCS is ${r.adcs.before} on the design, ${r.adcs.after} with the variation.`),
          table([{ key: "id", label: "Closure", mono: true }, { key: "kpi", label: "KPI" }, { label: "On the design", render: (c) => closureText(c.before) },
            { label: "With the variation", render: (c) => closureText(c.after) }, { label: "Why, with the variation", render: (c) => (c.after ? c.after.why : DASH) }],
          moved, { testid: "var-closures", empty: "No closure moves." }),
          h("p", { class: "tn-help" }, "A closure judged by runs is judged on the runs of the design (its Monte Carlo and campaigns); the variation's own run is in the KPIs below.")),
        section("Nodes whose value or health moves", table([{ key: "id", label: "Node", mono: true }, { key: "label", label: "Name" }, { key: "group", label: "Group" },
          { label: "On the design", render: (n) => `${n.before.value || DASH} · ${n.before.health || DASH}` }, { label: "With the variation", render: (n) => `${n.after.value || DASH} · ${n.after.health || DASH}` }],
        r.nodes.slice(0, 200), { testid: "var-nodes", empty: "No node moves." })),
        section(`Budgets (scenario ${r.scenario || DASH})`, h("p", { class: "tn-help" }, r.flownInOils
          ? "The flown lines (power, pointing, the flight software's CPU and deadline) are read from the two soft-OILS runs below; the limits are the case's, as the variation states them."
          : "The limits are the case's, as the variation states them; the values are the design's runs and tools' outputs (fly the variation in soft OILS to read the flown lines from its run)."),
        table(budgetCols, mb, { testid: "var-budgets", empty: "No budget line moves." }),
        h("details", { "data-testid": "var-budgets-more" }, h("summary", {}, "Every budget line"), table(budgetCols, r.budgets, { testid: "var-budgets-all" }))));
      if (r.kpis.length) drawKpis(r);
    }
  }

  function drawKpis(r) {
    fill(kpiBox, section("KPIs of the two runs", h("p", { class: "tn-help" }, `${V.runs.base.run} (the base) and ${V.runs.variation.run} (this variation): the same scenario, flight software, seed and duration.`),
      table([{ key: "id", label: "Metric", mono: true }, { key: "unit", label: "Unit" }, { label: "Base", render: (k) => fmt(k.before.value) }, { label: "Variation", render: (k) => fmt(k.after.value) },
        { label: "Change", render: (k) => fmt(k.change) }, { label: "Requirement", render: (k) => (k.reqBefore !== null && k.req !== k.reqBefore ? `${fmt(k.reqBefore)} → ${fmt(k.req)}` : fmt(k.req)) },
        { label: "Base verdict", render: (k) => verdictBadge(k.before.pass) }, { label: "Variation verdict", render: (k) => verdictBadge(k.after.pass) }],
      r.kpis, { testid: "var-kpis" })));
  }

  async function listRuns() {
    if (!app) {
      let mine = [];
      try { mine = (await keptRuns.all()).filter((x) => x.variation && x.variation.id === V.id); } catch (e) { mine = []; }
      if (!mine.length && !V.runs) { fill(runsBox); return; }
      fill(runsBox, section("Runs of this variation", table([{ label: "Kept (UTC)", render: (x) => x.kept_id.slice(0, 19).replace("T", " ") }, { label: "Role", render: (x) => x.variation.role },
        { label: "Run", render: (x) => x.variation.run, mono: true }, { label: "Flight software", render: (x) => `${x.fsw.impl} (in this page)` }], mine,
      { testid: "var-runs", empty: "Not kept: this browser keeps nothing for this page." }),
      h("p", { class: "tn-help" }, "Kept in this browser with the runs flown in this page, each tagged with the variation: Explore, Run lists them, with their figures and report.")));
      return;
    }
    try {
      const r = await call("/v1/runs");
      const mine = r.runs.filter((x) => x.variation && x.variation.id === V.id);
      fill(runsBox, section("Runs of this variation", table([{ label: "When (UTC)", render: (x) => (x.created || "").replace("T", " ").replace("Z", "") }, { label: "Role", render: (x) => x.variation.role },
        { key: "run", label: "Run", mono: true }, { label: "Flight software", render: (x) => x.fsw || DASH }], mine, { testid: "var-runs", empty: V.id ? `No run of ${V.id} yet.` : "Name the variation to list its runs." }),
      h("p", { class: "tn-help" }, "Each run keeps variation.json beside its manifest: the variation, the SHA-256 of its file, what was flown. Explore, Run opens any of them.")));
    } catch (e) { fill(runsBox, banner("error", "The runs could not be read.", e.message)); }
  }

  /** As a page: the two flown in the browser by the engine the page carries, as the installed application flies them (S8.15b). */
  function flyInPage() {
    const box = h("div", {}, h("p", { class: "tn-dim" }, "Looking for the engine in this page…"));
    pageEngine(document).then((mod) => {
      if (!mod) {
        fill(box, h("p", { class: "tn-help", "data-testid": "var-needs-app" }, "Flying a variation beside its base needs the installed app (TRI-NETRA), or this page built with the engine in WebAssembly "
          + "(tools/engine_wasm.py page): the app flies both with the C or the Rust flight software, or in soft OILS on the emulated flight computer, and keeps both runs tagged with the variation. "
          + "The closures, nodes and budgets above are worked out here, in the page."));
        return;
      }
      const fsw = choice("Flight software", [["rust", "Rust (in this page)"]], { value: "rust", testid: "var-fsw",
        help: "The same for the base and the variation. A page carries the Rust flight software; the C one and soft OILS on the emulated flight computer fly in the installed app (TRI-NETRA)." });
      const seed = field("Seed", { value: "1", testid: "var-seed", help: "Which draw of the sensor noise, a whole number; the same for both runs." });
      const dur = field("Duration, seconds", { value: "60", testid: "var-duration", help: "How many seconds of flight, the same for both runs; blank is the scenario's own length." });
      const go = button("Fly it beside its base, in this page", async () => {
        if (flying) return;
        const bad = [];
        if (!V.scenario) bad.push("Scenario: choose the flight to fly the variation in.");
        if (!/^[0-9]+$/.test(seed.value.trim())) bad.push("Seed: a whole number.");
        const d = dur.value.trim();
        if (d !== "" && !(Number.isFinite(Number(d)) && Number(d) > 0)) bad.push("Duration: a number of seconds above zero, or blank.");
        const { problems } = checkVariation(m, V);
        bad.push(...problems);
        if (bad.length) { fill(flyRefused, banner("error", "Not flown.", bad.join(" "))); return; }
        fill(flyRefused); fill(kpiBox);
        flying = true; go.disabled = true;
        try {
          if (!V.bytes) V.bytes = variationBytes(ctx.SQL, m, V, {});
          const sha = await sha256(V.bytes);
          const fl = flownOf(m, V);
          const design = designInputs(m.db, ctx && ctx.name);
          const f = { scenario: V.scenario, case: V.base, fsw: "rust", seed: Number(seed.value.trim()), duration_s: d === "" ? undefined : d };
          const runs = {};
          for (const role of ["base", "variation"]) {
            const isVar = role === "variation";
            const name = `${V.scenario}-${V.base}-${V.id}${isVar ? "" : "-base"}`;
            fill(progress, h("div", { "data-testid": "var-progress" }, banner("info", isVar ? `Flying the variation ${V.id} with the Rust flight software, in this page…` : `Flying the base ${V.base} with the Rust flight software, in this page…`,
              isVar ? `The base flew: ${runs.base.run}.` : "Then the variation; the KPIs appear when both have flown.")));
            const req = flightRequest(isVar && fl.caseLines ? withCase(design, V.base, fl.caseLines) : design, isVar ? { ...f, set: fl.set } : f);
            const t0 = performance.now();
            const r = await flyInWorker(mod, req);
            if (!r.ok) throw new Error(`${isVar ? "the variation" : "the base"}: ${r.error}`);
            r.page_wall_s = (performance.now() - t0) / 1000;
            r.request = { ...req, design: undefined, design_file: req.design.file };
            r.variation = { schema: "trinetra-variation-run/1", id: V.id, base: V.base, label: V.label, scenario: V.scenario, role, run: name, made_on_design: V.design || ctx.fingerprint || "",
              flown_on_design: r.design, sha256: sha, lines: V.lines.map(({ key, value, lo, hi }) => ({ key, value, lo, hi })),
              sets: isVar ? Object.entries(fl.set).map(([k, x]) => `${k}=${x}`) : [], case_changes: isVar ? fl.changes : [], not_flown: isVar ? fl.notFlown : [],
              base_run: isVar ? runs.base.run : null, flown_in: "this page (the engine in WebAssembly, Rust flight software)" };
            try { r.kept_id = await keptRuns.put(r); } catch (e) { r.not_kept = `this browser's storage refused it (${e.message})`; }
            runs[role] = { run: name, manifest: { metrics: r.metrics || [], oils: null }, result: r };
          }
          V.runs = { base: runs.base, variation: runs.variation };
          const notes = [...fl.notFlown.map((x) => x.why), ...(runs.variation.result.not_kept ? [`Not kept: ${runs.variation.result.not_kept}.`] : [])];
          if (notes.length) fill(flyRefused, banner("info", "Not taken by the run.", notes.join(" ")));
          await listRuns();
          recompute();
        } catch (e) {
          fill(flyRefused, banner("error", "Not flown.", e.message));
        } finally { flying = false; go.disabled = false; fill(progress); }
      }, { kind: "primary", testid: "var-go", title: "Fly the base case and then the variation in the browser, the same way, and compare them" });
      fill(box, h("p", { class: "tn-help", "data-testid": "var-in-page" }, "This page carries the engine: it flies the base and the variation here, with the Rust flight software, the same seed and duration. "
        + "Its numbers are a run on another maths library than the installed app's (not bit for bit; every verdict the same, every metric within 5 %). Soft OILS and the C flight software fly in the installed app (TRI-NETRA)."),
      fsw.el, seed.el, dur.el, toolbar(go));
    }).catch((e) => fill(box, banner("error", "The engine in this page could not be started.", `${e.message}. The installed app (TRI-NETRA) flies variations.`)));
    return box;
  }

  function flyPart() {
    if (!app) return flyInPage();
    const fsw = choice("Flight software", [["c", "C"], ["rust", "Rust"], ["qemu", "Soft OILS (the firmware on the emulated OBC)"]], { value: "c", testid: "var-fsw",
      help: "The same for the base and the variation. Soft OILS needs QEMU and the firmware; when one is missing the refusal names it." });
    const seed = field("Seed", { value: "1", testid: "var-seed", help: "Which draw of the sensor noise, a whole number; the same for both runs." });
    const dur = field("Duration, seconds", { value: "60", testid: "var-duration", help: "How many seconds of flight, the same for both runs; blank is the scenario's own length." });
    const go = button("Fly it beside its base", async () => {
      if (flying) return;
      const bad = [];
      if (!V.scenario) bad.push("Scenario: choose the flight to fly the variation in.");
      if (!/^[0-9]+$/.test(seed.value.trim())) bad.push("Seed: a whole number.");
      const d = dur.value.trim();
      if (d !== "" && !(Number.isFinite(Number(d)) && Number(d) > 0)) bad.push("Duration: a number of seconds above zero, or blank.");
      const { problems } = checkVariation(m, V);
      bad.push(...problems);
      if (bad.length) { fill(flyRefused, banner("error", "Not flown.", bad.join(" "))); return; }
      fill(flyRefused); fill(kpiBox);
      flying = true; go.disabled = true;
      try {
        if (!V.bytes) V.bytes = variationBytes(ctx.SQL, m, V, {});
        const sha = await sha256(V.bytes);
        const variation = { id: V.id, base: V.base, scenario: V.scenario, label: V.label, design: V.design || ctx.fingerprint || "", sha256: sha,
          lines: V.lines.map(({ key, value, lo, hi }) => ({ key, value, lo, hi })) };
        const body = { variation, fsw: fsw.value, seed: Number(seed.value.trim()) };
        if (d !== "") body.duration_s = Number(d);
        const where = fsw.value === "qemu" ? "on the emulated OBC (soft OILS)" : `with the ${fsw.value === "c" ? "C" : "Rust"} flight software`;
        fill(progress, h("div", { "data-testid": "var-progress" }, banner("info", `Flying the base ${V.base} ${where}…`, "Then the variation; the KPIs appear when both have flown.")));
        const b = await call("/v1/variation/run", { ...body, role: "base" });
        fill(progress, h("div", { "data-testid": "var-progress" }, banner("info", `Flying the variation ${V.id} ${where}…`, `The base flew: ${b.run}.`)));
        const v = await call("/v1/variation/run", { ...body, role: "variation", base_run: b.run });
        const [mb, mv] = await Promise.all([call(`/v1/run?run=${encodeURIComponent(b.run)}`), call(`/v1/run?run=${encodeURIComponent(v.run)}`)]);
        V.runs = { base: { run: b.run, manifest: { metrics: mb.metrics || [], oils: mb.oils || null } }, variation: { run: v.run, manifest: { metrics: mv.metrics || [], oils: mv.oils || null } } };
        const nf = (v.variation && v.variation.not_flown) || [];
        if (nf.length) fill(flyRefused, banner("info", "Not taken by the run.", nf.map((x) => x.why).join(" ")));
        await listRuns();
        recompute();
      } catch (e) {
        fill(flyRefused, banner("error", "Not flown.", e.message));
      } finally { flying = false; go.disabled = false; fill(progress); }
    }, { kind: "primary", testid: "var-go", title: "Fly the base case and then the variation, the same way, and compare them" });
    return h("div", {}, fsw.el, seed.el, dur.el, toolbar(go));
  }

  drawForm(); drawLines(); drawEvidence(); recompute(); listRuns();
  return h("div", { "data-testid": "variation" },
    section("A variation of a case", h("p", {}, "A variation is a case file (.tncase): the case it varies, the design it was made on, and the values and ranges it changes. It never changes the design."),
      designBox, form),
    section("Its impact on the design", evidenceBox, impactBox),
    section("Fly it", flyPart(), flyRefused, progress, kpiBox, runsBox));
}
