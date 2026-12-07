// run.js -- TRI-NETRA, Explore -> Run (docs/S8_INVENTORY.md S8.5; docs/PLAN_2_0.md S8 "Run"): fly any case and scenario of the
// open design with the C or the Rust flight software, and read what each run says: its metrics and verdicts, its figures, its
// report (open or print), its export, and which design and which sealed flight image made it. S8.6b adds, in the same view: campaigns
// (listed from the design, flown through `adcs campaign` as the app's child with progress, their summary read from the store), a
// one-parameter sweep of a case (`--set key=value` per point; its table and one metric plotted against the parameter) and soft OILS
// (the flight software on the emulated OBC, with its CPU load and deadline margin). Each says by name that it needs the installed app.
// The same code path as the earlier
// screens (design/js/app_app.js, still at /legacy): it uses the installed app's routes (POST /v1/run, GET /v1/runs, /v1/run,
// /v1/figures, /v1/figure, /v1/report, /v1/export) and none of its own. From file:// there is no engine: the view says so by name.
//   runTab(model, ctx)   ctx: { mode: "app" | "page", fingerprint: the open design's, screen(name) }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, badge, table, section, toolbar, kv, toast, download } from "./tn_ui.js";

const enc = encodeURIComponent;
const DASH = "—";

/** A request to the installed app; a request that changes something carries the app's own header. */
async function call(path, body) {
  const r = body === undefined ? await fetch(path)
    : await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-Trinetra": "1" }, body: JSON.stringify(body) });
  const ct = r.headers.get("Content-Type") || "";
  if (!ct.startsWith("application/json")) {
    if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
    return r;
  }
  const j = await r.json();
  if (!r.ok || j.ok === false) throw new Error(j.error || `${r.status} ${r.statusText}`);
  return j;
}

function fmt(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return DASH;
  const a = Math.abs(v);
  return a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(3) : String(Number(v.toPrecision(4)));
}

/** Which design made a run, against the open one: the fingerprint the run's manifest records. */
function madeOn(fp, open) {
  if (!fp) return "made from the data folder's files, not from a design";
  return fp === open ? "made on this design" : `made on another design ${fp}`;
}

/** The sealed flight image a run names (the app answers by the rule of tools/flight_build.py which), in words. */
function imageText(r, fsw) {
  const img = r.flight_image || { state: "not_recorded", images: [] };
  const flown = `Flown on ${(fsw && fsw.impl) || "an unnamed flight software"}${img.build_id ? `, build id ${img.build_id}` : ""}. `;
  switch (img.state) {
    case "named":
      return flown + "Sealed flight image: " + img.images.map((i) => `${i.file} (${i.target}, design ${i.design_version}, image ${String(i.image_sha256).slice(0, 16)}, ${i.signed ? "signed" : "not signed"}): ${i.how}`).join("; ") + ".";
    case "not_recorded":
      return flown + "This run does not record its flight software build, so no sealed flight image can be named. Fly it again to record it.";
    case "names_no_algorithms":
      return flown + "Its build id names no algorithms (it was flown before the image named them), so no sealed flight image can be named.";
    case "no_images":
      return flown + `No sealed image can be named: no sealed flight images were found${img.dir ? ` in ${img.dir}` : ""}.`;
    default:
      return flown + `No sealed image has the runtime version ${img.runtime_version}: this build was not sealed.`;
  }
}

function verdicts(ms) {
  return table([{ key: "id", label: "Metric", mono: true }, { key: "value", label: "Value", render: (m) => fmt(m.value) }, { key: "unit", label: "Unit" },
    { key: "req", label: "Requirement", render: (m) => (m.req === null || m.req === undefined ? DASH : fmt(m.req)) },
    { key: "pass", label: "Verdict", render: (m) => (m.pass === 1 ? badge("pass", "ok") : m.pass === 0 ? badge("fail", "error") : "") }],
  ms || [], { empty: "No metric was judged.", testid: "run-metrics" });
}

async function keep(path, name, type) {
  try {
    const r = await call(path);
    download(name, new Uint8Array(await r.arrayBuffer()), type);
  } catch (e) { toast(`Not kept: ${e.message}`, "error"); }
}

/** Open a report in its own tab; when asked to print, print it once it has loaded. */
function openReport(run, format, print) {
  const w = window.open(`/v1/report?run=${enc(run)}&format=${format}`, "_blank");
  if (!w) { toast("The browser blocked the new tab: allow pop-ups for this page.", "error"); return; }
  if (!print) return;
  const t = setInterval(() => {
    try {
      if (w.closed) { clearInterval(t); return; }
      if (w.location.href !== "about:blank" && w.document.readyState === "complete") { clearInterval(t); w.print(); }
    } catch (e) { clearInterval(t); }
  }, 200);
}

/** `1.5 %` for a fraction: three significant figures. */
const pct = (x) => (x === null || x === undefined || !Number.isFinite(x) ? DASH : `${Number((100 * x).toPrecision(3))} %`);

/** What a soft-OILS run says of its timing, from the manifest's own record. */
function oilsFacts(o) {
  if (!o) return null;
  const ms = o.worst_case_margin_s === null || o.worst_case_margin_s === undefined ? DASH : `${Number((1e3 * o.worst_case_margin_s).toPrecision(4))} ms`;
  return [["CPU load", `mean ${pct(o.cpu_load_mean)}, max ${pct(o.cpu_load_max)} of the control period`],
    ["Worst-case deadline margin", `${ms} (execution at the worst cycles per instruction, interrupts and bus time, against a deadline of ${fmt(1e3 * o.deadline_s)} ms)`],
    ["Overruns", `${o.overruns} in ${o.ticks} steps`], ["Timing read from", o.time_base]];
}

const verdictBadge = (p) => (p === 1 || p === true ? badge("pass", "ok") : p === 0 || p === false ? badge("fail", "error") : badge("not judged"));
const wordsRuns = (req) => (req ? `its first ${req} runs` : "all its runs");

/** Campaigns: the design's list, a flight through `adcs campaign` with progress, and a summary read back from the store. */
function campaigns(showRun) {
  const list = h("div", {}, h("p", { class: "tn-dim" }, "Reading the campaigns…"));
  const form = h("div", {});
  const refused = h("div", { "data-testid": "campaign-refused" });
  const progress = h("div", {});
  const summary = h("div", {});
  let cs = [], pick = null, runs = null, fsw = null, polling = null, flying = false;
  const find = (id) => cs.find((c) => c.id === id);

  async function load() {
    try {
      const r = await call("/v1/campaigns");
      cs = r.campaigns;
      fill(list, table([{ key: "id", label: "Campaign", mono: true }, { key: "scenario", label: "Scenario", mono: true }, { key: "case", label: "Case", mono: true },
        { label: "Kind", render: (c) => c.type || DASH }, { label: "Runs", render: (c) => (c.error ? DASH : String(c.runs)) },
        { label: "Claim", render: (c) => (c.error ? DASH : c.probability ? `${Number((100 * c.probability).toPrecision(6))} % at ${Number((100 * c.confidence).toPrecision(6))} % confidence` : "none") },
        { label: "In the store", render: (c) => (c.error ? `cannot be flown: ${c.error}` : c.stored.length
          ? "In the store: " + c.stored.map((x) => `${x.requested ? "first" : "all"} ${x.runs + x.failed_runs} runs`).join("; ") : "not flown yet") }],
      cs, { empty: "The open design defines no campaign.", testid: "campaign-list", onRow: (c) => { if (pick && !c.error) { pick.input.value = c.id; fill(summary); fill(refused); } } }));
      if (!pick) {
        const flyable = cs.filter((c) => !c.error);
        pick = choice("Campaign", flyable.map((c) => [c.id, `${c.id} — ${c.scenario} on ${c.case}`]), { value: flyable[0]?.id || "", testid: "campaign-pick",
          help: "The Monte Carlo and edge campaigns the open design defines. Choose a row of the list above, or here." });
        runs = field("Runs to fly", { testid: "campaign-runs", placeholder: "all of them", help: "How many runs to fly, a whole number; blank is every run the campaign needs. A shorter campaign is kept apart and never replaces the full one." });
        fsw = choice("Flight software", [["c", "C"], ["rust", "Rust"]], { value: "c", testid: "campaign-fsw", help: "The flight software every run flies; the summary records which." });
        const go = button("Fly the campaign", () => start(false, false), { kind: "primary", testid: "campaign-go", title: "Fly it with `adcs campaign` and keep its summary; one already in the store is shown, not flown again" });
        const stop = button("Stop", async () => { try { await call("/v1/campaign/stop", {}); } catch (e) { fill(refused, banner("error", "Not stopped.", e.message)); } }, { testid: "campaign-stop", title: "End the campaign that is flying; no summary is kept" });
        const show = button("Show what is in the store", () => start(false, true), { testid: "campaign-show", title: "Read the stored summary of this campaign and these runs, without flying" });
        fill(form, r.adcs ? null : banner("warn", "Campaigns cannot be flown here.", "The program `adcs` that flies them was not found beside this app. The stored summaries can still be shown."),
          pick.el, runs.el, fsw.el, toolbar(go, show, stop));
      }
    } catch (e) { fill(list, banner("error", "The campaigns could not be listed.", e.message)); }
  }

  function summaryView(r, note, again) {
    const S = r.summary;
    const claim = S.claim ? `Claim: a probability of at least ${Number((100 * S.claim.probability).toPrecision(6))} % shown at ${Number((100 * S.claim.confidence).toPrecision(6))} % confidence, which needs ${S.claim.runs_needed} runs without a failure.`
      : "No probability claim: this campaign reports statistics, not a probability to show.";
    const failing = S.per_run.filter((x) => x.failed || (x.metrics || []).some((m) => m.pass === 0));
    const why = (x) => (x.failed ? `failed to fly: ${x.error}` : (x.metrics || []).filter((m) => m.pass === 0).map((m) => m.id).join(", "));
    const detail = h("div", {});
    const link = (k) => r.kept.find((x) => x.name === `run_${String(k).padStart(4, "0")}`);
    const one = (x) => fill(detail, section(`Run ${x.k}`, x.failed ? banner("error", "Failed to fly.", x.error)
      : table([{ key: "id", label: "Metric", mono: true }, { label: "Value", render: (m) => fmt(m.value) }, { key: "unit", label: "Unit" }, { label: "Requirement", render: (m) => fmt(m.req) },
        { label: "Verdict", render: (m) => verdictBadge(m.pass) }], x.metrics || [], { testid: "campaign-run-metrics" }),
    link(x.k) ? button(`Open ${link(x.k).name} (kept)`, () => showRun(link(x.k).run), { testid: "campaign-open-run", title: "The run's own view: its manifest, metrics and report" })
      : h("p", { class: "tn-help" }, "This run's folder was not kept: only the first run and every failing one are.")));
    return h("div", { "data-testid": "campaign-summary" },
      note ? h("div", { "data-testid": "campaign-stored" }, banner("info", "Already in the store.", note, again)) : null,
      section(`${S.id}: ${S.scenario} on ${S.case}`,
        h("p", { "data-testid": "campaign-counts" }, `${S.runs} runs flown, ${S.failed_runs} failed to fly (${S.type}, ${S.fsw === "rust" ? "Rust" : "C"} flight software, seed ${S.seed}). Kept in ${r.dir}.`),
        h("p", { "data-testid": "campaign-claim" }, claim)),
      section("Each metric", table([{ key: "id", label: "Metric", mono: true }, { key: "unit", label: "Unit" }, { label: "Requirement", render: (x) => fmt(x.req) },
        { label: "Mean", render: (x) => fmt(x.mean) }, { label: "Std dev", render: (x) => fmt(x.std) }, { label: "Min", render: (x) => fmt(x.min) }, { label: "Max", render: (x) => fmt(x.max) },
        { label: "Runs judged", render: (x) => String(x.n_valid) }, { label: "Pass rate", render: (x) => fmt(x.pass_rate) },
        { label: "Verdict", render: (x) => [verdictBadge(x.pass), x.claim_met === undefined || x.claim_met === null ? "" : x.claim_met ? " claim met" : " claim not met"] },
        { label: "Reliability shown", render: (x) => fmt(x.reliability_shown) }], S.stats, { empty: "No metric was judged.", testid: "campaign-stats" }),
      h("p", { class: "tn-help" }, "Pass rate is the share of runs that met the requirement; reliability shown is the probability the runs show at the campaign's confidence.")),
      section("Runs that failed", table([{ key: "k", label: "Run", mono: true }, { label: "Why", render: why }], failing, { empty: "No run failed to fly or failed a requirement.", testid: "campaign-failing" })),
      section("Every run", table([{ key: "k", label: "Run", mono: true }, { label: "Flown", render: (x) => (x.failed ? "failed to fly" : "flown") },
        { label: "Passed", render: (x) => String((x.metrics || []).filter((m) => m.pass === 1).length) }, { label: "Failed", render: (x) => String((x.metrics || []).filter((m) => m.pass === 0).length) },
        { label: "Wall time", render: (x) => (x.wall_s === null || x.wall_s === undefined ? DASH : `${fmt(x.wall_s)} s`) }],
      S.per_run.slice(0, 200), { empty: "No run.", testid: "campaign-perrun", onRow: one }),
      S.per_run.length > 200 ? h("p", { class: "tn-help" }, `The first 200 of ${S.per_run.length} runs are listed; every failing run is in the list above.`) : null, detail),
      section("Kept runs", r.kept.length ? toolbar(...r.kept.slice(0, 12).map((k) => button(`Open ${k.name}`, () => showRun(k.run), { testid: "campaign-open-run", title: "Open this kept run like any other" })))
        : h("p", { class: "tn-help" }, "No run folder was kept.")),
      section("How the requirement is read", table([{ key: "id", label: "Metric", mono: true }, { key: "statistic", label: "Statistic" }, { key: "runs", label: "Runs" }, { key: "instants", label: "Instants" },
        { label: "Over time", render: (x) => fmt(x.temporal) }, { label: "Over runs", render: (x) => fmt(x.ensemble) }, { label: "Mixed", render: (x) => fmt(x.mixed) }],
      S.interpretations || [], { empty: "No time series was kept to read the requirement three ways.", testid: "campaign-interp" })));
  }

  async function showStored(id, req, note, again) {
    const r = await call(`/v1/campaign?id=${enc(id)}${req ? `&runs=${req}` : ""}`);
    fill(summary, summaryView(r, note, again));
  }

  async function poll(id, req) {
    clearTimeout(polling);
    const s = await call("/v1/campaign/status");
    if (s.state === "running") {
      fill(progress, h("div", { "data-testid": "campaign-progress" }, banner("info", `Flying campaign ${s.id}: ${s.done} of ${s.total} runs flown.`,
        s.failures.length ? `Failed to fly: ${s.failures.map((f) => `run ${f.k} (${f.error})`).join("; ")}.` : "Several runs fly at once; the summary appears when the last ends.")));
      polling = setTimeout(() => poll(id, req).catch((e) => fill(refused, banner("error", "The campaign's progress could not be read.", e.message))), 500);
      return;
    }
    flying = false;
    fill(progress);
    if (s.state === "done") {
      await showStored(id, req);
      if (s.failures.length) fill(refused, banner("warn", "Some runs failed to fly.", s.failures.map((f) => `run ${f.k}: ${f.error}`).join("; ")));
    } else fill(refused, banner("error", s.state === "stopped" ? "Stopped." : "Not flown.", `${s.message}${s.failures.length ? ` Failed to fly: ${s.failures.map((f) => `run ${f.k} (${f.error})`).join("; ")}.` : ""}`));
    await load();
  }

  async function start(force, showOnly) {
    if (flying) return;
    const c = find(pick && pick.value);
    if (!c) { fill(refused, banner("error", "Not flown.", "Campaign: the design defines none to fly.")); return; }
    const t = runs.value.trim();
    if (t !== "" && !/^[1-9][0-9]*$/.test(t)) { fill(refused, banner("error", "Not flown.", "Runs: a whole number of runs, 1 or more (or leave it blank for all of them).")); return; }
    fill(refused);
    const n = t === "" ? null : Number(t), req = n === null || n === c.runs ? null : n;
    const have = c.stored.find((x) => (x.requested || null) === req);
    try {
      if (have && !force) {
        await showStored(c.id, req, `${c.id} with ${wordsRuns(req)} is already in the store (${have.dir}): shown, not flown again.`,
          button("Fly it again", () => start(true, false), { testid: "campaign-refly", title: "Fly it again and replace the stored summary" }));
        return;
      }
      if (showOnly) { fill(refused, banner("error", "Nothing to show.", `${c.id} with ${wordsRuns(req)} is not in the store: fly it first.`)); return; }
      const body = { id: c.id, fsw: fsw.value, force };
      if (req) body.runs = req;
      const r = await call("/v1/campaign/run", body);
      flying = true;
      fill(summary);
      fill(progress, h("div", { "data-testid": "campaign-progress" }, banner("info", `Flying campaign ${r.id}: 0 of ${r.total} runs flown.`, "Starting.")));
      await poll(c.id, req);
    } catch (e) { flying = false; fill(refused, banner("error", "Not flown.", e.message)); }
  }

  load();
  // a campaign flying when the view opens (the page was left and came back) is picked up where it is
  call("/v1/campaign/status").then((s) => { if (s.state === "running") { flying = true; poll(s.id, s.runs || null); } }).catch(() => {});
  return section("Campaigns", list, form, refused, progress, summary,
    h("p", { class: "tn-help" }, "A campaign flies one scenario many times with the design's dispersions, as `adcs campaign` does, and judges each requirement over the runs. "
      + "It runs as a child of this app and its summary is kept in the app's store; a campaign already there is shown, not flown again."));
}

/** A sweep's table and plot, from the runs' own manifests (the app reads them): one metric against the parameter. */
async function sweepView(box, key, names, showRun, metric) {
  const q = `key=${enc(key)}&runs=${names.map(enc).join(",")}`;
  const r = await call(`/v1/sweep?${q}${metric ? `&metric=${enc(metric)}` : ""}`);
  const pick = choice("Metric to plot", r.metrics.map((m) => [m, m]), { value: r.metric, testid: "sweep-metric", onChange: (m) => sweepView(box, key, names, showRun, m).catch((e) => fill(box, banner("error", "Not shown.", e.message))),
    help: "Which of the runs' metrics the table and the plot show against the parameter." });
  fill(box, pick.el,
    table([{ label: key, render: (p) => fmt(p.x), mono: true }, { label: `${r.metric}${r.unit ? ` (${r.unit})` : ""}`, render: (p) => fmt(p.value) },
      { label: "Verdict", render: (p) => (p.pass === 1 ? badge("pass", "ok") : p.pass === 0 ? badge("fail", "error") : "") }, { key: "run", label: "Run", mono: true }],
    r.points, { empty: "No point.", testid: "sweep-table", onRow: (p) => showRun(p.run) }),
    h("div", { class: "tn-figures", "data-testid": "sweep-plot" }, h("figure", { class: "tn-figure" },
      h("img", { src: `/v1/sweep/figure?${q}&metric=${enc(r.metric)}`, alt: `${r.metric} against ${key}` }), h("figcaption", {}, `${r.metric} against ${key}${r.req === null || r.req === undefined ? "" : `, with its requirement ${fmt(r.req)}`}`))));
}

function figures(run) {
  const box = h("div", { class: "tn-figures", "data-testid": "run-figures" }, h("p", { class: "tn-dim" }, "Drawing the figures…"));
  call(`/v1/figures?run=${enc(run)}`).then((r) => {
    fill(box, r.figures.length ? r.figures.map((f) => h("figure", { class: "tn-figure" },
      h("img", { src: `/v1/figure?run=${enc(run)}&name=${enc(f.name)}`, alt: f.title, loading: "lazy", "data-figure": f.name }),
      h("figcaption", {}, f.title, " ", button("SVG", () => keep(`/v1/figure?run=${enc(run)}&name=${enc(f.name)}`, `${f.name}.svg`, "image/svg+xml"), { kind: "quiet", title: "Keep this figure as SVG" }))))
      : h("p", { class: "tn-dim" }, "This run kept no time series (its channels were thinned), so it has no figures."));
  }).catch((e) => fill(box, banner("error", "No figures.", e.message)));
  return box;
}

function reportButtons(run) {
  const stem = run.split("/").pop();
  return toolbar(
    button("Open report", () => openReport(run, "html", false), { testid: "run-open-report", title: "The run's report as a page in a new tab: its provenance, verdicts and every figure" }),
    button("Print report", () => openReport(run, "html", true), { testid: "run-print-report", title: "Open the report and print it (or save it as PDF from the print window)" }),
    button("Report (PDF)", () => openReport(run, "pdf", false), { testid: "run-pdf", title: "The same report as a PDF in a new tab" }),
    button("Export (.trinetra)", () => keep(`/v1/export?run=${enc(run)}`, `${stem}.trinetra`, "application/zip"), { testid: "run-export", title: "The run as one file to send; adcs results import opens it" }));
}

export function runTab(m, ctx) {
  if (ctx && ctx.screen) ctx.screen("run");
  if (!ctx || ctx.mode !== "app") {
    return h("div", { "data-testid": "run" },
      banner("info", "Flying a case needs the installed app.", "This page cannot run the engine. Open TRI-NETRA, the installed application, to fly a case with the C or the Rust flight software and to keep its results, figures and report. "
        + "A page will be able to fly the Rust flight software when the engine is built for WebAssembly (S8.14); the C flight software, campaigns and soft OILS will always need the installed app."),
      h("p", { class: "tn-help", "data-testid": "campaign-needs-app" }, "Campaigns (Monte Carlo and edge runs of a case) need the installed app (TRI-NETRA): it flies them and keeps their summaries."),
      h("p", { class: "tn-help", "data-testid": "sweep-needs-app" }, "A sweep of one parameter over a case needs the installed app (TRI-NETRA): it flies one run for each value."),
      h("p", { class: "tn-help", "data-testid": "oils-needs-app" }, "Soft OILS, the flight software on the emulated flight computer, needs the installed app (TRI-NETRA) with QEMU and the flight software firmware."),
      h("p", { class: "tn-help", "data-testid": "run-needs-app" }, "Flying a case needs the installed app (TRI-NETRA). From a page, Explore still shows the design, its closures and its health map. "
        + "Rust flight software from a page: when the engine builds for WebAssembly (S8.14)."));
  }
  const open = ctx.fingerprint || "";
  const out = h("div", { "data-testid": "run-out" });
  const refused = h("div", { "data-testid": "run-refused" });
  const progress = h("div", {});
  const result = h("div", {});
  const detail = h("div", { "data-testid": "run-detail" });
  const list = h("div", {}, h("p", { class: "tn-dim" }, "Reading the runs…"));
  const form = h("div", {}, h("p", { class: "tn-dim" }, "Reading the cases and scenarios…"));
  let flying = false;

  async function showRun(run) {
    fill(detail, banner("info", "Reading the run…", ""));
    try {
      const r = await call(`/v1/run?run=${enc(run)}`);
      const i = r.inputs || {};
      fill(detail, section(run,
        kv([["Made on", h("span", { "data-testid": "run-design" }, madeOn(r.design && r.design.fingerprint, open))],
          ["Flight image", h("span", { "data-testid": "run-image" }, imageText(r, r.fsw))],
          ["Input hash", i.input_hash || DASH], ["Differs from the scenario", (i.differs || []).join(", ") || "nothing"]]),
        r.oils ? h("div", { "data-testid": "run-oils" }, kv(oilsFacts(r.oils))) : null,
        verdicts(r.metrics), reportButtons(run)),
      section("Figures", figures(run)));
    } catch (e) { fill(detail, banner("error", "Not shown.", e.message)); }
  }

  async function runs() {
    try {
      const r = await call("/v1/runs");
      fill(list, table([{ key: "created", label: "When (UTC)", render: (x) => (x.created || "").replace("T", " ").replace("Z", "") }, { key: "scenario", label: "Scenario", mono: true },
        { key: "case", label: "Case", mono: true }, { key: "pass", label: "Pass / fail", render: (x) => [badge(String(x.pass), "ok"), " ", badge(String(x.fail), x.fail ? "error" : "")] },
        { label: "Design", render: (x) => (x.design ? (x.design === open ? "made on this design" : `made on another design ${String(x.design).slice(0, 12)}…`) : "made from the data folder's files") },
        { label: "Flight software", render: (x) => `${x.fsw || DASH}${x.build_id ? "" : " (no build recorded)"}` }],
      r.runs.slice(0, 200), { empty: `None yet. Runs are kept in ${r.store}.`, testid: "runs-table", onRow: (x) => showRun(x.run) }),
      h("p", { class: "tn-help" }, `Kept in ${r.store}.`));
    } catch (e) { fill(list, banner("error", "The runs could not be read.", e.message)); }
  }

  (async () => {
    try {
      const [v, cat] = await Promise.all([call("/v1/version"), call("/v1/catalogue")]);
      const engineFp = v.design && v.design.fingerprint;
      const cases = cat.cases.filter((c) => c.id !== "case_template" && (!m.cases || m.cases.has(c.id)));
      const scenOpts = (c) => cat.scenarios.filter((s) => s.case === c).map((s) => [s.id, `${s.id} — ${s.label || ""}`]);
      const hint = h("p", { class: "tn-help", "data-testid": "run-hint" });
      let scen = null;
      const scenBox = h("div", {});
      const showHint = () => {
        const s = cat.scenarios.find((x) => x.id === scen.value);
        hint.textContent = s ? `product ${s.product}; ${Math.round(s.duration_s)} s (${(s.duration_s / 60).toFixed(0)} min) of flight unless you set a duration` : "";
      };
      const pickScen = (c) => {
        scen = choice("Scenario", scenOpts(c), { value: scenOpts(c)[0]?.[0] || "", testid: "run-scenario", onChange: showHint,
          help: "What happens in the flight: the mode it starts in, the faults, how long. Only the scenarios of the chosen case are listed." });
        fill(scenBox, scen.el);
        showHint();
      };
      const cs = choice("Case", cases.map((c) => [c.id, `${c.id} — ${c.title}`]), { value: cases[0]?.id || "", testid: "run-case", onChange: pickScen,
        help: "The satellite and its requirements, as the open design holds them; the cases of the opened design are listed." });
      pickScen(cs.value);
      const fsw = choice("Flight software", [["c", "C"], ["rust", "Rust"]], { value: "c", testid: "run-fsw",
        help: "Both are built from the same pseudocode and give the same bytes; the run keeps which one flew and the build it was." });
      const seed = field("Seed", { value: "1", testid: "run-seed", help: "Which draw of the sensor noise, a whole number; 1 is the scenario's own." });
      const dur = field("Duration, seconds", { testid: "run-duration", placeholder: "the scenario's own", help: "How many seconds to fly; leave it blank for the scenario's own length." });
      const mismatch = !open || engineFp !== open;
      /** the flight the form describes, or what is wrong with it, by name */
      const flight = () => {
        const bad = [];
        const s = seed.value.trim();
        if (s !== "" && !/^[0-9]+$/.test(s)) bad.push("Seed: a whole number (0, 1, 2, …).");
        const d = dur.value.trim();
        if (d !== "" && !(Number.isFinite(Number(d)) && Number(d) > 0)) bad.push("Duration: a number of seconds above zero, or leave it blank.");
        if (!scen.value) bad.push("Scenario: this case has no scenario to fly.");
        const body = { scenario: scen.value, case: cs.value, fsw: fsw.value, seed: Number(s || 1) };
        if (d !== "") body.duration_s = Number(d);
        return { bad, body };
      };
      const go = button("Fly it", async () => {
        if (flying) return;
        const { bad, body } = flight();
        if (bad.length) { fill(refused, banner("error", "Not flown.", bad.join(" "))); return; }
        fill(refused);
        flying = true; go.disabled = true;
        fill(result);
        fill(progress, h("div", { "data-testid": "run-progress" }, banner("info", `Flying ${body.scenario} on ${body.case} with the ${body.fsw === "c" ? "C" : "Rust"} flight software…`,
          "One flight at a time; the results appear here when it ends.")));
        try {
          const r = await call("/v1/run", body);
          fill(result, h("div", { "data-testid": "run-result" }, banner("info", `Flown: ${r.scenario} on ${r.case}.`,
            `${fmt(r.duration_s)} s of flight in ${fmt(r.wall_s)} s; kept as ${r.run}.`)));
          await runs();
          await showRun(r.run);
        } catch (e) {
          fill(refused, banner("error", "Not flown.", e.message));
        } finally { flying = false; go.disabled = mismatch; fill(progress); }
      }, { kind: "primary", testid: "run-go", disabled: mismatch, title: "Fly this scenario on the engine with the flight software in the loop, and keep the run" });

      // soft OILS: the same flight on the emulated flight computer
      const oilsStatus = h("p", { class: "tn-help", "data-testid": "oils-status" }, "Looking for QEMU and the firmware…");
      const oilsRefused = h("div", { "data-testid": "oils-refused" });
      const oilsResult = h("div", {});
      call("/v1/oils").then((o) => { oilsStatus.textContent = o.ready ? `QEMU and the flight software firmware are found (${o.firmware}).` : `Soft OILS cannot fly here; missing: ${o.missing.join("; ")}.`; })
        .catch((e) => { oilsStatus.textContent = `Not known: ${e.message}`; });
      const oilsGo = button("Fly on the emulated OBC", async () => {
        if (flying) return;
        const { bad, body } = flight();
        if (bad.length) { fill(oilsRefused, banner("error", "Not flown.", bad.join(" "))); return; }
        fill(oilsRefused); fill(oilsResult);
        body.fsw = "qemu";
        flying = true; oilsGo.disabled = true; go.disabled = true;
        fill(progress, h("div", { "data-testid": "oils-progress" }, banner("info", `Flying ${body.scenario} on ${body.case} on the emulated OBC…`, "The firmware runs in QEMU, step by step; this takes much longer than the same flight in the process.")));
        try {
          const r = await call("/v1/run", body);
          fill(oilsResult, h("div", { "data-testid": "oils-result" }, banner("info", `Flown on the emulated OBC: ${r.scenario} on ${r.case}.`,
            `${fmt(r.duration_s)} s of flight in ${fmt(r.wall_s)} s; kept as ${r.run}. ` + (r.oils ? oilsFacts(r.oils).slice(0, 2).map(([k, v]) => `${k}: ${v}.`).join(" ") : "The run records no timing."))));
          await runs();
          await showRun(r.run);
        } catch (e) { fill(oilsRefused, banner("error", "Not flown.", e.message)); }
        finally { flying = false; oilsGo.disabled = mismatch; go.disabled = mismatch; fill(progress); }
      }, { testid: "oils-go", disabled: mismatch, title: "Fly this scenario with the flight software firmware on the emulated OBC (QEMU), and judge its timing" });

      // a sweep: one run for each value of one setting
      const swKey = field("Setting to sweep", { testid: "sweep-key", mono: true, placeholder: "engine.density_scale", help: "The engine's name for the setting, as `adcs run --set` takes it: a section and a name, such as engine.density_scale or fsw.rw_bandwidth. A name the engine does not read is refused by name." });
      const swFrom = field("From", { testid: "sweep-from", help: "The first value, a number." });
      const swTo = field("To", { testid: "sweep-to", help: "The last value, a number." });
      const swSteps = field("Steps", { value: "3", testid: "sweep-steps", help: "How many values (points) from the first to the last, equally spaced: a whole number from 2 to 50. Each is one flight." });
      const swRefused = h("div", { "data-testid": "sweep-refused" });
      const swProgress = h("div", {});
      const swOut = h("div", {});
      const swGo = button("Sweep it", async () => {
        if (flying) return;
        const { bad, body } = flight();
        const key = swKey.value.trim(), from = Number(swFrom.value.trim()), to = Number(swTo.value.trim()), n = swSteps.value.trim();
        if (!key) bad.push("Setting to sweep: the name of the setting, such as engine.density_scale.");
        if (swFrom.value.trim() === "" || !Number.isFinite(from)) bad.push("From: a number.");
        if (swTo.value.trim() === "" || !Number.isFinite(to)) bad.push("To: a number.");
        if (!/^[0-9]+$/.test(n) || Number(n) < 2 || Number(n) > 50) bad.push("Steps: a whole number from 2 to 50.");
        if (!bad.length && from === to) bad.push("From and To: two different numbers.");
        if (bad.length) { fill(swRefused, banner("error", "Not swept.", bad.join(" "))); return; }
        fill(swRefused); fill(swOut);
        const steps = Number(n), names = [];
        flying = true; swGo.disabled = true; go.disabled = true; oilsGo.disabled = true;
        try {
          for (let i = 0; i < steps; i++) {
            const v = Number((from + ((to - from) * i) / (steps - 1)).toPrecision(12));
            fill(swProgress, h("div", { "data-testid": "sweep-progress" }, banner("info", `Sweeping ${key}: point ${i + 1} of ${steps}, ${key} = ${fmt(v)}…`, "One flight for each value; the table appears when the last ends.")));
            try { names.push((await call("/v1/run", { ...body, set: { [key]: v } })).run); }
            catch (e) { fill(swRefused, banner("error", "Not swept.", `${e.message}${names.length ? ` (${names.length} of ${steps} points had flown: ${names.join(", ")}.)` : ""}`)); if (names.length) await runs(); return; }
          }
          await runs();
          await sweepView(swOut, key, names, showRun, null);
        } catch (e) { fill(swRefused, banner("error", "Not shown.", e.message)); }
        finally { flying = false; swGo.disabled = mismatch; go.disabled = mismatch; oilsGo.disabled = mismatch; fill(swProgress); }
      }, { kind: "primary", testid: "sweep-go", disabled: mismatch, title: "Fly the scenario once for each value, with the setting set to it (adcs run --set), and tabulate one metric against the setting" });
      fill(form, mismatch ? banner("warn", "The installed app flies another design.",
        `The engine in this app reads ${engineFp ? `the design ${engineFp}` : "the data folder's files, not a design"}; the opened design is ${open || "unknown"}. `
        + "Open the design the app flies (start the app on it), or open the app's own design, to fly its cases here.") : null,
      cs.el, scenBox, hint, fsw.el, seed.el, dur.el, toolbar(go),
      h("h3", {}, "Soft OILS"), h("p", { class: "tn-help" }, "The same flight with the flight software firmware on the emulated flight computer (QEMU, a Cortex-M4F): the run is judged like any other and also on its timing, the CPU load and the margin to the deadline."),
      oilsStatus, toolbar(oilsGo), oilsRefused, oilsResult,
      h("h3", {}, "Sweep one setting"), h("p", { class: "tn-help" }, "The case, scenario, flight software, seed and duration above, flown once for each value of one setting."),
      swKey.el, swFrom.el, swTo.el, swSteps.el, toolbar(swGo), swRefused, swProgress, swOut);
    } catch (e) { fill(form, banner("error", "The app did not answer.", e.message)); }
  })();
  runs();
  fill(out, section("Fly a case", form, refused, progress, result,
    h("p", { class: "tn-help" }, "The engine flies the plant, the environment and the orbit with the flight software in the loop, then judges every metric against the case's requirements. Runs go to the app's own store, never into the design.")),
  campaigns((run) => showRun(run)),
  section("Runs", list, detail));
  return h("div", { "data-testid": "run" }, out);
}
