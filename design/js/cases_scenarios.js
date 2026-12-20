// cases_scenarios.js -- TRI-NETRA 3.0, cases, scenarios and the algorithm library (docs/PLAN_3_0.md, workstream B). Registered once on the shell's rail
// (shell_app.js, the screens of 3.0); workstream B fills this file and only this file.
//
// B2, the scenario editor: start from any scenario the open design holds (or one saved here), change its fields -- the start mode, the
// initial attitude and rate, the algorithm in each slot (a dropdown of the algorithms the engine flies there that the product can
// carry), the faults, the environment, the time, and which requirement judges each metric -- and
//   save it      the installed app writes <store>/scenarios/<id>.json (routes_scenario.rs); an id a shipped scenario has is refused
//                by name. A page downloads the file instead.
//   fly it       through the run the installed app flies every scenario with (POST /v1/scenario/run -> routes::fly_one)
//   read it      as the run it equals: `adcs run <base> --set k=v ...`, worked out from what was changed (scenario_edit.js), and
//                what --set cannot say, named
// The fields and their types come from the scenario schema the design holds (data/scenario_schema.json). Sharing a saved scenario
// with the design's other users is a proposal (workstream D).
//
// The contract every 3.0 screen keeps with the shell:
//   SCREEN = { id, label, workstream, what }: its place on the rail (id is also its data-screen and its testid, screen-<id>);
//   view(ctx) returns the screen's element. ctx is the shell's: { design (the open design, see.js's model, or null), db (its
//   sql.js database, or null), SQL, mode ("page" | "app"), identity, groups, drive (the drive the editing code writes, or null),
//   go(nodeKey) (open a node's page), screen(name) (name the screen for its tour and guide) }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, section, toolbar, kv, toast, download, table, tabs, badge } from "./tn_ui.js";
import { getPath, setPath, parseField, setLines } from "./scenario_edit.js";
import { library, tradeFor, rank } from "./algo_library.js";

export const SCREEN = { id: "cases_scenarios", label: "Cases and scenarios", workstream: "B",
  what: "Any case with any compatible scenario, a scenario editor with an algorithm per slot, and the algorithm library with a compare in each slot." };

const enc = encodeURIComponent;

/** A request to the installed app (as run.js makes one): a request that changes something carries the app's own header. */
async function call(path, body) {
  const r = body === undefined ? await fetch(path)
    : await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-Trinetra": "1" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ ok: false, error: `${r.status} ${r.statusText}` }));
  if (!r.ok || j.ok === false) throw new Error(j.error || `${r.status} ${r.statusText}`);
  return j;
}

/** The engine inputs under a prefix of the open design (data/scenarios/, data/algorithms/, ...), each parsed. */
function inputs(db, like) {
  const out = [];
  let st = null;
  try { st = db.prepare("SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE ? ORDER BY \"path\""); st.bind([like]); } catch (e) { return out; }
  try {
    while (st.step()) {
      const [p, body] = st.get();
      try { out.push({ path: p, json: JSON.parse(typeof body === "string" ? body : new TextDecoder().decode(body)) }); } catch (e) { /* not JSON: the engine refuses it by name if it is flown */ }
    }
  } finally { st.free(); }
  return out;
}

/** The requirements a case states (its req.* rows), each [key, "key: label"]. */
function requirements(db, caseId) {
  const out = [];
  let st = null;
  try { st = db.prepare("SELECT \"key\", \"label\" FROM design_case WHERE \"case_id\" = ? AND \"key\" LIKE 'req.%' ORDER BY \"ord\""); st.bind([caseId]); } catch (e) { return out; }
  try { while (st.step()) { const [k, l] = st.get(); out.push([k, l ? `${k}: ${l}` : k]); } } finally { st.free(); }
  return out;
}

// the fields the editor shows, by section: [path, label, help]; their types are the schema's
const FIELDS = [
  ["Start", [["fsw.start_mode", "Start mode", "the mode the flight software boots into"]]],
  ["Initial attitude and rate", [
    ["initial.attitude.kind", "Initial attitude", ""], ["initial.attitude.angle_deg", "Angle [deg]", "for an error from the target or the guidance"],
    ["initial.attitude.axis_body", "Axis, body frame (x, y, z)", ""], ["initial.rate.kind", "Initial rate", ""],
    ["initial.rate.magnitude_deg_s", "Rate magnitude [deg/s]", "a number, or case:<key> to read it from the case"],
    ["initial.rate.value_deg_s", "Rate, body frame (x, y, z) [deg/s]", ""]]],
  ["Environment", [
    ["environment.epoch", "Epoch [years after J2000.0]", "blank: the case's"], ["environment.ltan", "LTAN [h]", "blank: the case's"],
    ["environment.f107", "F10.7 [sfu]", "blank: the design's"], ["environment.f107a", "F10.7, 81-day mean [sfu]", "blank: the design's"],
    ["environment.kp", "Kp", "blank: the design's"], ["environment.ap", "Ap", "blank: the design's"]]],
  ["Time", [["time.dt_s", "Step [s]", ""], ["time.duration_s", "Duration [s]", ""], ["time.record_dt_s", "Recorded every [s]", ""]]],
];

const show = (v) => (v === undefined || v === null ? "" : Array.isArray(v) ? v.join(", ") : String(v));
const tid = (path) => `cs-f-${path.replace(/\./g, "-")}`;

export function view(ctx) {
  const body = h("div", {});
  const root = h("div", { "data-testid": "screen-cases_scenarios" }, section(SCREEN.label, h("p", {}, SCREEN.what), body));
  if (!ctx || !ctx.db) { fill(body, h("p", { class: "tn-help" }, "Open a design above first.")); return root; }
  // each tab's pane is made once and kept, so an edit in progress survives a look at the other tab
  const editor = h("div", { "data-testid": "cs-editor" }), lib = h("div", { "data-testid": "cs-library" });
  fill(body, h("p", { class: "tn-help" }, "It works on the design that is open now."),
    tabs([["Scenario editor", () => editor], ["Algorithm library", () => lib]], { testid: "cs-tabs" }).el);
  start(ctx, editor).catch((e) => fill(editor, banner("error", "The scenario editor did not open.", e.message)));
  libraryTab(ctx, lib).catch((e) => fill(lib, banner("error", "The algorithm library did not open.", e.message)));
  return root;
}

async function start(ctx, body) {
  const app = ctx.mode === "app";
  const shipped = inputs(ctx.db, "data/scenarios/%.json").map(({ path, json }) => ({ id: path.slice("data/scenarios/".length, -".json".length), label: json.label || "", json }));
  const saved = app ? (await call("/v1/scenario/saved")).saved : [];
  const schemaRow = inputs(ctx.db, "data/scenario_schema.json")[0];
  const types = new Map((schemaRow ? schemaRow.json.keys : []).map((k) => [k.path, k]));
  const opts = [...shipped.map((s) => [s.id, `${s.id} -- ${s.label}`]), ...saved.map((s) => [s.id, `${s.id} -- ${s.label || ""} (saved here)`])];
  const pane = h("div", { "data-testid": "cs-form" });
  const base = choice("Start from", [["", "(pick a scenario)"], ...opts], { testid: "cs-base", help: app
    ? "Any scenario the open design holds, or one saved here. Saving writes a scenario of your own; the design's scenarios are never changed."
    : "Any scenario the open design holds. A page saves by downloading the file; the installed app also checks, saves and flies it.",
    onChange: (id) => id && open(ctx, pane, id, { shipped, types, app }).catch((e) => fill(pane, banner("error", `${id} did not open.`, e.message))) });
  fill(body, base.el, app ? null : banner("info", "From a page, the editor downloads the scenario.",
    "Checking it against the product, saving it and flying it need the installed app (TRI-NETRA)."), pane);
}

/** One scenario to edit: the app's answer (its slots checked against the product), or, from a page, the design's own file. */
async function load(ctx, id, { shipped, app }) {
  if (app) return call(`/v1/scenario?id=${enc(id)}`);
  const s = shipped.find((x) => x.id === id);
  const algs = inputs(ctx.db, "data/algorithms/%.json").map((a) => a.json);
  const slots = [...new Set(algs.map((a) => a.slot).filter(Boolean))].map((slot) => ({ slot, flies: getPath(s.json, `fsw.algorithms.${slot}`) || "",
    choices: algs.filter((a) => a.slot === slot).map((a) => ({ id: a.id, label: a.label || a.id, needs: a.needs || [], lacks: [] })) }));
  return { id, shipped: true, scenario: s.json, case: s.json.case, product: s.json.product, slots, page: true };
}

async function open(ctx, pane, id, env) {
  fill(pane, h("p", { class: "tn-help" }, `Opening ${id}...`));
  const info = await load(ctx, id, env);
  const baseS = info.scenario, edited = structuredClone(baseS);
  const bad = new Map();       // field -> its refusal
  const sets = h("div", { "data-testid": "cs-sets" }), out = h("div", { "data-testid": "cs-result" });
  let savedAs = null;          // the id and text last saved, so a flight is of what is shown
  const refresh = () => {
    const { sets: s, not } = setLines(baseS, edited);
    const ref = info.shipped ? id : `<store>/scenarios/${id}.json`;
    fill(sets, h("div", { class: "tn-help" }, "The same flight from the command line:"),
      h("pre", { class: "tn-mono", "data-testid": "cs-sets-line" }, [`adcs run ${ref}`, ...s.map(([k, v]) => `--set ${k}=${v}`)].join(" \\\n    ")),
      not.length ? h("ul", { "data-testid": "cs-sets-not" }, not.map((n) => h("li", {}, `not a setting: ${n}`))) : null);
  };
  const onField = (path, f, meta) => (text) => {
    try { setPath(edited, path, parseField(meta.type, text, path, meta.values || [])); bad.delete(path); f.setError(""); }
    catch (e) { bad.set(path, e.message); f.setError(e.message); }
    refresh();
  };

  const name = field("Name (id)", { value: info.shipped ? `${id}_v2` : id, testid: "cs-id", mono: true, help: "letters, digits, _ - and .; a shipped scenario's id is refused",
    onInput: (v) => { edited.id = v.trim(); } });
  edited.id = name.value;
  const label = field("Label", { value: baseS.label || "", testid: "cs-label", help: "the name lists and reports show for it", onInput: (v) => { edited.label = v; } });

  const groups = FIELDS.map(([title, fields]) => section(title, ...fields.filter(([p]) => env.types.has(p)).map(([path, lab, help]) => {
    const meta = env.types.get(path);
    if (meta.type === "one_of") {
      const c = choice(lab, [["", "(not given)"], ...meta.values.filter((v) => v !== "").map((v) => [v, v])], { value: show(getPath(edited, path)), testid: tid(path), help: help,
        onChange: (v) => { setPath(edited, path, v || undefined); refresh(); } });
      return c.el;
    }
    const f = field(lab, { value: show(getPath(edited, path)), testid: tid(path), help: help, mono: true });
    f.input.addEventListener("change", (e) => onField(path, f, meta)(e.target.value));
    return f.el;
  })));

  const algos = section("Algorithm in each slot", h("p", { class: "tn-help" }, info.page
    ? "Every algorithm of the registry, by slot. From a page the product's devices are not checked; the installed app offers only what the product can carry, and refuses the rest by name."
    : "The algorithms the engine flies in each slot that the product can carry. Left at the default, the slot flies what the product's default is (shown)."),
  ...info.slots.map((sl) => {
    const can = sl.choices.filter((c) => !c.lacks.length), cannot = sl.choices.filter((c) => c.lacks.length);
    return choice(`${sl.slot}`, [["", `the default (${sl.flies || "none"})`], ...can.map((c) => [c.id, `${c.label} (${c.id})`])],
      { value: getPath(edited, `fsw.algorithms.${sl.slot}`) || "", testid: `cs-slot-${sl.slot}`,
        help: cannot.length ? `Not offered, as the product lacks what each needs: ${cannot.map((c) => `${c.id} (${c.lacks.join(", ")})`).join("; ")}.` : "",
        onChange: (v) => { setPath(edited, `fsw.algorithms.${sl.slot}`, v || undefined); refresh(); } }).el;
  }));

  const faultKeys = [...env.types.keys()].filter((k) => k.startsWith("faults[].")).map((k) => k.slice("faults[].".length));
  const faults = field("Faults (a JSON list)", { value: JSON.stringify(edited.faults || [], null, 1), multiline: true, rows: 5, mono: true, testid: "cs-faults",
    help: `Each fault is an object with ${faultKeys.join(", ")}. [] for none.` });
  faults.input.addEventListener("change", (e) => {
    try {
      const v = JSON.parse(e.target.value.trim() || "[]");
      if (!Array.isArray(v) || v.some((x) => x === null || typeof x !== "object" || Array.isArray(x))) throw new Error("faults: a list of objects");
      setPath(edited, "faults", v.length || baseS.faults ? v : undefined); bad.delete("faults"); faults.setError("");
    } catch (err) { bad.set("faults", err.message.startsWith("faults") ? err.message : `faults: not JSON (${err.message})`); faults.setError(bad.get("faults")); }
    refresh();
  });

  const reqs = requirements(ctx.db, info.case);
  const metrics = section("Which requirement judges each metric", ...(edited.metrics || []).map((m, i) =>
    choice(`${m.id} (${m.kind})`, [["", "(none: shown, not judged)"], ...reqs,
      ...(m.requirement && !reqs.some(([k]) => k === m.requirement) ? [[m.requirement, `${m.requirement} (the case does not state it)`]] : [])], { value: m.requirement || "", testid: `cs-metric-${m.id}`, help: "the requirement this metric is judged against, or none to show it unjudged",
      onChange: (v) => { if (v) edited.metrics[i].requirement = v; else delete edited.metrics[i].requirement; refresh(); } }).el));

  const refusedBox = h("div", { "data-testid": "cs-refused" });
  const refuse = (title, why) => fill(refusedBox, banner("error", title, why));
  const ready = () => {
    fill(refusedBox);
    if (bad.size) { refuse("Not saved.", [...bad.values()].join("; ")); return false; }
    return true;
  };
  const save = async (replace) => {
    if (!ready()) return;
    try {
      const r = await call("/v1/scenario/save", { scenario: edited, replace });
      savedAs = { id: r.id, text: JSON.stringify(edited) };
      toast(`Saved ${r.id}${r.replaced ? " (replaced)" : ""}.`, "ok");
      fill(out, banner("ok", `Saved ${r.id}.`, r.file));
    } catch (e) {
      if (/saved here already/.test(e.message)) fill(refusedBox, banner("warn", "Not saved.", e.message, button("Replace it", () => save(true), { testid: "cs-replace" })));
      else refuse("Not saved.", e.message);
    }
  };
  const fsw = choice("Flight software", [["rust", "Rust"], ["c", "C"]], { value: "rust", testid: "cs-fsw", help: "the flight software that flies it: the Rust or the C build" });
  const dur = field("Fly for [s]", { value: "", testid: "cs-duration", help: "blank: the scenario's duration" });
  const fly = async () => {
    fill(refusedBox);
    if (!savedAs || savedAs.id !== edited.id || savedAs.text !== JSON.stringify(edited)) { refuse("Not flown.", "Save the scenario first: a flight is of a saved scenario, as it is shown."); return; }
    let d;
    try { d = parseField("num", dur.value, "Fly for"); } catch (e) { refuse("Not flown.", e.message); return; }
    fill(out, h("p", { class: "tn-help" }, `Flying ${edited.id}...`));
    try {
      const r = await call("/v1/scenario/run", { scenario: edited.id, fsw: fsw.value, ...(d === undefined ? {} : { duration_s: d }) });
      fill(out, kv([["Run", h("span", { "data-testid": "cs-run" }, r.run)], ["Case", r.case], ["Flight software", String(r.fsw || "")]]),
        table([{ key: "id", label: "Metric", mono: true }, { label: "Value", render: (m) => show(m.value) }, { key: "unit", label: "Unit" },
          { label: "Requirement", render: (m) => show(m.req) }, { label: "Verdict", render: (m) => (m.pass === 1 ? "pass" : m.pass === 0 ? "fail" : "--") }],
        r.metrics || [], { testid: "cs-metrics" }));
    } catch (e) { fill(out); refuse("Not flown.", e.message); }
  };

  fill(pane, kv([["Case", info.case], ["Product", info.product], ["Made from", id]]), name.el, label.el, ...groups, algos,
    section("Faults", faults.el), metrics,
    toolbar(env.app ? button("Save", () => save(false), { kind: "primary", testid: "cs-save" }) : null,
      button("Download the file", () => { if (ready()) download(`${edited.id}.json`, new TextEncoder().encode(JSON.stringify(edited, null, 1) + "\n"), "application/json"); }, { testid: "cs-download" })),
    env.app ? toolbar(fsw.el, dur.el, button("Fly", fly, { testid: "cs-fly" })) : null, refusedBox, sets, out);
  refresh();
}

// ---------------------------------------------------------------- B3: the algorithm library, and a compare in each slot

/** The design's engine inputs of one kind, parsed (an id taken from the file's name when the file names none). */
const jsons = (db, dir) => inputs(db, `data/${dir}/%.json`).map(({ path, json }) => ({ id: path.slice(`data/${dir}/`.length, -".json".length), ...json }));

async function libraryTab(ctx, box) {
  const app = ctx.mode === "app";
  const algs = jsons(ctx.db, "algorithms"), scens = jsons(ctx.db, "scenarios"), products = jsons(ctx.db, "products"), trades = jsons(ctx.db, "trades");
  const schemaRow = inputs(ctx.db, "data/scenario_schema.json")[0];
  const slots = schemaRow ? schemaRow.json.algorithm_slots || [] : [];
  const flown = app ? (await call("/v1/scenario/flown")).flown : null;
  const rows = library(algs, scens, products, trades, flown, slots);
  const used = (r) => [r.scenarios.length ? `${r.scenarios.length} scenario(s): ${r.scenarios.join(", ")}` : "", r.products.length ? `product(s): ${r.products.join(", ")}` : "",
    r.trades.length ? `trade(s): ${r.trades.join(", ")}` : ""].filter(Boolean).join("; ") || "--";
  const lib = table([{ key: "slot", label: "Slot", mono: true }, { label: "Algorithm", render: (r) => h("span", {}, r.label, " ", h("code", {}, r.id)) },
    { label: "Needs", render: (r) => r.needs.join(", ") || "--" }, { key: "source", label: "Source" },
    { label: "The engine flies it", render: (r) => (r.flown === null ? "the installed app says" : r.flown ? badge("yes", "ok") : badge("twin only", "")) },
    { label: "Used by", render: used }], rows, { testid: "lib-table" });

  const cmp = h("div", { "data-testid": "lib-compare" });
  const slotPick = choice("Slot", slots.map((s) => [s, s]), { value: slots.includes("detumble") ? "detumble" : slots[0], testid: "lib-slot", help: "the slot whose algorithms are compared", onChange: () => prefill() });
  const scenPick = choice("Scenario", scens.map((s) => [s.id, `${s.id} -- ${s.label || ""}`]), { testid: "lib-scenario", help: "the scenario each algorithm flies; the slot's trade names one", onChange: () => prefill(true) });
  const casePick = field("Case", { value: "", testid: "lib-case", mono: true, help: "blank: the scenario's own" });
  const fsw = choice("Flight software", [["rust", "Rust"], ["c", "C"]], { value: "rust", testid: "lib-fsw", help: "the flight software that flies each: the Rust or the C build" });
  const dur = field("Fly for [s]", { value: "", testid: "lib-duration", help: "blank: the scenario's duration" });
  const chan = field("Overlay", { value: "rate", testid: "lib-channel", mono: true, help: "rate (the body rate's magnitude), or a channel of channels.csv such as q_w" });
  const note = h("p", { class: "tn-help", "data-testid": "lib-trade" });
  // the slot's trade (data/trades) names the scenario it compares on, its duration and the metric that decides
  const prefill = (keepScenario) => {
    const t = tradeFor(trades, slotPick.value, keepScenario ? scenPick.value : null);
    if (t && !keepScenario) { scenPick.input.value = t.scenario; if (t.duration_s) dur.input.value = String(t.duration_s); }
    fill(note, t && t.scenario === scenPick.value ? `The trade ${t.id} compares this slot on ${t.scenario}: ${t.question || ""} Ranked by ${t.objective.metric} (${t.objective.sense})${t.tie_break ? `, then ${t.tie_break.metric} (${t.tie_break.sense})` : ""}.`
      : "No trade compares this slot on this scenario: the results are shown in the order flown.");
  };
  prefill(false);
  fill(cmp, h("p", { class: "tn-help" }, app ? "Flies the scenario once with each algorithm of the slot that the engine flies and the product can carry (seed 1), then overlays the runs."
    : "Comparing flies the scenario once per algorithm: it needs the installed app (TRI-NETRA)."),
  slotPick.el, scenPick.el, casePick.el, note, app ? toolbar(fsw.el, dur.el, chan.el, button("Compare in this slot", () => compare(), { kind: "primary", testid: "lib-go" })) : null,
  h("div", { "data-testid": "lib-progress" }), h("div", { "data-testid": "lib-results" }));
  const progress = cmp.querySelector('[data-testid="lib-progress"]'), results = cmp.querySelector('[data-testid="lib-results"]');

  async function compare() {
    fill(results);
    const slot = slotPick.value, scenario = scenPick.value, c = casePick.value.trim();
    let d;
    try { d = parseField("num", dur.value, "Fly for"); } catch (e) { fill(progress, banner("error", "Not flown.", e.message)); return; }
    try {
      const info = await call(`/v1/scenario?id=${enc(scenario)}${c ? `&case=${enc(c)}` : ""}`);
      const sl = info.slots.find((s) => s.slot === slot);
      const can = sl ? sl.choices.filter((x) => !x.lacks.length) : [], cannot = sl ? sl.choices.filter((x) => x.lacks.length) : [];
      if (!can.length) { fill(progress, banner("warn", "Nothing to compare.", `${info.product} can carry none of the algorithms the engine flies in ${slot}.`)); return; }
      const out = [];
      for (const [i, a] of can.entries()) {
        fill(progress, h("p", { class: "tn-help" }, `Flying ${i + 1} of ${can.length}: ${a.id}...`));
        const r = await call("/v1/scenario/run", { scenario, ...(c ? { case: c } : {}), fsw: fsw.value, ...(d === undefined ? {} : { duration_s: d }), set: { [`fsw.algorithms.${slot}`]: a.id } });
        out.push({ id: a.id, label: a.label, run: r.run, list: r.metrics || [], metrics: Object.fromEntries((r.metrics || []).map((m) => [m.id, m.value])) });
      }
      const t = tradeFor(trades, slot, scenario);
      const rk = rank(out, t && t.scenario === scenario ? t.objective : null, t && t.scenario === scenario ? t.tie_break : null);
      const ordered = rk.order.map((id) => out.find((o) => o.id === id));
      const mids = [...new Set(out.flatMap((o) => o.list.map((m) => m.id)))];
      const verdict = (o, mid) => { const m = o.list.find((x) => x.id === mid); return m ? `${show(m.value)}${m.pass === 0 ? " (fails)" : ""}` : "--"; };
      fill(progress, h("p", { class: "tn-help" }, `${out.length} run(s) of ${scenario} on ${info.case}, one per algorithm.`
        + (cannot.length ? ` Not flown, as ${info.product} lacks what each needs: ${cannot.map((x) => `${x.id} (${x.lacks.join(", ")})`).join("; ")}.` : "")));
      const runs = ordered.map((o) => o.run).join(","), labels = ordered.map((o) => o.id).join(",");
      fill(results,
        table([{ label: "Algorithm", render: (o) => h("span", {}, o.id === rk.best ? badge("best", "ok") : null, " ", h("code", {}, o.id)) },
          ...mids.map((mid) => ({ label: mid, render: (o) => verdict(o, mid) })), { label: "Run", render: (o) => h("code", {}, o.run) }], ordered, { testid: "lib-results-table" }),
        h("div", { class: "tn-figures", "data-testid": "lib-overlay" }, h("figure", { class: "tn-figure" },
          h("img", { src: `/v1/scenario/overlay?runs=${enc(runs)}&labels=${enc(labels)}&channel=${enc(chan.value.trim() || "rate")}`, alt: `${chan.value || "rate"}, run by run` }),
          h("figcaption", {}, `${chan.value.trim() || "rate"} of each run, overlaid`))));
    } catch (e) { fill(progress, banner("error", "Not compared.", e.message)); }
  }

  fill(box, section("Algorithm library", h("p", { class: "tn-help" }, "Every algorithm of the design's registry, by slot: what it needs, where it comes from, whether the engine flies it, and where it is used."), lib),
    section("Compare in this slot", cmp));
}
