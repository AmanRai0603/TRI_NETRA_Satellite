// run_page.js -- TRI-NETRA, Explore -> Run in a page (S8.14 in docs/S8_INVENTORY.md; decision D2): with no installed application,
// a case of the open design flown in the browser by the engine the page carries (design/js/engine_wasm.js: the time engine with
// the Rust flight software, built for WebAssembly), its metrics and verdicts, its facts (the design, the flight software build,
// the engine) and its channels to save. What a page cannot fly is said by name (CANNOT_IN_PAGE): the C flight software, soft
// OILS, campaigns and sweeps, the flight build, a precision orbit outside the ephemeris the design carries. A copy of the page
// built without the engine (tools/pages.py alone) says so, and that the installed application flies every case.
// S8.15b: a run flown here has the installed run's figures and report (drawn by adcs-plot inside the engine, from the run's
// manifest and channels, as /v1/figures and /v1/report draw them), and it is kept in this browser's storage (engine_wasm.js
// keptRuns), listed with the runs flown here, also after the page is closed and opened again; or it is saved as files.
//   runInPage(model, ctx)   ctx: { mode: "page", fingerprint: the open design's, screen(name) }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, badge, table, section, toolbar, kv, download } from "./tn_ui.js";
import { CANNOT_IN_PAGE, designInputs, flightRequest, pageEngine, flyInWorker, keptRuns } from "./engine_wasm.js";
import { scenarioOptions, productClasses, withClasses, caseClass } from "./scenario_match.js";

const DASH = "—";
let flown = [];             // the runs flown in this page or kept by this browser, newest first
let keptRead = null;        // the kept runs, read once per page

function fmt(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return DASH;
  const a = Math.abs(v);
  return a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(3) : String(Number(v.toPrecision(4)));
}

// A metric judged against the developer's proposal for a requirement nobody has stated (the case's proposal.<key> row;
// the engine marks the metric unconfirmed, adcs-sim metrics.rs, DR-design-004): its requirement is shown with these words,
// the same as docs/START_HERE.md, the results page (tools/report_pages.py) and the run's report (adcs-plot report.rs).
export const PROPOSAL_MARK = "judged against a proposal, not a requirement";

/** A metric's requirement cell: the value, and the proposal mark when the metric was judged against a proposal. */
export function requirementCell(m) {
  if (m.req === null || m.req === undefined) return DASH;
  if (!m.unconfirmed) return fmt(m.req);
  return [fmt(m.req), " ", h("span", { class: "tn-badge warn", "data-testid": "metric-proposal", title: "The requirement is not stated yet: this is the developer's proposal for it, flown and judged as a reference until a person states the requirement." }, PROPOSAL_MARK)];
}

function verdicts(ms) {
  return table([{ key: "id", label: "Metric", mono: true }, { key: "value", label: "Value", render: (m) => fmt(m.value) }, { key: "unit", label: "Unit" },
    { key: "req", label: "Requirement", render: requirementCell },
    { key: "pass", label: "Verdict", render: (m) => (m.pass === 1 ? badge("pass", "ok") : m.pass === 0 ? badge("fail", "error") : "") }],
  ms || [], { empty: "No metric was judged.", testid: "page-run-metrics" });
}

/** What the page cannot fly, by name, with where it flies. */
function cannot() {
  return h("ul", { "data-testid": "page-cannot" }, CANNOT_IN_PAGE.map((c) => h("li", {}, h("strong", {}, c.what), `: ${c.why}. It runs in ${c.where} (TRI-NETRA).`)));
}

/** The sentences the earlier page gave, kept for a page with or without the engine: campaigns, sweeps and soft OILS need the app. */
function needsApp() {
  return [
    h("p", { class: "tn-help", "data-testid": "campaign-needs-app" }, "Campaigns (Monte Carlo and edge runs of a case) need the installed app (TRI-NETRA): it flies them and keeps their summaries."),
    h("p", { class: "tn-help", "data-testid": "sweep-needs-app" }, "A sweep of one parameter over a case needs the installed app (TRI-NETRA): it flies one run for each value and keeps them."),
    h("p", { class: "tn-help", "data-testid": "oils-needs-app" }, "Soft OILS, the flight software on the emulated flight computer, needs the installed app (TRI-NETRA) with QEMU and the flight software firmware."),
  ];
}

/** The scenarios the open design holds, each with the case it flies (its engine inputs, as the engine reads them). */
function scenarios(db) {
  const out = [];
  const st = db.prepare("SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE 'data/scenarios/%.json' ORDER BY \"path\"");
  try {
    while (st.step()) {
      const [p, body] = st.get();
      try {
        const s = JSON.parse(typeof body === "string" ? body : new TextDecoder().decode(body));
        out.push({ id: p.slice("data/scenarios/".length, -".json".length), case: s.case || "", product: s.product || "", label: s.label || "", duration_s: s.time && s.time.duration_s });
      } catch (e) { /* a scenario that is not JSON: the engine refuses it by name if it is flown */ }
    }
  } finally { st.free(); }
  return out;
}

const svgUrls = new Map();     // a figure's SVG text -> its blob: URL, made once
function svgUrl(svg) {
  if (!svgUrls.has(svg)) svgUrls.set(svg, URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })));
  return svgUrls.get(svg);
}
function fromBase64(s) { return Uint8Array.from(atob(s || ""), (c) => c.charCodeAt(0)); }

/** The run's figures, as the installed application shows a run's (Explore, Run, Figures). */
function figures(r, stem) {
  const fs = r.figures || [];
  return h("div", { class: "tn-figures", "data-testid": "page-run-figures" }, fs.length ? fs.map((f) => h("figure", { class: "tn-figure" },
    h("img", { src: svgUrl(f.svg), alt: f.title, loading: "lazy", "data-figure": f.name }),
    h("figcaption", {}, f.title || f.name, " ", button("SVG", () => download(`${stem}_${f.name}.svg`, new TextEncoder().encode(f.svg), "image/svg+xml"), { kind: "quiet", title: "Keep this figure as SVG" }))))
    : h("p", { class: "tn-dim" }, "This run was flown by an engine that drew no figures (a page built before S8.15b): fly it again here to draw them."));
}

/** The report's buttons, as the installed application's (open, print, PDF), from the report the engine drew. */
function reportButtons(r, stem) {
  if (!r.report_html) return null;
  const open = (print) => {
    const w = window.open(URL.createObjectURL(new Blob([r.report_html], { type: "text/html" })), "_blank");
    if (w && print) w.addEventListener("load", () => w.print(), { once: true });
  };
  return toolbar(
    button("Open report", () => open(false), { testid: "page-run-open-report", title: "The run's report as a page in a new tab: what was flown, every verdict and every figure" }),
    button("Print report", () => open(true), { testid: "page-run-print-report", title: "Open the report and print it (or save it as PDF from the print window)" }),
    button("Save report (HTML)", () => download(`${stem}.report.html`, new TextEncoder().encode(r.report_html), "text/html"), { testid: "page-run-report-html", title: "The report as one page, its figures inside it" }),
    button("Save report (PDF)", () => download(`${stem}.report.pdf`, fromBase64(r.report_pdf), "application/pdf"), { testid: "page-run-report-pdf", title: "The same report as a PDF" }));
}

function keptText(r) {
  if (r.kept_id) return `Kept in this browser (its storage for this page, not a file): it is listed under "Flown in this page" also when the page is opened again. Save its channels, result or report to keep a copy elsewhere; the installed application keeps every run it flies in its store.`;
  return `Not kept: ${r.not_kept || "this browser keeps nothing for this page"}. Save its channels, result or report to keep them.`;
}

function result(r, open, req, forget) {
  const stem = `${r.scenario}_${r.case}_seed${r.seed}`;
  const enc = new TextEncoder();
  return h("div", { "data-testid": "page-run-result" },
    banner("info", `Flown in this page: ${r.scenario} on ${r.case}.`, `${fmt(r.duration_s)} s of flight in ${fmt(r.page_wall_s)} s, by the engine this page carries, with the Rust flight software. `
      + "Not bit for bit the installed application's: in a browser the engine's sine, cosine, exponential and the like come from another maths library, so the last bits differ; "
      + "every verdict is the same and every metric within 5 % (DR-vv-003). The result id is not computed in a page (it reads the clock)."),
    h("p", { class: "tn-help", "data-testid": "page-run-kept" }, keptText(r), r.kept_id && forget ? [" ", button("Forget it", () => forget(r), { kind: "quiet", testid: "page-run-forget", title: "Take this run out of this browser's storage" })] : null),
    kv([["Made on", h("span", { "data-testid": "page-run-design" }, r.design === open ? `this design (${open})` : `another design ${r.design}`)],
      ["Flight software", h("span", { "data-testid": "page-run-fsw" }, `${r.fsw.impl}, build id ${r.fsw.build_id}`)],
      ["Case, scenario, seed, duration", `${r.case} (${r.case_title || ""}), ${r.scenario}, seed ${r.seed}, ${fmt(r.duration_s)} s`],
      ["Engine", `${r.engine}, built for WebAssembly`],
      ["Recorded", `${r.rows} steps of ${r.channels.length} channels`]]),
    verdicts(r.metrics),
    toolbar(
      button("Save channels (CSV)", () => download(`${stem}.channels.csv`, enc.encode(r.channels_csv), "text/csv"), { testid: "page-run-csv", title: "The run's channels as channels.csv, as the installed application writes them" }),
      button("Save the result (JSON)", () => {
        const { channels_csv: _c, figures: _f, report_html: _h, report_pdf: _p, request: _r, kept_id: _k, ...rest } = r;
        download(`${stem}.result.json`, enc.encode(JSON.stringify({ request: { ...req, design: undefined }, result: rest }, null, 1)), "application/json");
      }, { testid: "page-run-json", title: "The run's metrics, verdicts and facts as JSON" })),
    section("Report", reportButtons(r, stem)),
    section("Figures", figures(r, stem)));
}

export function runInPage(m, ctx) {
  const open = (ctx && ctx.fingerprint) || "";
  const form = h("div", { "data-testid": "page-run-form" }, h("p", { class: "tn-dim" }, "Looking for the engine in this page…"));
  const refused = h("div", { "data-testid": "page-run-refused" });
  const progress = h("div", {});
  const out = h("div", {});
  const list = h("div", { "data-testid": "page-runs-box" });
  let flying = false;

  const forget = async (r) => {
    try { await keptRuns.remove(r.kept_id); } catch (e) { fill(refused, banner("error", "Not forgotten.", `This browser's storage refused it: ${e.message}.`)); return; }
    flown = flown.filter((x) => x !== r);
    fill(out);
    showList();
  };
  const showList = () => fill(list, table([{ label: "Kept", render: (r) => (r.kept_id ? r.kept_id.slice(0, 19).replace("T", " ") : "not kept") },
    { label: "Made on", render: (r) => (r.design === open ? "this design" : `another design ${String(r.design || DASH).slice(0, 12)}`) },
    { key: "scenario", label: "Scenario", mono: true }, { key: "case", label: "Case", mono: true },
    { key: "seed", label: "Seed" }, { label: "Duration, s", render: (r) => fmt(r.duration_s) },
    { label: "Variation", render: (r) => (r.variation ? `${r.variation.id} (${r.variation.role})` : "") },
    { label: "Pass / fail", render: (r) => { const p = r.metrics.filter((x) => x.pass === 1).length, f = r.metrics.filter((x) => x.pass === 0).length; return [badge(String(p), "ok"), " ", badge(String(f), f ? "error" : "")]; } }],
  flown, { empty: "None yet in this page.", testid: "page-runs", onRow: (r) => fill(out, result(r, open, r.request, forget)) }));

  if (!keptRead) {
    keptRead = keptRuns.all().then((rs) => { const ids = new Set(flown.map((x) => x.kept_id)); flown = [...flown, ...rs.filter((x) => !ids.has(x.kept_id))]; return null; })
      .catch((e) => `this browser keeps nothing for this page (${e.message})`);
  }
  keptRead.then((why) => { list.setAttribute("data-read", "1"); if (why) fill(list, banner("warn", "No run kept here.", `${why}. A run flown now is shown, and saved as files; the installed application keeps every run it flies.`)); else showList(); });

  (async () => {
    let mod = null;
    try { mod = await pageEngine(document); } catch (e) { fill(form, banner("error", "The engine in this page could not be started.", `${e.message}. The installed app (TRI-NETRA) flies every case.`)); return; }
    if (!mod) {
      fill(form, banner("info", "This copy of the page carries no engine.", "Flying a case from a page needs the page built with the engine (tools/engine_wasm.py page): it flies the Rust flight software here."),
        h("p", { class: "tn-help", "data-testid": "run-needs-app" }, "Flying a case needs the installed app (TRI-NETRA), or this page built with the engine in WebAssembly (tools/engine_wasm.py page), "
          + "which flies the Rust flight software in the browser. From this copy, Explore still shows the design, its closures and its health map."));
      return;
    }
    // D3 (B1): a case flies its own scenarios and the others whose product fits its class
    const scens = withClasses(scenarios(m.db), productClasses(m.db));
    const classOf = (c) => caseClass(m.cases && m.cases.get(c));
    const optsFor = (c) => scenarioOptions(scens, c, classOf(c));
    const cases = [...(m.cases ? m.cases.keys() : [])].filter((c) => c !== "case_template" && optsFor(c).length);
    if (!cases.length) { fill(form, banner("warn", "Nothing to fly.", "The open design holds no case with a scenario to fly.")); return; }
    const hint = h("p", { class: "tn-help", "data-testid": "page-run-hint" });
    const scenBox = h("div", {});
    let scen = null;
    const showHint = () => {
      const s = scens.find((x) => x.id === scen.value);
      hint.textContent = s && s.duration_s ? `${Math.round(s.duration_s)} s (${(s.duration_s / 60).toFixed(0)} min) of flight unless you set a duration` : "";
    };
    const pickScen = (c) => {
      const opts = optsFor(c);
      scen = choice("Scenario", opts, { value: opts[0]?.[0] || "", testid: "page-run-scenario", onChange: showHint,
        help: "What happens in the flight: the mode it starts in, the faults, how long. The chosen case's own scenarios come first, then the others whose product fits its class (any other is refused by name)." });
      fill(scenBox, scen.el);
      showHint();
    };
    const cs = choice("Case", cases.map((c) => [c, c]), { value: cases[0], testid: "page-run-case", onChange: pickScen,
      help: "The satellite and its requirements, as the open design holds them." });
    pickScen(cs.value);
    const fsw = choice("Flight software", [["rust", "Rust (in this page)"]], { value: "rust", testid: "page-run-fsw-choice",
      help: "The engine in a page carries the Rust flight software. The C one gives the same bytes and flies in the installed app (TRI-NETRA)." });
    const seed = field("Seed", { value: "1", testid: "page-run-seed", help: "Which draw of the sensor noise, a whole number; 1 is the scenario's own." });
    const dur = field("Duration, seconds", { testid: "page-run-duration", placeholder: "the scenario's own", help: "How many seconds to fly; leave it blank for the scenario's own length." });
    const go = button("Fly it in this page", async () => {
      if (flying) return;
      const bad = [];
      const s = seed.value.trim(), d = dur.value.trim();
      if (s !== "" && !/^[0-9]+$/.test(s)) bad.push("Seed: a whole number (0, 1, 2, …).");
      if (d !== "" && !(Number.isFinite(Number(d)) && Number(d) > 0)) bad.push("Duration: a number of seconds above zero, or leave it blank.");
      if (!scen.value) bad.push("Scenario: this case has no scenario to fly.");
      if (bad.length) { fill(refused, banner("error", "Not flown.", bad.join(" "))); return; }
      fill(refused);
      flying = true; go.disabled = true;
      const f = { scenario: scen.value, case: cs.value, fsw: fsw.value, seed: Number(s || 1), duration_s: d === "" ? undefined : d };
      fill(progress, h("div", { "data-testid": "page-run-progress" }, banner("info", `Flying ${f.scenario} on ${f.case} with the Rust flight software, in this page…`,
        "The engine runs in the browser; one flight at a time. The results appear here when it ends.")));
      try {
        const req = flightRequest(designInputs(m.db, ctx && ctx.name), f);
        const t0 = performance.now();
        const r = await flyInWorker(mod, req);
        if (!r.ok) { fill(refused, banner("error", "Not flown.", r.error)); return; }
        r.page_wall_s = (performance.now() - t0) / 1000;
        r.request = { ...req, design: undefined, design_file: req.design.file };
        try { r.kept_id = await keptRuns.put(r); } catch (e) { r.not_kept = `this browser's storage refused it (${e.message})`; }
        flown.unshift(r);
        fill(out, result(r, open, r.request, forget));
        showList();
      } catch (e) { fill(refused, banner("error", "Not flown.", e.message)); }
      finally { flying = false; go.disabled = false; fill(progress); }
    }, { kind: "primary", testid: "page-run-go", title: "Fly this scenario in the browser, on the engine this page carries, with the Rust flight software in the loop" });
    fill(form, cs.el, scenBox, hint, fsw.el, seed.el, dur.el, toolbar(go));
  })();
  showList();
  return h("div", { "data-testid": "run" },
    section("Fly a case in this page", h("p", { class: "tn-help" }, "No installed application is needed: this page carries the time engine, built for WebAssembly, and flies the plant, the environment and the orbit "
      + "with the Rust flight software in the loop, then judges every metric against the case's requirements, as the installed application does."),
    form, refused, progress, out),
    section("Flown in this page", h("p", { class: "tn-help" }, "Every run flown in this page is kept in this browser's storage and listed here, also when the page is opened again; choose one to see its verdicts, figures and report."), list),
    section("Not in a page", h("p", { class: "tn-help" }, "These need the installed application (TRI-NETRA):"), cannot(), ...needsApp()));
}
