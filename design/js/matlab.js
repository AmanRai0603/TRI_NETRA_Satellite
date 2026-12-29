// matlab.js -- TRI-NETRA 3.0, the MATLAB screen (docs/PLAN_3_0.md A6; workstream A's own file, §4.3). Registered once on the
// shell's rail (shell_app.js, the screens of 3.0).
//
// What it does, installed and as a page alike:
//   - takes a case and a scenario (with its seed, duration and settings), a run, or a variation to the MATLAB twin: Export
//     writes one zip laid out as the twin's folder (cases/<case>.csv, data/scenarios/<scenario>.json, run_<name>.m), made
//     here from the open design's rows (designInputs: the bytes tools/from_design.py exports for the twin), so the twin flies
//     exactly what the engine flies;
//   - shows the exact MATLAB lines, by both routes: asils.run on the exported files, and trinetra.open on the design file;
//   - brings the twin's result folder back (asils.result.save writes it): installed, by its path (POST /v1/matlab/import,
//     routes_matlab.rs) or by picking it; as a page, by picking it;
//   - compares it with the engine's run of the same thing, metric by metric (tools/engine_twin.py twin_parity's comparison):
//     the same when every verdict is the same and every value within PARITY_REL of the engine's (owner decision, 28 Dec 2026:
//     the bound the twin suite holds the twin to, t_engine_parity).
//
// The contract every 3.0 screen keeps with the shell: SCREEN = { id, label, workstream, what }; view(ctx) returns the screen's
// element; ctx = { design (see.js's model, or null), db, SQL, mode ("page" | "app"), name, fingerprint, ... }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, badge, table, section, toolbar, kv, download, fileButton, folderButton } from "./tn_ui.js";
import { designInputs, flightRequest, pageEngine, flyInWorker, withCase, keptRuns } from "./engine_wasm.js";
import { scenarioOptions, productClasses, withClasses, caseClass } from "./scenario_match.js";
import { CASE_HEADER } from "./data_in.js";
import { readVariation, flownOf } from "./variation.js";

export const SCREEN = { id: "matlab", label: "MATLAB twin", workstream: "A",
  what: "Export a case, scenario, variation or run for the MATLAB twin, the exact MATLAB lines to fly it, and the twin's results brought back beside the engine's." };

/** The relative bound of "the same metric" between the twin's run and the engine's (owner decision, 28 Dec 2026). */
export const PARITY_REL = 1e-7;

const DASH = "—";
const enc = new TextEncoder();
const fmt = (v) => (v === null || v === undefined || (typeof v === "number" && !Number.isFinite(v)) ? DASH
  : typeof v === "number" ? String(Number(v.toPrecision(10))) : String(v));

// ---------------------------------------------------------------- the export (pure: tests/test_matlab_screen.py)

/** An engine setting's value (as `adcs run --set key=value` takes it: JSON or text) as a MATLAB value. */
export function matlabValue(v) {
  const t = String(v).trim();
  let x;
  try { x = JSON.parse(t); } catch (e) { x = t; }
  if (typeof x === "number" && Number.isFinite(x)) return String(x);
  if (typeof x === "boolean") return x ? "true" : "false";
  if (Array.isArray(x) && x.every((y) => typeof y === "number" && Number.isFinite(y))) return `[${x.join(", ")}]`;
  return `'${String(typeof x === "string" ? x : t).replace(/'/g, "''")}'`;
}

/** The settings as the twin's set struct (asils.run's 'set': '__' for '.'), each key refused by name when MATLAB cannot name it. */
export function setStruct(set) {
  const keys = Object.keys(set || {});
  if (!keys.length) return "struct()";
  const parts = keys.map((k) => {
    const f = k.replace(/\./g, "__");
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(f) || f.length > 63) throw new Error(`setting ${k}: the twin names a setting as a MATLAB field (letters, digits, '.' or '_', starting with a letter, 63 at most)`);
    return `'${f}', ${matlabValue(set[k])}`;
  });
  return `struct(${parts.join(", ")})`;
}

const b64text = (b) => new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));
const safe = (s) => String(s).replace(/[^A-Za-z0-9_.-]+/g, "_");

/** What the twin needs to fly a selection, from the open design's rows (designInputs): { name, files: [[path, text]], lines: { asils,
 *  trinetra (null for a variation's own case) }, caseFile }. sel = { case, scenario, seed, duration_s, set, caseLines, variation,
 *  designFile, fingerprint }. Refused by name when the design does not hold the case or the scenario. */
export function twinExport(design, sel) {
  const scen = String(sel.scenario || ""), cs = String(sel.case || "");
  if (!scen) throw new Error("choose a scenario");
  if (!cs) throw new Error("choose a case");
  const sp = `data/scenarios/${scen}.json`;
  const si = design.inputs.find(([p]) => p === sp);
  if (!si) throw new Error(`the open design holds no scenario ${scen} (${sp})`);
  const lines = sel.caseLines || design.cases.filter(([c]) => c === cs).map(([, l]) => l);
  if (!lines.length) throw new Error(`the open design holds no case ${cs}`);
  const seed = Number.isInteger(Number(sel.seed)) ? Number(sel.seed) : 1;
  const set = { ...(sel.set || {}) };
  if (sel.duration_s !== undefined && sel.duration_s !== null && String(sel.duration_s) !== "") set["engine.duration_s"] = String(sel.duration_s);
  const tag = sel.variation ? `${safe(cs)}__${safe(sel.variation)}` : safe(cs);
  const name = [safe(scen), tag, `s${seed}`, set["engine.duration_s"] ? `${safe(set["engine.duration_s"])}s` : ""].filter(Boolean).join("_");
  const caseFile = `cases/${tag}.csv`;
  const st = setStruct(set);
  const from = `the design ${sel.designFile || "open"}${sel.fingerprint ? ` (fingerprint ${String(sel.fingerprint).slice(0, 16)})` : ""}`;
  const out = `fullfile('store', 'results', '${name}')`;
  const asils = [
    `startup_asils`,
    `rec = asils.run('${scen}', '${caseFile}', 'seed', ${seed}, 'set', ${st});`,
    `asils.result.save(rec, ${out});`,
  ].join("\n");
  const trinetra = sel.caseLines ? null : [
    `tn = trinetra.open('${String(sel.designFile || "design.tndb").replace(/'/g, "''")}');`,
    `trinetra.build(tn);`,
    `rec = trinetra.run(tn, '${scen}', 'case', '${cs}', 'seed', ${seed}, 'set', ${st}, 'figures', false, 'report', false);`,
  ].join("\n");
  const m = [
    `% run_${name}.m -- fly ${scen} on ${cs}${sel.variation ? ` as the variation ${sel.variation}` : ""} in the MATLAB twin, as the engine flies it (seed ${seed}).`,
    `% Exported by TRI-NETRA's MATLAB screen from ${from}. Unzip this zip in the twin's folder (matlab_sils, the folder with`,
    `% startup_asils.m), then run this file there: the run is filed in store/results/${name}/. Bring that folder back to the`,
    `% MATLAB screen to compare it with the engine's run, metric by metric.`,
    asils,
    `fprintf('[trinetra] ${name} filed in %s\\n', ${out});`,
    "",
  ].join("\n");
  const caseText = CASE_HEADER + "\n" + lines.map((l) => l + "\n").join("");
  return { name, caseFile, files: [[caseFile, caseText], [sp, b64text(si[2])], [`run_${name}.m`, m]], lines: { asils, trinetra } };
}

// CRC-32 (IEEE 802.3), for the zip
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** A zip of the files, stored (not compressed), every entry dated 2026-01-01: [[path, text or bytes]] -> bytes. */
export function zipStore(files) {
  const parts = [], central = [];
  let off = 0;
  const u16 = (v) => [v & 0xff, (v >>> 8) & 0xff], u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
  const time = 0, date = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const [path, data] of files) {
    const name = enc.encode(path), body = typeof data === "string" ? enc.encode(data) : data, c = crc32(body);
    const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(c), ...u32(body.length), ...u32(body.length), ...u16(name.length), ...u16(0)];
    parts.push(Uint8Array.from(head), name, body);
    central.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(c), ...u32(body.length), ...u32(body.length),
      ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0o100644 << 16), ...u32(off)]), name);
    off += head.length + name.length + body.length;
  }
  const csize = central.reduce((n, x) => n + x.length, 0);
  const end = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csize), ...u32(off), ...u16(0)]);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of all) { out.set(x, i); i += x.length; }
  return out;
}

// ---------------------------------------------------------------- the comparison (pure)

const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const num = (x) => typeof x === "number" && Number.isFinite(x);

/** A setting's value in one spelling, whichever run wrote it: the engine writes `adcs run --set`'s text (20, [1,2], text), the
 *  twin MATLAB's mat2str (20, [1 2], 'text'). */
export function settingValue(v) {
  let t = String(v).trim();
  const q = /^'(.*)'$/s.exec(t);
  if (q) return q[1].replace(/''/g, "'");
  if (/^\[.*\]$/s.test(t)) t = "[" + t.slice(1, -1).trim().split(/[\s,;]+/).filter(Boolean).join(",") + "]";
  try { const x = JSON.parse(t); return typeof x === "string" ? x : JSON.stringify(x); } catch (e) { return t; }
}

/** A run's settings ({key: value}) from its manifest's inputs.overrides (["key=value", ...]), each value in one spelling. */
export function settingsOf(manifest) {
  const out = {};
  for (const o of list(manifest && manifest.inputs && manifest.inputs.overrides)) {
    const i = String(o).indexOf("=");
    if (i > 0) out[String(o).slice(0, i).trim()] = settingValue(String(o).slice(i + 1));
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** The twin's run against the engine's, metric by metric (tools/engine_twin.py twin_parity: the same pairs, the ratio, the verdicts),
 *  each the same when its verdict is the same and its value within rel of the engine's (|twin - engine| / max(|engine|, 1e-12), as
 *  the twin suite's t_engine_parity measures it); and what each run flew. */
export function parity(twin, engine, rel = PARITY_REL) {
  const tm = list(twin && twin.metrics), em = list(engine && engine.metrics);
  const byId = new Map(em.map((m) => [m.id, m]));
  const rows = tm.map((t) => {
    const e = byId.get(t.id);
    if (!e) return { id: t.id, unit: t.unit || "", twin: t.value, engine: null, diff: null, pass_twin: t.pass, pass_engine: null, same: false, why: "the engine's run has no such metric" };
    const a = t.value, b = e.value;
    const bothNone = !num(a) && !num(b);
    const diff = num(a) && num(b) ? Math.abs(a - b) / Math.max(Math.abs(b), 1e-12) : null;
    const verdict = (t.pass ?? null) === (e.pass ?? null);
    const close = bothNone || (diff !== null && diff <= rel);
    return { id: t.id, unit: t.unit || e.unit || "", twin: a, engine: b, diff, pass_twin: t.pass, pass_engine: e.pass, same: verdict && close,
      why: !verdict ? "the verdicts differ" : close ? "" : diff === null ? "one has a value and the other none" : `differs by ${diff.toExponential(2)} relative` };
  });
  for (const e of em) if (!tm.some((t) => t.id === e.id)) rows.push({ id: e.id, unit: e.unit || "", twin: null, engine: e.value, diff: null, pass_twin: null, pass_engine: e.pass, same: false, why: "the twin's run has no such metric" });
  const g = (m, k) => (k === "set" ? JSON.stringify(settingsOf(m)) : m ? m[k] : undefined);
  const flown = ["scenario", "case", "seed", "duration_s", "set"].map((k) => {
    const t = g(twin, k), e = g(engine, k);
    return { what: k === "set" ? "settings" : k, twin: t, engine: e, same: k === "case" ? caseId(t) === caseId(e) : String(t) === String(e) };
  });
  return { rows, flown, same: rows.filter((r) => r.same).length, total: rows.length, all: rows.length > 0 && rows.every((r) => r.same) && flown.every((f) => f.same) };
}

// a case named by the twin's case file (cases/<id>[__<variation>].csv) or by the engine's id
const caseId = (c) => String(c || "").replace(/^.*[\\/]/, "").replace(/\.csv$/, "");

/** The twin's result folder from its picked files (a FileList, each with webkitRelativePath): { name, manifest, channels }. */
export async function readTwinFolder(files) {
  const all = [...files];
  const find = (n) => all.find((f) => (f.webkitRelativePath || f.name).split("/").slice(-1)[0] === n && (f.webkitRelativePath || f.name).split("/").length <= 2);
  const mf = find("manifest.json");
  if (!mf) throw new Error("the folder has no manifest.json at its top: pick the folder the twin filed the run in (store/results/<name>)");
  let manifest;
  try { manifest = JSON.parse(await mf.text()); } catch (e) { throw new Error(`manifest.json is not JSON (${e.message})`); }
  return checkTwin(manifest, ((mf.webkitRelativePath || "").split("/")[0]) || "the folder", find("channels.csv") ? await find("channels.csv").text() : null);
}

/** A twin's manifest, refused by name when the twin did not write it. */
export function checkTwin(manifest, name, channelsText = null) {
  const engine = String((manifest && manifest.engine) || "");
  if (!engine.startsWith("asils-")) throw new Error(`${name}: its manifest is not the MATLAB twin's (engine ${JSON.stringify(engine)}): bring back the folder the twin wrote`);
  if (!list(manifest.metrics).length) throw new Error(`${name}: its manifest holds no metrics`);
  let channels = null;
  if (channelsText !== null) {
    const ls = channelsText.split(/\r?\n/).filter((l) => l.trim());
    channels = { header: (ls[0] || "").split(","), rows: Math.max(0, ls.length - 1) };
  }
  return { name, manifest, channels };
}

// ---------------------------------------------------------------- the screen

async function call(path, body) {
  const r = body === undefined ? await fetch(path)
    : await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-Trinetra": "1" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.error || `${path}: ${r.status}`);
  return j;
}

function scenarios(db) {
  const out = [];
  const st = db.prepare("SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE 'data/scenarios/%.json' ORDER BY \"path\"");
  try {
    while (st.step()) {
      const [p, body] = st.get();
      try {
        const s = JSON.parse(typeof body === "string" ? body : new TextDecoder().decode(body));
        out.push({ id: p.slice("data/scenarios/".length, -".json".length), case: s.case || "", product: s.product || "", label: s.label || "" });
      } catch (e) { /* not JSON: the engine refuses it by name if it is flown */ }
    }
  } finally { st.free(); }
  return out;
}

const verdictWord = (p) => (p === 1 || p === true ? badge("pass", "ok") : p === 0 || p === false ? badge("fail", "error") : DASH);

function parityView(P) {
  const head = P.all
    ? banner("ok", "The same.", `Every one of the ${P.total} metrics has the engine's verdict and is within ${PARITY_REL} of its value, and both runs flew the same thing.`)
    : banner("warn", "Not the same.", `${P.same} of ${P.total} metrics have the engine's verdict and are within ${PARITY_REL} of its value${P.flown.every((f) => f.same) ? "" : "; the runs did not fly the same thing (below)"}.`);
  return h("div", { "data-testid": "matlab-parity" }, h("div", { "data-testid": "matlab-parity-verdict", "data-same": P.all ? "1" : "0" }, head),
    table([{ key: "what", label: "Flown", mono: true }, { label: "Twin", render: (f) => fmt(f.twin) }, { label: "Engine", render: (f) => fmt(f.engine) },
      { label: "", render: (f) => (f.same ? badge("same", "ok") : badge("differs", "warn")) }], P.flown, { testid: "matlab-parity-flown" }),
    table([{ key: "id", label: "Metric", mono: true }, { key: "unit", label: "Unit" }, { label: "Twin", render: (r) => fmt(r.twin) }, { label: "Engine", render: (r) => fmt(r.engine) },
      { label: "Relative difference", render: (r) => (r.diff === null ? DASH : r.diff.toExponential(2)) },
      { label: "Twin verdict", render: (r) => verdictWord(r.pass_twin) }, { label: "Engine verdict", render: (r) => verdictWord(r.pass_engine) },
      { label: "", render: (r) => (r.same ? badge("same", "ok") : [badge("differs", "warn"), " ", r.why]) }], P.rows, { testid: "matlab-parity-table" }));
}

export function view(ctx) {
  const m = ctx && ctx.design;
  if (!m || !m.db) {
    return h("div", { "data-testid": "screen-matlab" }, section(SCREEN.label, h("p", {}, SCREEN.what),
      banner("info", "No design is open.", "Open a design above: the screen exports the case and scenario the open design holds, as the engine flies them.")));
  }
  const app = ctx.mode === "app";
  const design = designInputs(m.db, ctx.name);
  const scens = withClasses(scenarios(m.db), productClasses(m.db));
  const classOf = (c) => caseClass(m.cases && m.cases.get(c));
  const optsFor = (c) => scenarioOptions(scens, c, classOf(c));
  const cases = [...(m.cases ? m.cases.keys() : [])].filter((c) => c !== "case_template" && optsFor(c).length);

  // the selection: what goes to the twin (and what the engine flies to compare)
  let sel = null, engineRun = null, twinRun = null, exported = null;
  const refused = h("div", { "data-testid": "matlab-refused" });
  const exportBox = h("div", { "data-testid": "matlab-export" });
  const engineBox = h("div", { "data-testid": "matlab-engine" });
  const twinBox = h("div", { "data-testid": "matlab-twin" });
  const parityBox = h("div", {});
  const compare = () => fill(parityBox, engineRun && twinRun ? parityView(parity(twinRun.manifest, engineRun.manifest)) : null);

  const showExport = () => {
    fill(refused); fill(exportBox); exported = null;
    if (!sel) return;
    try {
      exported = twinExport(design, { ...sel, designFile: ctx.name || "design.tndb", fingerprint: ctx.fingerprint });
    } catch (e) { fill(refused, banner("error", "Not exported.", e.message)); return; }
    const X = exported;
    fill(exportBox, section("For the twin",
      kv([["Name", X.name], ["Case file", X.caseFile], ["Files", X.files.map(([p]) => p).join(", ")]]),
      toolbar(button("Export for the twin (zip)", () => download(`${X.name}_twin.zip`, zipStore(X.files), "application/zip"),
        { kind: "primary", testid: "matlab-export-zip", title: "One zip laid out as the twin's folder: unzip it in matlab_sils and run the .m file it holds" })),
      h("p", { class: "tn-help" }, "Unzip it in the twin's folder (matlab_sils, the folder with startup_asils.m) and run the .m it holds; or type these lines there:"),
      h("h3", {}, "By the files (asils.run)"),
      h("pre", { class: "tn-mono", "data-testid": "matlab-lines-asils" }, X.lines.asils),
      h("h3", {}, "By the design (trinetra.open)"),
      X.lines.trinetra ? h("pre", { class: "tn-mono", "data-testid": "matlab-lines-trinetra" }, X.lines.trinetra)
        : h("p", { class: "tn-help", "data-testid": "matlab-lines-trinetra" }, "A variation flies a case of its own, which the design does not hold: fly it by the files."),
      h("p", { class: "tn-help" }, `The run is filed in store/results/${X.name}/ in the twin's folder: bring that folder back below.`)));
  };

  // 1. what to take: a case and scenario, a run, or a variation
  const caseScenario = () => {
    if (!cases.length) return banner("warn", "Nothing to take.", "The open design holds no case with a scenario to fly.");
    const scenBox = h("div", {});
    let scen = null;
    const seed = field("Seed", { value: "1", testid: "matlab-seed", help: "The run's seed (a whole number): the twin draws the same named streams from it as the engine." });
    const dur = field("Duration, s", { value: "", testid: "matlab-duration", help: "Seconds to fly; leave it blank for the scenario's own duration. Set as engine.duration_s for both." });
    const sets = field("Settings", { multiline: true, rows: 3, mono: true, testid: "matlab-settings", placeholder: "engine.f107=180",
      help: "One per line, key=value, as adcs run --set takes them; the twin reads them as its set struct ('__' for '.')." });
    const pick = (c) => { scen = choice("Scenario", optsFor(c), { testid: "matlab-scenario", help: "The case's own scenarios first, then the others whose product fits it (B1)." }); fill(scenBox, scen.el); };
    const cs = choice("Case", cases.map((c) => [c, c]), { testid: "matlab-case", help: "The case to fly, as the open design holds it.", onChange: pick });
    pick(cases[0]);
    const take = button("Take it", () => {
      fill(refused);
      const bad = [];
      const s = seed.value.trim(), d = dur.value.trim();
      if (s !== "" && !/^[0-9]+$/.test(s)) bad.push("Seed: a whole number (0, 1, 2, …).");
      if (d !== "" && !(Number.isFinite(Number(d)) && Number(d) > 0)) bad.push("Duration: a number of seconds above zero, or leave it blank.");
      const set = {};
      for (const l of sets.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
        const i = l.indexOf("=");
        if (i <= 0) bad.push(`Settings: "${l}" is not key=value.`); else set[l.slice(0, i).trim()] = l.slice(i + 1).trim();
      }
      if (bad.length) { fill(refused, banner("error", "Not taken.", bad.join(" "))); return; }
      sel = { case: cs.value, scenario: scen.value, seed: Number(s || 1), duration_s: d === "" ? undefined : d, set };
      engineRun = null; fill(engineBox); compare();
      showExport(); showEngine();
    }, { kind: "primary", testid: "matlab-take", title: "Export this case and scenario for the twin, with the lines to fly it" });
    return h("div", {}, cs.el, scenBox, seed.el, dur.el, sets.el, toolbar(take));
  };

  const fromRun = () => {
    const box = h("div", { "data-testid": "matlab-runs" }, h("p", { class: "tn-dim" }, "Reading the runs…"));
    const takeRun = (man, label, run = "") => {
      const set = settingsOf(man);
      const duration_s = set["engine.duration_s"];
      delete set["engine.duration_s"];
      sel = { case: caseId(man.case), scenario: man.scenario, seed: man.seed ?? 1, duration_s, set };
      engineRun = { manifest: man, label, run };
      showExport(); showEngine(); compare();
    };
    if (app) {
      call("/v1/runs").then((r) => {
        const rs = (r.runs || []).filter((x) => !x.variation);
        fill(box, rs.length ? table([{ key: "run", label: "Run", mono: true }, { key: "scenario", label: "Scenario", mono: true }, { key: "case", label: "Case", mono: true }, { key: "created", label: "Flown" }],
          rs, { testid: "matlab-run-list", onRow: async (x) => {
            try { takeRun((await call(`/v1/matlab/run?run=${encodeURIComponent(x.run)}`)).manifest, x.run, x.run); }
            catch (e) { fill(refused, banner("error", "Not taken.", e.message)); }
          } }) : banner("info", "No run yet.", "Fly one in Run (Explore) or from a case and scenario here; a variation's run is taken from its variation file."));
      }).catch((e) => fill(box, banner("error", "The runs could not be read.", e.message)));
    } else {
      keptRuns.all().then((rs) => {
        const ok = rs.filter((x) => !x.variation);
        fill(box, ok.length ? table([{ key: "scenario", label: "Scenario", mono: true }, { key: "case", label: "Case", mono: true }, { key: "seed", label: "Seed" }, { label: "Duration, s", render: (x) => fmt(x.duration_s) }],
          ok, { testid: "matlab-run-list", onRow: (x) => takeRun({ scenario: x.scenario, case: x.case, seed: x.seed, duration_s: x.duration_s, metrics: x.metrics,
            inputs: { overrides: Object.entries((x.request && x.request.set) || {}).map(([k, v]) => `${k}=${v}`).concat(x.request && x.request.duration_s ? [`engine.duration_s=${x.request.duration_s}`] : []) } }, "flown in this page") })
          : banner("info", "No run kept in this browser.", "Fly one in Run (Explore), or from a case and scenario here."));
      }).catch((e) => fill(box, banner("warn", "No run kept here.", `This browser keeps none for this page (${e.message}).`)));
    }
    return box;
  };

  const fromVariation = () => h("div", {},
    h("p", { class: "tn-help" }, "A variation file (.tnvar, made in Explore's Variations): its case, with the variation's rows in it, and its settings."),
    toolbar(fileButton("Pick a variation file", async (files) => {
      fill(refused);
      try {
        const v = readVariation(ctx.SQL, new Uint8Array(await files[0].arrayBuffer()), files[0].name);
        const fl = flownOf(m, v);
        sel = { case: String(v.base), scenario: String(v.scenario || ""), seed: 1, set: fl.set, caseLines: fl.caseLines || undefined, variation: String(v.id) };
        if (!sel.scenario) throw new Error(`${files[0].name}: the variation names no scenario to fly`);
        engineRun = null; compare();
        showExport(); showEngine();
      } catch (e) { fill(refused, banner("error", "Not taken.", e.message)); }
    }, { accept: ".tnvar", testid: "matlab-variation-file" })));

  const sourceBox = h("div", {});
  const sources = { scenario: caseScenario, run: fromRun, variation: fromVariation };
  const source = choice("Take to the twin", [["scenario", "A case and a scenario"], ["run", "A run"], ["variation", "A variation"]],
    { testid: "matlab-source", help: "What the twin flies: a case and scenario you choose, a run already flown (its scenario, case, seed, duration and settings), or a variation file.",
      onChange: (v) => { sel = null; engineRun = null; showExport(); fill(engineBox); compare(); fill(sourceBox, sources[v]()); } });
  fill(sourceBox, caseScenario());

  // 3. the engine's run to compare with: the run taken, or one flown now with the same selection
  const showEngine = () => {
    if (!sel) { fill(engineBox); return; }
    if (engineRun) {
      fill(engineBox, section("The engine's run", h("div", { "data-testid": "matlab-engine-run", "data-run": engineRun.run || "" },
        banner("info", "The engine's run.", `${engineRun.label}: ${engineRun.manifest.scenario} on ${caseId(engineRun.manifest.case)}, seed ${engineRun.manifest.seed}.`))));
      return;
    }
    const status = h("div", { "data-testid": "matlab-engine-status" });
    const fly = button("Fly it on the engine", async () => {
      fly.disabled = true;
      fill(status, banner("info", "Flying…", `${sel.scenario} on ${sel.case} on the engine${app ? "" : " in this page"}, with the same seed, duration and settings.`));
      try {
        const set = { ...sel.set };
        if (app) {
          if (sel.caseLines) throw new Error("a variation's run is flown in Explore's Variations; take that run here (A run)");
          const body = { scenario: sel.scenario, case: sel.case, fsw: "c", seed: sel.seed };
          if (sel.duration_s !== undefined) body.duration_s = Number(sel.duration_s);
          if (Object.keys(set).length) body.set = set;
          const r = await call("/v1/run", body);
          engineRun = { manifest: (await call(`/v1/matlab/run?run=${encodeURIComponent(r.run)}`)).manifest, label: `flown now, kept as ${r.run}`, run: r.run };
        } else {
          const mod = await pageEngine(document);
          if (!mod) throw new Error("this copy of the page carries no engine (tools/engine_wasm.py page builds one that does)");
          const req = flightRequest(sel.caseLines ? withCase(design, sel.case, sel.caseLines) : design,
            { scenario: sel.scenario, case: sel.case, fsw: "rust", seed: sel.seed, duration_s: sel.duration_s, set: Object.keys(set).length ? set : undefined });
          const r = await flyInWorker(mod, req);
          if (!r.ok) throw new Error(r.error);
          const ov = Object.entries(set).map(([k, v]) => `${k}=${v}`).concat(sel.duration_s !== undefined ? [`engine.duration_s=${sel.duration_s}`] : []);
          engineRun = { manifest: { scenario: r.scenario, case: r.case, seed: r.seed, duration_s: r.duration_s, metrics: r.metrics, inputs: { overrides: ov } },
            label: "flown now in this page (the engine in WebAssembly; DR-vv-003 holds it to the native engine within 5 %)" };
        }
        fill(status);
        showEngine(); compare();
      } catch (e) { fill(status, banner("error", "Not flown.", e.message)); fly.disabled = false; }
    }, { kind: "primary", testid: "matlab-engine-fly", title: "Fly the same selection on the engine, to compare the twin's run with" });
    fill(engineBox, section("The engine's run", h("p", { class: "tn-help" }, "The twin's run is compared with the engine's run of the same selection."), toolbar(fly), status));
  };

  // 4. the twin's result folder, brought back
  const twinStatus = h("div", { "data-testid": "matlab-twin-status" });
  const took = (t) => {
    twinRun = t;
    fill(twinStatus, banner("ok", "Brought back.", `${t.name}: ${t.manifest.scenario} on ${caseId(t.manifest.case)}, seed ${t.manifest.seed}, ${list(t.manifest.metrics).length} metrics${t.channels ? `, ${t.channels.rows} rows of ${t.channels.header.length} channels` : ""}.`));
    compare();
  };
  const dir = field("The twin's result folder", { testid: "matlab-twin-dir", mono: true, placeholder: "…/matlab_sils/store/results/<name>",
    help: "The folder the twin filed the run in (asils.result.save: manifest.json, channels.csv). Installed, type its path; or pick it." });
  fill(twinBox, section("The twin's run",
    app ? h("div", {}, dir.el, toolbar(button("Bring it back", async () => {
      try { const r = await call("/v1/matlab/import", { dir: dir.value }); took({ ...checkTwin(r.manifest, r.dir), channels: r.channels }); }
      catch (e) { fill(twinStatus, banner("error", "Not brought back.", e.message)); }
    }, { kind: "primary", testid: "matlab-twin-import", title: "Read the twin's result folder from its path on this computer" }))) : null,
    toolbar(folderButton("Pick the result folder", async (files) => {
      try { took(await readTwinFolder(files)); } catch (e) { fill(twinStatus, banner("error", "Not brought back.", e.message)); }
    }, { testid: "matlab-twin-pick", title: "Pick the folder the twin filed the run in" })),
    twinStatus));

  return h("div", { "data-testid": "screen-matlab" },
    section(SCREEN.label, h("p", {}, SCREEN.what), source.el, sourceBox, refused),
    exportBox, engineBox, twinBox, parityBox);
}
