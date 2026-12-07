// run.js -- TRI-NETRA, Explore -> Run (docs/S8_INVENTORY.md S8.5; docs/PLAN_2_0.md S8 "Run"): fly any case and scenario of the
// open design with the C or the Rust flight software, and read what each run says: its metrics and verdicts, its figures, its
// report (open or print), its export, and which design and which sealed flight image made it. The same code path as the earlier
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
      const go = button("Fly it", async () => {
        if (flying) return;
        const bad = [];
        const s = seed.value.trim();
        if (s !== "" && !/^[0-9]+$/.test(s)) bad.push("Seed: a whole number (0, 1, 2, …).");
        const d = dur.value.trim();
        if (d !== "" && !(Number.isFinite(Number(d)) && Number(d) > 0)) bad.push("Duration: a number of seconds above zero, or leave it blank.");
        if (!scen.value) bad.push("Scenario: this case has no scenario to fly.");
        if (bad.length) { fill(refused, banner("error", "Not flown.", bad.join(" "))); return; }
        fill(refused);
        const body = { scenario: scen.value, case: cs.value, fsw: fsw.value, seed: Number(s || 1) };
        if (d !== "") body.duration_s = Number(d);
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
      fill(form, mismatch ? banner("warn", "The installed app flies another design.",
        `The engine in this app reads ${engineFp ? `the design ${engineFp}` : "the data folder's files, not a design"}; the opened design is ${open || "unknown"}. `
        + "Open the design the app flies (start the app on it), or open the app's own design, to fly its cases here.") : null,
      cs.el, scenBox, hint, fsw.el, seed.el, dur.el, toolbar(go));
    } catch (e) { fill(form, banner("error", "The app did not answer.", e.message)); }
  })();
  runs();
  fill(out, section("Fly a case", form, refused, progress, result,
    h("p", { class: "tn-help" }, "The engine flies the plant, the environment and the orbit with the flight software in the loop, then judges every metric against the case's requirements. Runs go to the app's own store, never into the design.")),
  section("Runs", list, detail));
  return h("div", { "data-testid": "run" }, out);
}
