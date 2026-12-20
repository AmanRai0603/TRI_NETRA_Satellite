// edit.js -- TRI-NETRA 3.0, the Edit screen (docs/PLAN_3_0.md D3): "I want to change…", saved as your own named, versioned
// proposal (docs/PROPOSALS.md). Registered once on the shell's rail (shell_app.js); workstream D fills this file.
//
//   the paths      a value or model · a new node (a breakdown) · an interface or contract · algorithm pseudocode · a case or
//                  scenario · Learn text · a requirement or budget · something that needs code (a Request). Each reads today's
//                  design and is checked by the checks the existing editors use (the node id rule of structure.js and
//                  release_edit.js, the answer's bounds of node_model.js, the pseudocode checker pcodeCheck, the case rows the
//                  engine flies), and gives the proposal's changes and its impact summary (changeFor).
//   Save version   the version is written whole and stamped with your key (tnproposal.js); in the installed app it is kept on
//                  this computer (routes_proposal.rs: the library reads it back before it is put in place), in a page it is
//                  handed to you as a file.
//   Share for review  the same version written to the drive's proposals/<id>/<author>_<title>_v<n>.tnproposal, and the
//                  folder's status.json moved to "shared" with its history kept. Nothing is written over or deleted.
//   Version n+1    after a reviewer asks for changes, the next version starts from the one saved: the same id, naming it by
//                  its content hash.
//
// The contract every 3.0 screen keeps with the shell: SCREEN and view(ctx); ctx is the shell's: { design, db, SQL, mode,
// identity, groups, drive, go, screen }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, section, banner, field, choice, button, toolbar, impactList, download } from "./tn_ui.js";
import { readDesign } from "./health.js";
import { pcodeCheck, STEPS } from "./node_model.js";
import { TNDB_SCHEMA } from "./tndb_schema.js";
import { contentHash } from "./tncontent.js";
import { FileRefused, sha256 } from "./tnfile.js";
import { FOLDER, fileName, newId, nextStatus, problems, readStatus, write, read } from "./tnproposal.js";
import { reviewersOf } from "./drive_edit.js";

export const SCREEN = { id: "edit", label: "Edit", workstream: "D",
  what: "I want to change…: a value or model, a new node, a contract, pseudocode, a case or scenario, Learn text, a requirement or something that needs code, saved as your own named, versioned proposal." };

/** The paths, in the order the screen offers them, and the kind of change each makes (tnproposal.js KINDS). */
export const PATHS = [
  { id: "value", label: "A value or a model", kind: "node_revision", help: "A node's stated value, its relation, or the source of either." },
  { id: "node", label: "A new node (a breakdown)", kind: "node_new", help: "A node added to a group, under a node it breaks down." },
  { id: "contract", label: "An interface or contract", kind: "contract", help: "What a node promises the nodes that read it: its unit and bounds." },
  { id: "pseudocode", label: "Algorithm pseudocode", kind: "node_revision", help: "A computing node's pseudocode, from which its C, Rust and MATLAB are generated." },
  { id: "case", label: "A case or scenario", kind: "case", help: "A line of a case the engine flies, or a scenario." },
  { id: "learn", label: "Learn text", kind: "learn", help: "What the Learn screen shows of a node: its explanation, assumptions, equations, sources." },
  { id: "requirement", label: "A requirement or budget", kind: "requirement", help: "A case's requirement (req.*) or a resource it allocates (resources.*)." },
  { id: "request", label: "Something that needs code (a Request)", kind: "request", help: "A change the developers make: the engine, the flight software, the app or a tool." },
];
const NODE_ID = /^[a-z][a-z0-9_]{1,62}$/;
const SCENARIO_ID = /^[a-z][a-z0-9_]{1,62}$/;
/** The fields the value-or-model path changes. */
export const VALUE_FIELDS = ["value.number", "value.source", "relation.expression", "relation.source"];
/** Where a Request goes. */
export const REQUEST_AREAS = ["the engine", "the flight software", "the application", "a tool", "the MATLAB twin", "something else"];
const REQUIREMENT_SECTIONS = ["req", "resources"];
const text = (v) => (v === null || v === undefined ? "" : String(v));
const js = (v) => JSON.stringify(v);

/** The Learn rows a node can be given: design/schema.toml [[learn]] when the schema has them (D5), else the node app's
 *  explanation, theory and evidence fields. */
export function learnKeys(schema = TNDB_SCHEMA) {
  if (schema.learn && schema.learn.length) return schema.learn.filter((r) => r.type !== "fixtures").map((r) => r.key);
  return STEPS.filter((s) => ["explain", "theory", "evidence"].includes(s.id)).flatMap((s) => s.fields.map((f) => f.key)).filter((k) => k !== "fixtures");
}

// ------------------------------------------------------------------ today's design, as the paths read it

function rowsOf(db, sql) { const r = db.exec(sql); return r.length ? r[0].values : []; }

/** What the paths need of today's design (an open sql.js design database). */
export function designFacts(db) {
  const d = readDesign(db);
  const edges = rowsOf(db, 'SELECT "from_node", "to_node", "kind", "label" FROM edge').map(([from, to, kind, label]) => ({ from, to, kind, label }));
  const groups = [...new Set([...d.nodes.values()].map((n) => n.group))].sort();
  return { ...d, edges, groups };
}

/** The nodes that read a node: its edges out, and every node whose inputs name it. */
export function readersOf(facts, id) {
  const out = new Set(facts.edges.filter((e) => e.from === id).map((e) => e.to));
  for (const n of facts.nodes.values()) if ((n.inputs || []).some((i) => i[1] === id)) out.add(n.id);
  out.delete(id);
  return [...out].sort();
}

/** The base a proposal names: the trinetra-content/1 hash of today's design (tnproposal.js designFingerprint). */
export const baseOf = (db) => contentHash(db, "design");

// ------------------------------------------------------------------ the paths

/** One path's changes and impact summary from what the person typed, checked: { changes, impact, problems }. problems are
 *  impact-list items ({ level, text }): a "block" stops the version being saved. */
export function changeFor(pathId, facts, form = {}) {
  const changes = [], impact = [], problems = [];
  const stop = (t) => problems.push({ level: "block", text: t });
  const say = (level, t) => problems.push({ level, text: t });
  const path = PATHS.find((p) => p.id === pathId);
  if (!path) { stop(`${JSON.stringify(pathId)} is not a path: ${PATHS.map((p) => p.id).join(", ")}`); return { changes, impact, problems }; }
  const note = text(form.note).trim();
  const node = (id) => facts.nodes.get(text(id).trim());
  const readers = (id) => {
    for (const r of readersOf(facts, id)) {
      const rn = facts.nodes.get(r);
      impact.push({ aspect: "node", target: r, detail: `reads ${id}${rn && facts.nodes.get(id) && rn.group !== facts.nodes.get(id).group ? ` (group ${rn.group}: across a contract)` : ""}` });
    }
  };
  const needNote = () => { if (!note) stop("Say why: the reviewer reads it with the change."); };
  const sealed = (n) => impact.push({ aspect: "group", target: n.group, detail: `sealed again by a design reviewer when the proposal is accepted` });

  if (pathId === "value" || pathId === "pseudocode" || pathId === "learn") {
    const n = node(form.node);
    if (!text(form.node).trim()) { stop("Choose the node to change."); return { changes, impact, problems }; }
    if (!n) { stop(`${form.node} is no node of today's design.`); return { changes, impact, problems }; }
    let fld, after = text(form.after);
    if (pathId === "value") {
      fld = text(form.field) || VALUE_FIELDS[0];               // what the screen shows chosen before anything is picked
      if (!VALUE_FIELDS.includes(fld)) { stop(`A value or a model changes one of ${VALUE_FIELDS.join(", ")}.`); return { changes, impact, problems }; }
      if (!after.trim()) stop("Give the new value.");
      if (fld === "value.number" && after.trim()) {
        const x = Number(after);
        if (!Number.isFinite(x)) stop(`${after} is not a number.`);
        else {
          const sym = n.content["output.symbol"] || Object.keys((facts.facts.get(n.id) || {}).outputs || {})[0];
          const o = sym && ((facts.facts.get(n.id) || {}).outputs || {})[sym];
          if (o) {
            const [unit, lo, hi] = o;
            if (lo !== null && lo !== undefined && x < Number(lo)) stop(`${x} is below the lowest value ${n.id} may give (${lo}${unit ? ` ${unit}` : ""}, O04): propose a contract change with it.`);
            if (hi !== null && hi !== undefined && x > Number(hi)) stop(`${x} is above the highest value ${n.id} may give (${hi}${unit ? ` ${unit}` : ""}, O04): propose a contract change with it.`);
          }
        }
      }
    } else if (pathId === "pseudocode") {
      fld = "code.pseudocode";
      if (n.behaviour && n.behaviour !== "method") say("warn", `${n.id} is a ${n.behaviour} block today, not a method: the pseudocode makes it computed.`);
      if (!after.trim()) stop("Write the pseudocode.");
      else {
        const symbol = text(n.content["output.symbol"]) || null;
        const checked = pcodeCheck(after, symbol, (n.inputs || []).map((i) => ({ name: i[0] })));
        for (const p of checked.problems) stop(`The pseudocode: ${p}.`);
      }
      impact.push({ aspect: "code", target: n.group, detail: `the group's generated C, Rust and MATLAB are made again from it (tools/groupcode.py)` });
    } else {
      fld = text(form.key);
      if (!learnKeys().includes(fld)) { stop(`Choose what of the Learn text to change: one of ${learnKeys().join(", ")}.`); return { changes, impact, problems }; }
      if (!after.trim()) stop("Write the text.");
      impact.push({ aspect: "learn", target: n.id, detail: `the Learn screen shows the new ${fld}` });
    }
    if (pathId !== "learn") needNote();
    const before = n.content[fld];
    if (text(before) === after && after) stop(`${n.id}'s ${fld} is that already.`);
    changes.push({ kind: path.kind, target: n.id, field: fld, before: before === undefined || before === null ? "" : js(text(before)), after: js(after), note });
    if (pathId !== "learn") { readers(n.id); sealed(n); }
  } else if (pathId === "node") {
    const id = text(form.id).trim(), group = text(form.group).trim(), under = text(form.under).trim(), label = text(form.label).trim();
    if (!NODE_ID.test(id)) stop("The new node's id is lower-case letters, digits and _, starting with a letter (at least two characters).");
    else if (facts.nodes.has(id)) stop(`${id} is taken: a node of group ${facts.nodes.get(id).group} has it.`);
    if (!facts.groups.includes(group)) stop(`Choose the group it joins: one of ${facts.groups.join(", ")}.`);
    if (!label) stop("Give the node a name people read (its label).");
    if (!["declared", "computed"].includes(text(form.kind))) stop("Say whether its answer is a value someone states (declared) or computed from other nodes (computed).");
    if (under && !facts.nodes.has(under)) stop(`${under} is no node of today's design: a breakdown hangs under a node there.`);
    needNote();
    const after = { id, group, label, kind: text(form.kind), under: under || null, question: text(form.question).trim() };
    changes.push({ kind: path.kind, target: id, field: "", before: "", after: js(after), note });
    impact.push({ aspect: "group", target: group, detail: `gains ${id}${under ? `, under ${under}` : ""}; its subsystem engineer gives it to a node engineer once accepted` });
  } else if (pathId === "contract") {
    const n = node(form.node);
    if (!n) { stop(form.node ? `${form.node} is no node of today's design.` : "Choose the node whose contract changes."); return { changes, impact, problems }; }
    const outs = (facts.facts.get(n.id) || {}).outputs || {};
    const out = text(form.output) || Object.keys(outs)[0] || "";
    if (!(out in outs)) { stop(`${n.id} has no output ${out || "(none named)"}: its outputs are ${Object.keys(outs).join(", ") || "none"}.`); return { changes, impact, problems }; }
    const [unit0, lo0, hi0] = outs[out];
    const unit = text(form.unit).trim() || text(unit0);
    const num = (v) => (text(v).trim() === "" ? null : Number(v));
    const lo = num(form.lower), hi = num(form.upper);
    if ((lo !== null && !Number.isFinite(lo)) || (hi !== null && !Number.isFinite(hi))) stop("The bounds are numbers (or empty for none).");
    else if (lo !== null && hi !== null && lo > hi) stop(`The lowest value ${lo} is above the highest ${hi}.`);
    if (lo !== null && !text(form.reasonLower).trim()) stop("Say why that lowest value (O04).");
    if (hi !== null && !text(form.reasonUpper).trim()) stop("Say why that highest value (O04).");
    needNote();
    const before = { output: out, unit: unit0 ?? null, lower: lo0 ?? null, upper: hi0 ?? null };
    const after = { output: out, unit, lower: lo, upper: hi, reason_lower: text(form.reasonLower).trim(), reason_upper: text(form.reasonUpper).trim() };
    if (js({ ...before }) === js({ output: out, unit, lower: lo, upper: hi })) stop("Nothing is changed: the contract is that already.");
    changes.push({ kind: path.kind, target: n.id, field: out, before: js(before), after: js(after), note });
    const rs = readersOf(facts, n.id);
    for (const r of rs) impact.push({ aspect: "contract", target: r, detail: `reads ${n.id}.${out}: its engineer acknowledges the new contract (W4)` });
    if (!rs.length) impact.push({ aspect: "contract", target: n.id, detail: "no node reads it today" });
    sealed(n);
  } else if (pathId === "case") {
    if (text(form.scenario).trim()) {
      const sc = text(form.scenario).trim();
      if (!SCENARIO_ID.test(sc)) stop("A scenario's name is lower-case letters, digits and _, starting with a letter.");
      let body = null;
      try { body = JSON.parse(text(form.after)); } catch (e) { stop(`The scenario is not JSON: ${e.message}`); }
      if (body !== null && (typeof body !== "object" || Array.isArray(body))) stop("A scenario is a JSON object (data/scenario_schema.json).");
      needNote();
      changes.push({ kind: "scenario", target: sc, field: "", before: "", after: body !== null ? js(body) : "", note });
      impact.push({ aspect: "case", target: sc, detail: "flown by the engine once accepted; the scenario editor (B2) checks its fields against data/scenario_schema.json" });
    } else {
      const row = caseRow(facts, form, stop);
      if (row) {
        if (REQUIREMENT_SECTIONS.includes(row.key.split(".")[0])) stop(`${row.key} is a requirement or an allocation: choose "A requirement or budget".`);
        else caseChange(path.kind, row, form, changes, impact, stop, needNote, note);
      }
    }
  } else if (pathId === "requirement") {
    const row = caseRow(facts, form, stop);
    if (row) {
      if (!REQUIREMENT_SECTIONS.includes(row.key.split(".")[0])) stop(`${row.key} is not a requirement or a budget (req.*, resources.*): choose "A case or scenario".`);
      else caseChange(path.kind, row, form, changes, impact, stop, needNote, note);
      if (row.node) impact.push({ aspect: "closure", target: row.node, detail: `the closure that judges against ${row.key} is judged against the new value` });
    }
  } else if (pathId === "request") {
    const title = text(form.title).trim(), body = text(form.body).trim(), area = text(form.area);
    if (!title) stop("Give the request a title.");
    if (!body) stop("Say what is to change, and why: the developers act on it without asking you again.");
    if (!REQUEST_AREAS.includes(area)) stop(`Say where the change is: ${REQUEST_AREAS.join(", ")}.`);
    changes.push({ kind: path.kind, target: area || "something else", field: "", before: "", after: js({ title, body }), note });
    impact.push({ aspect: "code", target: area || "something else", detail: "a code reviewer takes it into the code; the design does not change until it is released" });
  }
  return { changes, impact, problems };
}

function caseRow(facts, form, stop) {
  const cid = text(form.case).trim(), key = text(form.key).trim();
  const rows = facts.cases.get(cid);
  if (!rows) { stop(cid ? `${cid} is no case of today's design: ${[...facts.cases.keys()].join(", ")}.` : "Choose the case."); return null; }
  const row = rows.find((r) => r.key === key);
  if (!row) { stop(key ? `The case ${cid} has no line ${key}.` : "Choose the line of the case to change."); return null; }
  return { ...row, case: cid };
}

function caseChange(kind, row, form, changes, impact, stop, needNote, note) {
  const after = text(form.after).trim();
  if (!after) stop(`Give the new value of ${row.key}.`);
  else if (row.unit && !Number.isFinite(Number(after))) stop(`${row.key} is a number (${row.unit}): ${after} is not one.`);
  if (after === text(row.value)) stop(`${row.key} is ${after} already.`);
  needNote();
  changes.push({ kind, target: row.case, field: row.key, before: js(text(row.value)), after: js(after), note });
  impact.push({ aspect: "case", target: row.case, detail: `${row.key}: ${text(row.value) || "not stated"} → ${after}${row.unit ? ` ${row.unit}` : ""}; its runs are flown again` });
}

// ------------------------------------------------------------------ the proposal

/** The proposal one version makes (tnproposal.js): who (the opened key), base (the design's fingerprint), the changes and
 *  impact (changeFor), a title, a summary and the reviewer. prev: { proposal, hash } of the version before, for version n+1. */
export function draft({ who, base, title, summary = "", reviewer = "", changes, impact, at, prev = null }) {
  if (!who || !who.public_key) throw new FileRefused("Open your key first: a proposal is stamped with it.", "identity");
  return {
    id: prev ? prev.proposal.id : newId(who.fingerprint, at),
    title: text(title).trim() || (prev ? prev.proposal.title : ""), author: who.name, author_key: who.public_key, author_fingerprint: who.fingerprint,
    base_fingerprint: base, version: prev ? prev.proposal.version + 1 : 1, previous: prev ? prev.hash : "",
    reviewer: text(reviewer).trim(), at, summary: text(summary).trim(), changes, impact,
  };
}

/** Write a version: { bytes, hash, name }; refused by name when it is not a proposal or the key is not the author's. */
export async function writeVersion(SQL, p, who) {
  const pr = await problems(p);
  if (pr.length) throw new FileRefused(`Not written: ${pr.join("; ")}`, "proposal");
  const { bytes, hash } = await write(SQL, p, who.key);
  return { bytes, hash, name: fileName(p) };
}

/** Save version: kept on this computer by the installed app (checked there by the library), or handed over as a file. */
export async function saveVersion(ctx, made, { fetchImpl = globalThis.fetch } = {}) {
  if (ctx.mode === "app") {
    const r = await fetchImpl(`/v1/proposal/local?name=${encodeURIComponent(made.name)}`, { method: "POST", headers: { "X-Trinetra": "1", "Content-Type": "application/octet-stream" }, body: made.bytes });
    const j = await r.json().catch(() => ({ error: `${r.status} ${r.statusText}` }));
    if (!r.ok || j.ok === false) throw new FileRefused(`Not saved: ${j.error || r.statusText}`, "save");
    return { where: j.path, kept: true };
  }
  download(made.name, made.bytes);
  return { where: `your downloads (${made.name})`, kept: false };
}

async function writeNew(dir, name, bytes, where) {
  try { await dir.getFileHandle(name); throw new FileRefused(`${where} is there already: a version is never written over (share version n+1)`, "exists"); }
  catch (e) { if (e instanceof FileRefused) throw e; }
  await writeAny(dir, name, bytes, where);
}
async function writeAny(dir, name, bytes, where) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable({ keepExistingData: false });
  try { await w.write(bytes); } catch (e) { await w.abort().catch(() => {}); throw e; }
  await w.close();
  const back = new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer());
  if (back.length !== bytes.length || await sha256(back) !== await sha256(bytes)) throw new FileRefused(`${where} did not read back as written`, "write");
}

/** Share for review: the version into the drive's proposals/<id>/, and its status.json moved to "shared" (history kept).
 *  Returns { path, status }. */
export async function shareVersion(drive, p, made, at) {
  if (!drive) throw new FileRefused("Open the drive's folder first: a proposal is shared to its proposals/ folder.", "drive");
  if (!text(p.reviewer)) throw new FileRefused("Name the reviewer it is shared with.", "reviewer");
  const folder = `${FOLDER}/${p.id}`;
  const dir = await drive.dir(folder, true);
  await writeNew(dir, made.name, made.bytes, `${folder}/${made.name}`);
  let cur = null;
  try { cur = readStatus(await (await (await dir.getFileHandle("status.json")).getFile()).text()); } catch (e) { if (e instanceof FileRefused) throw e; cur = null; }
  const status = nextStatus(cur, { id: p.id, status: "shared", version: p.version, reviewer: p.reviewer, at, by: p.author });
  await writeAny(dir, "status.json", new TextEncoder().encode(JSON.stringify(status, null, 1) + "\n"), `${folder}/status.json`);
  return { path: `${folder}/${made.name}`, status };
}

/** Your proposals on the drive a reviewer asked to change: [{ id, title, version, prev: { proposal, hash } }] — the latest version of
 *  each whose status is changes_asked and whose author key is yours, to continue as version n+1. A version that does not read is
 *  skipped (the Review screen names it). */
export async function waitingOnMe(drive, SQL, who) {
  if (!drive || !who) return [];
  let root;
  try { root = await drive.dir(FOLDER); } catch (e) { return []; }
  const out = [];
  for await (const [id, e] of root.entries()) {
    if (e.kind !== "directory") continue;
    const dir = await root.getDirectoryHandle(id);
    let status = null, best = null;
    for await (const [name, f] of dir.entries()) {
      if (f.kind !== "file") continue;
      if (name === "status.json") { try { status = readStatus(await (await (await dir.getFileHandle(name)).getFile()).text()); } catch (err) { status = null; } continue; }
      if (!/_v\d+\.tnproposal$/.test(name)) continue;
      try {
        const got = await read(SQL, new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer()), { name });
        if (!best || got.proposal.version > best.proposal.version) best = got;
      } catch (err) { /* named on the Review screen */ }
    }
    if (best && status && status.status === "changes_asked" && best.proposal.author_key === who.public_key && status.version === best.proposal.version) {
      out.push({ id, title: best.proposal.title, version: best.proposal.version, reviewer: status.reviewer, prev: best });
    }
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

// ------------------------------------------------------------------ the screen

const st = { path: "value", form: {}, title: "", summary: "", reviewer: "", last: null, done: null };

export function view(ctx) {
  const box = h("div", { "data-testid": "screen-edit" });
  if (ctx && ctx.screen) ctx.screen("edit");
  if (!ctx || !ctx.design || !ctx.db) {
    box.append(section(SCREEN.label, h("p", {}, SCREEN.what), banner("info", "Open a design first.", "Every path reads today's design: what it holds now is what a proposal changes.")));
    return box;
  }
  draw(box, ctx);
  return box;
}

function formFields(ctx, facts, redraw, impact) {
  const f = st.form;
  const set = (k) => (v) => { f[k] = v; impact(); };
  const nodes = [...facts.nodes.keys()].sort();
  const nodeChoice = (label = "The node") => choice(label, [["", "(choose)"], ...nodes.map((n) => [n, `${n}: ${facts.nodes.get(n).label || ""}`])], { value: f.node || "", testid: "edit-node", help: "The node of today's design the change is to.", onChange: (v) => { f.node = v; redraw(); } });
  const after = (label, help, multiline = false) => field(label, { value: f.after || "", testid: "edit-after", multiline, help: help, mono: multiline, onInput: set("after") });
  const note = field("Why", { value: f.note || "", testid: "edit-note", multiline: true, help: "What makes this right: a source, a test, a decision. The reviewer reads it with the change.", onInput: set("note") });
  const cases = [...facts.cases.keys()];
  const caseFields = (filter) => {
    const rows = (facts.cases.get(f.case) || []).filter((r) => filter(r.key.split(".")[0]));
    return [choice("The case", [["", "(choose)"], ...cases.map((c) => [c, c])], { value: f.case || "", testid: "edit-case", help: "A case today's design holds.", onChange: (v) => { f.case = v; f.key = ""; redraw(); } }).el,
      choice("Its line", [["", "(choose)"], ...rows.map((r) => [r.key, `${r.key} = ${r.value || "not stated"}${r.unit ? ` ${r.unit}` : ""}`])], { value: f.key || "", testid: "edit-key", help: "Which line or field: what it holds now is shown.", onChange: (v) => { f.key = v; redraw(); } }).el,
      after("The new value", "In the unit the line states.").el, note.el];
  };
  const n = facts.nodes.get(f.node || "");
  switch (st.path) {
    case "value":
      return [nodeChoice().el, choice("What changes", VALUE_FIELDS.map((k) => [k, k]), { value: f.field || VALUE_FIELDS[0], testid: "edit-field", help: "The stated value, the relation, or the source of either.", onChange: (v) => { f.field = v; redraw(); } }).el,
        n ? h("p", { class: "tn-help", "data-testid": "edit-before" }, `Now: ${text(n.content[f.field || VALUE_FIELDS[0]]) || "not written"}`) : null,
        after("The new value or relation", "A number in the answer's unit, a source id, or the relation in the node's symbols.").el, note.el];
    case "pseudocode":
      return [nodeChoice("The computing node").el, after("The pseudocode", "Pseudocode v2: one fn whose output is the answer's symbol (docs/PSEUDOCODE_V2.md).", true).el, note.el];
    case "learn":
      return [nodeChoice().el, choice("What of the Learn text", [["", "(choose)"], ...learnKeys().map((k) => [k, k])], { value: f.key || "", testid: "edit-key", help: "Which line or field: what it holds now is shown.", onChange: (v) => { f.key = v; redraw(); } }).el,
        n && f.key ? h("p", { class: "tn-help", "data-testid": "edit-before" }, `Now: ${text(n.content[f.key]) || "not written yet"}`) : null,
        after("The new text", "Lists are JSON, as the node app writes them.", true).el, note.el];
    case "node":
      return [field("Its id", { value: f.id || "", testid: "edit-id", help: "Lower-case letters, digits and _, starting with a letter; no node may have it already.", mono: true, onInput: set("id") }).el, field("Its name", { value: f.label || "", testid: "edit-label", help: "What people call it, in words.", onInput: set("label") }).el,
        choice("The group it joins", [["", "(choose)"], ...facts.groups.map((g) => [g, g])], { value: f.group || "", testid: "edit-group", help: "A group of today's design.", onChange: set("group") }).el,
        choice("Under the node", [["", "(none)"], ...nodes.map((x) => [x, x])], { value: f.under || "", testid: "edit-under", help: "The node it breaks down, if it breaks one down.", onChange: set("under") }).el,
        choice("Its answer", [["", "(choose)"], ["declared", "a value someone states"], ["computed", "computed from other nodes"]], { value: f.kind || "", testid: "edit-kind", help: "A value someone states, or a relation computed from other nodes.", onChange: set("kind") }).el,
        field("The question it answers", { value: f.question || "", testid: "edit-question", help: "The question its answer answers, in one sentence.", onInput: set("question") }).el, note.el];
    case "contract": {
      const outs = n ? Object.keys((facts.facts.get(n.id) || {}).outputs || {}) : [];
      return [nodeChoice().el, choice("Its output", outs.map((o) => [o, o]), { value: f.output || outs[0] || "", testid: "edit-output", help: "The output whose contract changes.", onChange: set("output") }).el,
        field("Unit", { value: f.unit || "", testid: "edit-unit", help: "The unit, which states the quantity (O03); empty keeps today's.", onInput: set("unit") }).el,
        field("Lowest value", { value: f.lower || "", testid: "edit-lower", help: "A number, or empty for no lowest value (O04).", onInput: set("lower") }).el, field("Why that lowest", { value: f.reasonLower || "", testid: "edit-reason-lower", help: "Why that lowest value: a bound without its reason cannot be revisited.", onInput: set("reasonLower") }).el,
        field("Highest value", { value: f.upper || "", testid: "edit-upper", help: "A number, or empty for no highest value (O04).", onInput: set("upper") }).el, field("Why that highest", { value: f.reasonUpper || "", testid: "edit-reason-upper", help: "Why that highest value.", onInput: set("reasonUpper") }).el, note.el];
    }
    case "case":
      return [field("A scenario instead (its name; leave empty for a case line)", { value: f.scenario || "", testid: "edit-scenario", help: "Lower-case letters, digits and _: a scenario's name. Empty: change a line of a case.", mono: true, onInput: (v) => { f.scenario = v; redraw(); } }).el,
        ...(text(f.scenario).trim() ? [after("The scenario", "JSON, as data/scenario_schema.json says.", true).el, note.el] : caseFields((s) => !REQUIREMENT_SECTIONS.includes(s)))];
    case "requirement":
      return caseFields((s) => REQUIREMENT_SECTIONS.includes(s));
    case "request":
      return [field("Title", { value: f.title || "", testid: "edit-request-title", help: "A few words the developers find it by.", onInput: set("title") }).el,
        field("What is to change, and why", { value: f.body || "", testid: "edit-request-body", help: "What is wrong or missing, what it should do, and why: they act on it without asking you again.", multiline: true, onInput: set("body") }).el,
        choice("Where", [["", "(choose)"], ...REQUEST_AREAS.map((a) => [a, a])], { value: f.area || "", testid: "edit-area", help: "The part of the code the change is in.", onChange: set("area") }).el];
    default: return [];
  }
}

async function draw(box, ctx) {
  const facts = designFacts(ctx.db);
  const who = ctx.identity && ctx.identity.who;
  let reviewers = [];
  try { if (ctx.drive) reviewers = (await reviewersOf(await ctx.drive.groups())).verdicts.filter((v) => !v.problem && v.reviewer.kind === "design").map((v) => v.reviewer.name); } catch (e) { reviewers = []; }
  const redraw = () => { box.replaceChildren(); draw(box, ctx); };
  const out = h("div", { "data-testid": "edit-impact" });
  const msg = h("div", { "data-testid": "edit-msg" });
  let saveBtn = null, shareBtn = null;
  const result = () => changeFor(st.path, facts, { ...st.form, title: st.form.title });
  const impact = () => {
    const r = result();
    const items = [...r.problems];
    if (!who) items.push({ level: "block", text: "Open your key: every version is stamped with it (My work)." });
    if (!text(st.title).trim() && !st.last) items.push({ level: "block", text: "Give the proposal a title: it names the file." });
    for (const c of r.changes) items.push({ level: "info", text: `${c.kind}: ${c.target}${c.field ? `.${c.field}` : ""}: ${c.before || "(new)"} → ${c.after}` });
    for (const i of r.impact) items.push({ level: "warn", text: `${i.aspect} ${i.target}: ${i.detail}` });
    out.replaceChildren(impactList(items));
    const blocked = items.some((i) => i.level === "block");
    if (saveBtn) saveBtn.disabled = blocked;
    if (shareBtn) shareBtn.disabled = blocked || !ctx.drive || !text(st.reviewer);
    return { r, blocked };
  };
  const make = async () => {
    const { r } = impact();
    const at = new Date().toISOString();
    const p = draft({ who, base: await baseOf(ctx.db), title: st.title, summary: st.summary, reviewer: st.reviewer, changes: r.changes, impact: r.impact, at, prev: st.last });
    return { p, made: await writeVersion(ctx.SQL, p, who), at };
  };
  let mine = [];
  try { mine = await waitingOnMe(ctx.drive, ctx.SQL, who); } catch (e) { mine = []; }
  const cont = mine.length ? choice("Continue a proposal a reviewer asked to change", [["", "(a new proposal)"], ...mine.map((m) => [m.id, `${m.title}: version ${m.version + 1} (${m.id})`])],
    { value: st.last && mine.some((m) => m.id === st.last.proposal.id) ? st.last.proposal.id : "", testid: "edit-continue", help: "Its next version keeps its id and title, and names the version the reviewer read.",
      onChange: (v) => { const m = mine.find((x) => x.id === v); st.last = m ? { proposal: m.prev.proposal, hash: m.prev.hash } : null; if (m) st.reviewer = m.reviewer || st.reviewer; st.done = null; redraw(); } }) : null;
  const pick = choice("I want to change…", PATHS.map((p) => [p.id, p.label]), { value: st.path, testid: "edit-path", help: (PATHS.find((p) => p.id === st.path) || {}).help, onChange: (v) => { st.path = v; st.form = {}; st.done = null; redraw(); } });
  const title = field("The proposal's title", { value: st.title, testid: "edit-title", help: st.last ? `Version ${st.last.proposal.version + 1} of ${st.last.proposal.id}: the title stays.` : "Short: it names the file, with your name and the version.", onInput: (v) => { st.title = v; impact(); } });
  const summary = field("Summary", { value: st.summary, testid: "edit-summary", multiline: true, help: "What the proposal does, in a sentence or two.", onInput: (v) => { st.summary = v; } });
  const reviewer = reviewers.length
    ? choice("Shared with", [["", "(choose)"], ...reviewers.map((n) => [n, n])], { value: st.reviewer, testid: "edit-reviewer", help: "A design reviewer on the programme file's list.", onChange: (v) => { st.reviewer = v; impact(); } })
    : field("Shared with", { value: st.reviewer, testid: "edit-reviewer", help: ctx.drive ? "No design reviewer is on this drive's list yet." : "Open the drive to share: its reviewers are listed there.", onInput: (v) => { st.reviewer = v; impact(); } });
  saveBtn = button("Save version", async () => {
    msg.replaceChildren();
    try {
      const { p, made } = await make();
      const saved = await saveVersion(ctx, made);
      st.last = { proposal: p, hash: made.hash, made };
      st.done = `Version ${p.version} of "${p.title}" is saved: ${saved.where}.`;
      redraw();
    } catch (e) { msg.replaceChildren(banner("error", "Not saved.", e.message)); }
  }, { kind: "primary", testid: "edit-save", title: "Write the version, stamped with your key, and keep it on this computer" });
  shareBtn = button("Share for review", async () => {
    msg.replaceChildren();
    try {
      const { p, made, at } = await make();
      const sh = await shareVersion(ctx.drive, p, made, at);
      st.last = { proposal: p, hash: made.hash, made };
      st.done = `Version ${p.version} is shared with ${p.reviewer}: ${sh.path}.`;
      redraw();
    } catch (e) { msg.replaceChildren(banner("error", "Not shared.", e.message)); }
  }, { testid: "edit-share", title: "Write the version to the drive's proposals/ folder for the reviewer" });
  const again = st.last ? button("Start a new proposal", () => { Object.assign(st, { last: null, title: "", summary: "", form: {}, done: null }); redraw(); }, { testid: "edit-new" }) : null;
  box.append(section(SCREEN.label, h("p", {}, SCREEN.what),
    st.done ? h("div", { "data-testid": "edit-done" }, banner("ok", "Written.", st.done)) : null,
    who ? null : banner("warn", "No key is open.", "Open your key in My work: every version is stamped with it."),
    cont ? cont.el : null, pick.el, ...formFields(ctx, facts, redraw, impact), title.el, summary.el, reviewer.el,
    h("h3", {}, "What it changes"), out, toolbar(saveBtn, shareBtn, again), msg));
  impact();
}
