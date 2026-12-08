// run_page.js -- TRI-NETRA, Explore -> Run in a page (S8.14 in docs/S8_INVENTORY.md; decision D2): with no installed application,
// a case of the open design flown in the browser by the engine the page carries (design/js/engine_wasm.js: the time engine with
// the Rust flight software, built for WebAssembly), its metrics and verdicts, its facts (the design, the flight software build,
// the engine) and its channels to save. What a page cannot fly is said by name (CANNOT_IN_PAGE): the C flight software, soft
// OILS, campaigns and sweeps, the flight build, a precision orbit outside the ephemeris the design carries. A copy of the page
// built without the engine (tools/pages.py alone) says so, and that the installed application flies every case.
//   runInPage(model, ctx)   ctx: { mode: "page", fingerprint: the open design's, screen(name) }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, badge, table, section, toolbar, kv, download } from "./tn_ui.js";
import { CANNOT_IN_PAGE, designInputs, flightRequest, engineBytes, compileEngine, flyInWorker } from "./engine_wasm.js";

const DASH = "—";
let engine = null;          // the compiled engine, once per page: Promise<WebAssembly.Module | null>
const flown = [];           // this page's flights, newest first: a page keeps no store

function fmt(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return DASH;
  const a = Math.abs(v);
  return a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(3) : String(Number(v.toPrecision(4)));
}

function verdicts(ms) {
  return table([{ key: "id", label: "Metric", mono: true }, { key: "value", label: "Value", render: (m) => fmt(m.value) }, { key: "unit", label: "Unit" },
    { key: "req", label: "Requirement", render: (m) => (m.req === null || m.req === undefined ? DASH : fmt(m.req)) },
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
        out.push({ id: p.slice("data/scenarios/".length, -".json".length), case: s.case || "", label: s.label || "", duration_s: s.time && s.time.duration_s });
      } catch (e) { /* a scenario that is not JSON: the engine refuses it by name if it is flown */ }
    }
  } finally { st.free(); }
  return out;
}

function result(r, open, req) {
  const stem = `${r.scenario}_${r.case}_seed${r.seed}`;
  const enc = new TextEncoder();
  return h("div", { "data-testid": "page-run-result" },
    banner("info", `Flown in this page: ${r.scenario} on ${r.case}.`, `${fmt(r.duration_s)} s of flight in ${fmt(r.page_wall_s)} s, by the engine this page carries, with the Rust flight software. `
      + "Not kept: a page keeps no store. Save its channels or its result to keep them; the installed application keeps every run it flies."),
    kv([["Made on", h("span", { "data-testid": "page-run-design" }, r.design === open ? `this design (${open})` : `another design ${r.design}`)],
      ["Flight software", h("span", { "data-testid": "page-run-fsw" }, `${r.fsw.impl}, build id ${r.fsw.build_id}`)],
      ["Case, scenario, seed, duration", `${r.case} (${r.case_title || ""}), ${r.scenario}, seed ${r.seed}, ${fmt(r.duration_s)} s`],
      ["Engine", `${r.engine}, built for WebAssembly`],
      ["Recorded", `${r.rows} steps of ${r.channels.length} channels`]]),
    verdicts(r.metrics),
    toolbar(
      button("Save channels (CSV)", () => download(`${stem}.channels.csv`, enc.encode(r.channels_csv), "text/csv"), { testid: "page-run-csv", title: "The run's channels as channels.csv, as the installed application writes them" }),
      button("Save the result (JSON)", () => { const { channels_csv: _c, ...rest } = r; download(`${stem}.result.json`, enc.encode(JSON.stringify({ request: { ...req, design: undefined }, result: rest }, null, 1)), "application/json"); },
        { testid: "page-run-json", title: "The run's metrics, verdicts and facts as JSON" })));
}

export function runInPage(m, ctx) {
  const open = (ctx && ctx.fingerprint) || "";
  const form = h("div", { "data-testid": "page-run-form" }, h("p", { class: "tn-dim" }, "Looking for the engine in this page…"));
  const refused = h("div", { "data-testid": "page-run-refused" });
  const progress = h("div", {});
  const out = h("div", {});
  const list = h("div", {});
  let flying = false;

  const showList = () => fill(list, table([{ key: "scenario", label: "Scenario", mono: true }, { key: "case", label: "Case", mono: true },
    { key: "seed", label: "Seed" }, { label: "Duration, s", render: (r) => fmt(r.duration_s) },
    { label: "Pass / fail", render: (r) => { const p = r.metrics.filter((x) => x.pass === 1).length, f = r.metrics.filter((x) => x.pass === 0).length; return [badge(String(p), "ok"), " ", badge(String(f), f ? "error" : "")]; } }],
  flown, { empty: "None yet in this page.", testid: "page-runs", onRow: (r) => fill(out, result(r, open, r.request)) }));

  (async () => {
    if (!engine) engine = engineBytes(document).then((b) => (b ? compileEngine(b) : null));
    let mod = null;
    try { mod = await engine; } catch (e) { fill(form, banner("error", "The engine in this page could not be started.", `${e.message}. The installed app (TRI-NETRA) flies every case.`)); return; }
    if (!mod) {
      fill(form, banner("info", "This copy of the page carries no engine.", "Flying a case from a page needs the page built with the engine (tools/engine_wasm.py page): it flies the Rust flight software here."),
        h("p", { class: "tn-help", "data-testid": "run-needs-app" }, "Flying a case needs the installed app (TRI-NETRA), or this page built with the engine in WebAssembly (tools/engine_wasm.py page), "
          + "which flies the Rust flight software in the browser. From this copy, Explore still shows the design, its closures and its health map."));
      return;
    }
    const scens = scenarios(m.db);
    const cases = [...(m.cases ? m.cases.keys() : [])].filter((c) => c !== "case_template" && scens.some((s) => s.case === c));
    if (!cases.length) { fill(form, banner("warn", "Nothing to fly.", "The open design holds no case with a scenario to fly.")); return; }
    const hint = h("p", { class: "tn-help", "data-testid": "page-run-hint" });
    const scenBox = h("div", {});
    let scen = null;
    const showHint = () => {
      const s = scens.find((x) => x.id === scen.value);
      hint.textContent = s && s.duration_s ? `${Math.round(s.duration_s)} s (${(s.duration_s / 60).toFixed(0)} min) of flight unless you set a duration` : "";
    };
    const pickScen = (c) => {
      const opts = scens.filter((s) => s.case === c).map((s) => [s.id, `${s.id} — ${s.label}`]);
      scen = choice("Scenario", opts, { value: opts[0]?.[0] || "", testid: "page-run-scenario", onChange: showHint,
        help: "What happens in the flight: the mode it starts in, the faults, how long. Only the scenarios of the chosen case are listed." });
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
        r.request = req;
        flown.unshift(r);
        fill(out, result(r, open, req));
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
    section("Flown in this page", list),
    section("Not in a page", h("p", { class: "tn-help" }, "These need the installed application (TRI-NETRA):"), cannot(), ...needsApp()));
}
