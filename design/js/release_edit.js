// release_edit.js -- the release stage on the 2.0 drive (docs/S8_INVENTORY.md S8.12b; docs/OPERATING_2_0.md section 11, W2, W8, W9, W10, W12
// and W13), the logic without the screens (design/js/release_work.js shows it):
//
//   W2   node files issued        parseSheet / issueImpact / issueNodes     a group's breakdown: groups/<g>/nodes/<n>.node.tndb for each new node
//                                                                         and the group file (group_node, member_node), every file or none
//   W13  a node broken down       askBreakdown / breakdownImpact / breakDown   the request in the node file; the node's behaviour becomes its
//                                 reproduce                                children (its relation kept as its estimate), the children issued;
//                                                                         whether the children reproduce the node's cases, by name
//   W8   the design released      integrationChecks / releaseImpact / releaseDesign   design/design-<version>.tnrel signed by the system
//                                                                         engineer with its integration record, design/design.tnrel, its flight
//                                                                         images (the installed app's flight build) in design/flight/, the one before
//                                                                         it in design/archive/, NOTES.md and readable/
//   W9   each level reviews it    releasedDesigns / reviewOf               what each person looks at in the released design (writes nothing)
//   W12  a group's base moves     baseChanges / updateBase                 what changed under a group since its base; group_frame.base, one revision
//   W10  the programme decides    decisionsOf / decideImpact / decide      a decision node of the programme group, signed, sealed as its next release;
//                                                                         taking one back is a later decision that names it
//
// Every check is the repository's own rule or says by name what it cannot do here; nothing is tuned to pass. tests/test_pages.py (ReleaseBrowser)
// holds what is written to tndb check, tndb verify-signature, tools/release.py, tools/flight_build.py verify and tools/design_build.py.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { FileRefused, checkBytes, newFileBytes, sha256 } from "./tnfile.js";
import { contentHash } from "./tncontent.js";
import { sign, checkChain, checkReviewerSeal, KeyError, DESIGN_REVIEWER } from "./tnkeys.js";
import { compile, makeInterpreter } from "./pcode.js";
import { readFormula, formulaCode, DataRefused } from "./data_in.js";
import { health, readDesign, caseIds } from "./health.js";
import { openToWrite, writeAll, entryOf, ownerCheck, registryOf, reviewersOf, reviewerCheck, WRITER_ROLE, CHECKER_ROLE } from "./drive_edit.js";
import { look, releasesOf, releaseProblems, seenReleases, sealGroup, sealState, sealImpact, proposeVersion, bodyText } from "./seal_edit.js";
import { todayOf, redMarks, issuesOf, previewsOf, answersOf } from "./integrate_edit.js";

const text = (v) => (v === null || v === undefined ? "" : String(v));
const now = (drive) => drive.now().toISOString();
const NODE_ID = /^[a-z][a-z0-9_]{1,62}$/;
const SYMBOL = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const SYSTEM_ROLE = "system engineer";
export const PROGRAMME_ROLE = "programme manager";
export const PROGRAMME = "programme";
export const TARGETS = ["posix", "posix-rs", "qemu", "qemu-rs"];
const bad = (items) => items.some((i) => i.level === "block");

/** Write a new file, never over one that is there; read back. */
async function putNew(drive, path, name, bytes) {
  const dir = await drive.dir(path, true);
  try { await dir.getFileHandle(name); throw new FileRefused(`${path}/${name} is there already: nothing was written over it`, "exists"); }
  catch (e) { if (e instanceof FileRefused) throw e; }
  await putAny(dir, name, bytes, `${path}/${name}`);
}
async function putAny(dir, name, bytes, where) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable({ keepExistingData: false });
  try { await w.write(bytes); } catch (e) { await w.abort().catch(() => {}); throw e; }
  await w.close();
  const back = new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer());
  if (back.length !== bytes.length || await sha256(back) !== await sha256(bytes)) throw new FileRefused(`${where} did not read back as written`, "write");
}
async function readBytes(drive, path, name) {
  try { return new Uint8Array(await (await (await (await drive.dir(path)).getFileHandle(name)).getFile()).arrayBuffer()); } catch (e) { return null; }
}
async function remove(drive, path, name) { try { await (await drive.dir(path)).removeEntry(name); } catch (e) { /* not there */ } }
async function filesIn(drive, path, re) {
  const out = [];
  let d;
  try { d = await drive.dir(path); } catch (e) { return out; }
  for await (const [n, e] of d.entries()) if (e.kind === "file" && re.test(n)) out.push(n);
  return out.sort();
}
const utf8 = (s) => new TextEncoder().encode(s);

// ------------------------------------------------------------------ W2: node files issued (the breakdown of a branch)

/** The sheet: one node a line, "id | label | under | answer | node engineer | method (optional)". */
export function parseSheet(textIn) {
  const rows = [], problems = [];
  String(textIn || "").split("\n").forEach((line, i) => {
    if (!line.trim()) return;
    const p = line.split("|").map((x) => x.trim());
    if (p.length < 4 || p.length > 6) { problems.push({ level: "block", text: `Line ${i + 1} reads "id | label | under | answer | node engineer | method": the first four are needed, with | between.` }); return; }
    rows.push({ line: i + 1, id: p[0], label: p[1], under: p[2], output: p[3], engineer: p[4] || "", formula: p[5] || "" });
  });
  return { rows, problems };
}

/** A formula of a sheet line, read; null when none is given. Refused by name when it cannot be read or answers another symbol. */
function methodOf(r) {
  if (!r.formula) return null;
  const f = readFormula(r.formula);
  if (f.symbol !== r.output) throw new DataRefused(`${r.id}: its method answers ${f.symbol}, but the node answers ${r.output}`);
  return f;
}

/** What issuing these nodes does: [{ level, text }]. g: the group; groups: every group; design: today's design; under: a map of the
 *  blocks they may sit under (the group's nodes and the blocks it mounts on). */
export function issueImpact(g, rows, groups, design, who, { parentOf = null } = {}) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const owner = ownerCheck(g, who);
  if (!owner.ok) add("block", owner.why);
  if (!rows.length) add("block", "Give the nodes to issue: one a line, id | label | under | answer | node engineer | method.");
  const taken = new Set([...groups.flatMap((x) => x.nodes.map((n) => n.id)), ...(design ? design.nodes.keys() : [])]);
  const places = new Set([...g.nodes.filter((n) => n.state !== "archived").map((n) => n.id), ...g.mounts.map((m) => m.on_block)]);
  const ids = rows.map((r) => r.id);
  for (const r of rows) {
    const at = `Line ${r.line}`;
    if (!NODE_ID.test(r.id)) add("block", `${at}: ${r.id || "the id"} is not a node id: lower-case letters, digits and _, starting with a letter (fdir_band).`);
    else if (taken.has(r.id)) add("block", `${at}: ${r.id} is taken: a node of the drive or of today's design has that id.`);
    else if (ids.indexOf(r.id) !== ids.lastIndexOf(r.id)) add("block", `${at}: ${r.id} is given twice.`);
    if (!r.label) add("block", `${at}: ${r.id} needs its label, in words.`);
    if (parentOf ? r.under !== parentOf : !places.has(r.under)) add("block", parentOf ? `${at}: ${r.id} sits under ${parentOf}, the node broken down (not ${r.under || "nothing"}).`
      : `${at}: ${r.under || "the block above"} is neither a node of ${g.id} nor a block it mounts on: a node is issued under its own branch.`);
    if (!SYMBOL.test(r.output)) add("block", `${at}: ${r.output || "the answer"} is not a name the node can answer: letters, digits and _ (mag_ok).`);
    if (r.engineer) {
      const k = g.keys.find((x) => x.name === r.engineer);
      if (!k) add("block", `${at}: ${r.engineer} is not registered in ${g.id}: register their key first.`);
      else if (![WRITER_ROLE, CHECKER_ROLE].includes(k.role)) add("block", `${at}: ${r.engineer} is registered in ${g.id} as ${k.role}, not as a node engineer.`);
    }
    try { methodOf(r); } catch (e) { add("block", `${at}: ${e.message}`); }
  }
  if (!bad(out)) {
    for (const r of rows) add("info", `${r.id} (${r.label}) under ${r.under}, answering ${r.output}: ${r.formula ? `its method ${r.formula}` : "open, to be written"}; ${r.engineer ? `written by ${r.engineer}` : "no node engineer yet"}.`);
    add("info", `Writes ${rows.length} node file(s) in groups/${g.id}/nodes/ and groups/${g.id}/${g.id}.group.tndb (one revision), every file or none. Each node is in today's design from ${g.id}'s next release.`);
  }
  return out;
}

/** A new node's file: its identity, its block under `under`, its answer, its method when one is given (inputs wired to the siblings that
 *  answer them, else to what the block above reads by that name). */
export function nodeBytes(SQL, gid, r, { by, at, siblings = [], aboveInputs = [] }) {
  const f = methodOf(r);
  return newFileBytes(SQL, "node", r.id, (db) => {
    db.run("INSERT INTO node VALUES (?, ?, ?, NULL, 'added', 'leaf', ?, 'open', ?, 1)", [r.id, r.id, gid, r.label, r.engineer || null]);
    db.run("INSERT INTO block VALUES (?, ?, 'subsystem', ?, ?, NULL)", [r.id, r.under, f ? "method" : "open", r.engineer || null]);
    db.run("INSERT INTO output VALUES (?, NULL, NULL, NULL, NULL, NULL)", [r.output]);
    db.run("INSERT INTO port VALUES (?, 'out', 'number', 'open', NULL, NULL, ?, NULL, NULL)", [r.output, r.engineer || null]);
    const c = (s, fl, v) => db.run("INSERT INTO content VALUES (?, ?, ?, ?)", [s, fl, v, `issued by ${by}`]);
    c("identity", "label", r.label);
    c("identity", "question", `What is ${r.output}? (${r.label}: issued by ${by} under ${r.under})`);
    c("output", "symbol", r.output);
    if (f) {
      c("identity", "form_kind", "computed");
      c("code", "pseudocode", formulaCode(f, { units: Object.fromEntries(f.inputs.map((n) => [n, "1"])), unitText: "1", name: r.id }));
      for (const name of f.inputs) {
        const sib = siblings.find((s) => s.output === name && s.id !== r.id);
        const above = aboveInputs.find((x) => x[0] === name);
        db.run("INSERT INTO input VALUES (?, ?, ?, NULL)", [name, sib ? sib.id : above ? text(above[1]) : "", sib ? name : above ? above[2] : null]);
        db.run("INSERT INTO port VALUES (?, 'in', 'number', 'open', NULL, NULL, ?, NULL, NULL)", [name, r.engineer || null]);
      }
    }
    db.run("INSERT INTO revision VALUES (1, ?, ?, ?)", [at, by, `issued under ${r.under}${r.engineer ? ` to ${r.engineer}` : ""}`]);
  }, { writtenBy: "TRI-NETRA" });
}

/** Issue the nodes: each node file new, and the group file listing them, every file or none. extra(gs, at): more changes to the group
 *  file in the same revision; more: other sessions (already opened) written with it, and their summaries. */
export async function issueNodes(drive, gid, rows, who, { aboveInputs = [], more = [], moreSummaries = [], summary = null } = {}) {
  const groups = await drive.groups();
  const g = groups.find((x) => x.id === gid);
  const e = entryOf(g, who);
  const name = e ? e.name : who.name;
  const at = now(drive);
  const made = [];
  for (const r of rows) {
    const bytes = nodeBytes(drive.SQL, gid, r, { by: name, at, siblings: rows, aboveInputs });
    const c = checkBytes(drive.SQL, bytes, { name: `${r.id}.node.tndb`, expectKind: "node" });
    if (c.db) c.db.close();
    if (c.problems.length) throw new FileRefused(c.problems.join("\n"), "format");
    made.push([r, bytes]);
  }
  const gs = await openToWrite(drive, `groups/${gid}`, `${gid}.group.tndb`, name);
  const written = [];
  try {
    await gs.change(summary || `issued ${rows.map((r) => r.id).join(", ")}`, (db) => {
      for (const r of rows) {
        db.run("INSERT INTO group_node VALUES (?, ?, NULL, 'added', 'leaf', ?, 'open')", [r.id, r.id, r.label]);
        if (r.engineer) db.run("INSERT INTO member_node VALUES (?, ?, ?)", [r.id, r.engineer, at]);
      }
    });
    for (const [r, bytes] of made) { await putNew(drive, `groups/${gid}/nodes`, `${r.id}.node.tndb`, bytes); written.push(r.id); }
    await writeAll([gs, ...more], [summary || `issued ${rows.map((r) => r.id).join(", ")}`, ...moreSummaries]);
  } catch (err) {
    for (const id of written) await remove(drive, `groups/${gid}/nodes`, `${id}.node.tndb`);
    throw new FileRefused(`${String(err.message || err).split("\n")[0]}\nNothing was issued: no node file is left behind and the group file is as it was.`, err.code || "write");
  } finally { await gs.close(); }
  return rows.map((r) => r.id);
}

// ------------------------------------------------------------------ W13: a node broken down further

const BREAK = "breakdown:";
/** The breakdown requests in a node file: [{ id, at, by, body, state }]. */
export const breakdownRequests = (l) => l.query("SELECT id, at, by, body, state FROM change_request WHERE about = ? ORDER BY at", [`${BREAK}${l.query("SELECT id FROM node")[0][0]}`])
  .map(([id, at, by, body, state]) => ({ id, at, by, body, state }));

/** A node engineer (or anyone who writes the node) asks for it to be broken down: a request in the node file, saved at once. */
export async function askBreakdown(session, body, who) {
  const t = text(body).trim();
  if (!t) throw new FileRefused("Say why it is to be broken down, and into what: the subsystem engineer reads it.", "blocked");
  if (session.dirty) throw new FileRefused("There are changes not saved yet: save them first, then ask.", "blocked");
  const nid = session.query("SELECT id FROM node")[0][0];
  const at = session.now().toISOString();
  await session.change(`asked for ${nid} to be broken down`, (db) => db.run("INSERT INTO change_request VALUES (?, ?, ?, ?, ?, 'asked')", [`break-${nid}-${at}`, at, who, `${BREAK}${nid}`, t]));
  await session.save();
}

/** Every breakdown asked on the drive: [{ group, node, id, at, by, body, state, mounted }] (mounted: a group that mounts on the node). */
export async function breakdownsAsked(drive, groups) {
  const out = [];
  for (const g of groups) for (const n of g.nodes) {
    if (n.state === "archived") continue;
    const l = await look(drive, `groups/${g.id}/nodes`, `${n.id}.node.tndb`);
    if (!l) continue;
    try {
      for (const r of breakdownRequests(l)) out.push({ group: g.id, node: n.id, ...r, mounted: groups.filter((x) => x.mounts.some((m) => m.on_block === n.id)).map((x) => x.id) });
    } finally { l.close(); }
  }
  return out;
}

/** What breaking a node down does. node: { id, body } (bodyText of its file); rows: the children. */
export function breakdownImpact(g, node, rows, groups, design, who) {
  const out = issueImpact(g, rows, groups, design, who, { parentOf: node ? node.id : "" });
  const add = (level, t) => out.push({ level, text: t });
  if (!node) { add("block", "Choose the node to break down."); return out; }
  const b = node.body.block[0] || [];
  const code = (node.body.content.find((c) => c[0] === "code" && c[1] === "pseudocode") || [])[2];
  if (b[3] === "children") add("block", `${node.id} is broken down already: its children are issued; add to them as nodes under it.`);
  else if (!code) add("block", `${node.id} has no relation to keep as its estimate (no method): a node is broken down from what it states.`);
  const sym = (node.body.output[0] || [])[0];
  if (sym && rows.length && !rows.some((r) => r.output === sym)) add("block", `No child answers ${sym}, what ${node.id} answers: one of them must.`);
  if (!bad(out)) {
    add("warn", `${node.id}'s behaviour becomes its children; its method is kept as its estimate. Its content changes, so its signatures no longer hold: its node engineer signs it again.`);
    add("info", `${node.body.fixture.length} case(s) of ${node.id} are run against the children (beside the estimate) before it is released: integration checks that they reproduce them.`);
  }
  return out;
}

/** Break a node down: its file (behaviour children, estimate kept, the request answered) with the children's files and the group file. */
export async function breakDown(drive, gid, nid, rows, who) {
  const groups = await drive.groups();
  const g = groups.find((x) => x.id === gid);
  const e = entryOf(g, who);
  const ns = await openToWrite(drive, `groups/${gid}/nodes`, `${nid}.node.tndb`, e ? e.name : who.name);
  try {
    const body = JSON.parse(bodyText(ns.db));
    const stop = breakdownImpact(g, { id: nid, body }, rows, groups, null, who).filter((i) => i.level === "block");
    if (stop.length) throw new FileRefused(`Not broken down: ${stop.map((i) => i.text).join(" ")}`, "blocked");
    const code = body.content.find((c) => c[0] === "code" && c[1] === "pseudocode")[2];
    await ns.change(`broken down into ${rows.map((r) => r.id).join(", ")}`, (db) => {
      db.run("UPDATE block SET behaviour = 'children', estimate = ?", [code]);
      db.run("UPDATE change_request SET state = 'broken down' WHERE about = ? AND state = 'asked'", [`${BREAK}${nid}`]);
    });
    return await issueNodes(drive, gid, rows, who, { aboveInputs: body.input, more: [ns], moreSummaries: [`broken down into ${rows.map((r) => r.id).join(", ")}; the method kept as its estimate`],
      summary: `${nid} broken down into ${rows.map((r) => r.id).join(", ")}` });
  } finally { await ns.close(); }
}

/** One method (pseudocode) run on named values: its answer `symbol`, or an Error that says why not. */
function runMethod(code, symbol, values, who) {
  const { program, errors } = compile([{ file: `${who}.pc`, text: String(code) }]);
  if (errors.length) throw new Error(`${who}'s method does not read: line ${errors[0].line}: ${errors[0].message}`);
  const fn = Object.values(program.fns).find((x) => x.outs.some((o) => o.name === symbol));
  if (!fn) throw new Error(`${who}'s method has no fn that answers ${symbol}`);
  const args = fn.params.map((p) => { if (!(p.name in values) || !Number.isFinite(Number(values[p.name]))) throw new Error(`${who} reads ${p.name}, which has no value here`); return Number(values[p.name]); });
  return makeInterpreter(program).call(fn.name, args)[fn.outs.findIndex((o) => o.name === symbol)];
}
const within = (got, want, tol) => Number.isFinite(got) && Math.abs(got - want) <= (Number(tol) || 0) * Math.max(Math.abs(want), want === 0 ? 1 : 0);

/** Whether a broken-down node's children reproduce its cases (W13): { verdict: "reproduces" | "does not reproduce" | "cannot be run", lines, runs }.
 *  parent, children: node bodies (bodyText's, or a design node's body). Each case is run on the children in the order they read each
 *  other, and on the estimate beside them. */
export function reproduce(parent, children) {
  const nid = parent.node.id, sym = (parent.output[0] || [])[0];
  const est = (parent.block[0] || [])[5] || (parent.content.find((c) => c[0] === "code" && c[1] === "pseudocode") || [])[2] || "";
  const cases = parent.fixture.map(([name, inputs, expected, tolerance]) => ({ name, inputs: JSON.parse(inputs || "{}"), expected: Number(expected), tolerance }));
  if (!cases.length) return { verdict: "cannot be run", lines: [`${nid} has no case (test vector) to reproduce: give it its cases first`], runs: [] };
  if (!children.length) return { verdict: "cannot be run", lines: [`${nid} has no children yet`], runs: [] };
  const kids = children.map((c) => ({ id: c.node.id, out: (c.output[0] || [])[0], code: (c.content.find((x) => x[0] === "code" && x[1] === "pseudocode") || [])[2] || "", inputs: c.input }));
  const open = kids.filter((k) => !k.code);
  if (open.length) return { verdict: "cannot be run", lines: open.map((k) => `${k.id} has no method yet: it is written first (W3)`), runs: [] };
  if (!kids.some((k) => k.out === sym)) return { verdict: "cannot be run", lines: [`no child of ${nid} answers ${sym}`], runs: [] };
  const runs = cases.map((x) => {
    const values = { ...x.inputs };
    const done = new Set();
    let estimate = null;
    try { estimate = runMethod(est, sym, x.inputs, `${nid}'s estimate`); } catch (e) { estimate = null; }
    try {
      for (let pass = 0; pass < kids.length && done.size < kids.length; pass++) {
        for (const k of kids) {
          if (done.has(k.id)) continue;
          const vals = { ...values };
          let ready = true;
          for (const [name, from] of k.inputs) {
            const sib = kids.find((s) => s.id === from);
            if (sib) { if (!done.has(sib.id)) { ready = false; break; } vals[name] = values[`@${sib.id}`]; }
          }
          if (!ready) continue;
          values[`@${k.id}`] = runMethod(k.code, k.out, vals, k.id);
          done.add(k.id);
        }
      }
      if (done.size < kids.length) throw new Error(`the children read each other in a loop (${kids.filter((k) => !done.has(k.id)).map((k) => k.id).join(", ")})`);
      const got = values[`@${kids.find((k) => k.out === sym).id}`];
      return { name: x.name, expected: x.expected, got, estimate, pass: within(got, x.expected, x.tolerance), tolerance: x.tolerance };
    } catch (e) { return { name: x.name, expected: x.expected, error: e.message, estimate, pass: false }; }
  });
  const failed = runs.filter((r) => !r.pass);
  return {
    verdict: failed.length ? "does not reproduce" : "reproduces", runs,
    lines: failed.length ? failed.map((r) => (r.error ? `case ${r.name}: ${r.error}` : `case ${r.name}: ${nid} expects ${r.expected} and its children give ${r.got}${r.estimate !== null ? ` (the estimate gives ${r.estimate})` : ""}`))
      : [`every case of ${nid} (${runs.length}) is reproduced by its children ${kids.map((k) => k.id).join(", ")}`],
  };
}

/** The breakdowns of a group on the drive, from its node files: [{ node, children, result }]. */
export async function breakdownsOf(drive, g) {
  const bodies = new Map();
  for (const n of g.nodes.filter((x) => x.state !== "archived")) {
    const l = await look(drive, `groups/${g.id}/nodes`, `${n.id}.node.tndb`);
    if (!l) continue;
    try { bodies.set(n.id, JSON.parse(bodyText(l.db))); } finally { l.close(); }
  }
  const out = [];
  for (const [id, b] of bodies) {
    if ((b.block[0] || [])[3] !== "children") continue;
    const kids = [...bodies.values()].filter((c) => (c.block[0] || [])[1] === id);
    out.push({ node: id, children: kids.map((k) => k.node.id), result: reproduce(b, kids) });
  }
  return out;
}

// ------------------------------------------------------------------ W8: the design released

const DESIGN_FILE = /^design-(\d{4}\.\d{1,2}\.\d+)\.tnrel$/;
const vkey = (v) => v.split(".").map(Number);
const vnewer = (a, b) => { const x = vkey(a), y = vkey(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

/** The version the application proposes for a release: year.month.sequence, after every one on the drive. */
export function proposeDesignVersion(released, date) {
  const ym = `${date.getUTCFullYear()}.${date.getUTCMonth() + 1}`;
  const seq = released.map((r) => r.version).filter((v) => v.startsWith(`${ym}.`)).map((v) => vkey(v)[2]);
  return `${ym}.${seq.length ? Math.max(...seq) + 1 : 1}`;
}

/** Where a key is registered as the system engineer (or a deputy of one): { g, entry } or null. */
export function systemEngineerIn(groups, who) {
  for (const g of groups) {
    const e = entryOf(g, who);
    if (!e) continue;
    const dep = e.deputyOf && g.keys.find((k) => k.name === e.deputyOf);
    if (e.role === SYSTEM_ROLE || (dep && dep.role === SYSTEM_ROLE)) return { g, entry: e };
  }
  return null;
}

/** Who may release a design (3.0.0): a design reviewer whose row on the programme file's list holds; { entry: { name, role } } or null.
 *  list: reviewersOf's verdict (releasedDesigns keeps it as released.reviewers). */
export function releaserIn(list, who) {
  const r = reviewerCheck(list || { present: false, verdicts: [] }, who);
  return r.ok ? { entry: { name: r.name, role: DESIGN_REVIEWER } } : null;
}

/** The checks of the signature of a made file: a design reviewer's against the reviewers list (3.0.0); one made under 2.0's rules
 *  through the groups' registries (the first that registers its signer), kept as it was made. */
async function signatureOf(l, kind, groups, list) {
  const s = l.query("SELECT role, signer, key_fingerprint, revision, content_hash, at, statement, signature FROM key_signature ORDER BY n");
  if (!s.length) return { ok: false, verdict: "not signed" };
  const [role, signer, fp, revision, hash, at, statement, signature] = s.at(-1);
  if (role === DESIGN_REVIEWER) {
    try {
      await checkReviewerSeal(list.verdicts, { role, signer, revision, content_hash: hash, at, statement }, signature, fp);
      if (hash !== await contentHash(l.db, kind)) throw new KeyError(`${signer} signed it; it has changed since`);
      return { ok: true, verdict: `signature holds: ${signer} (${role}), on the reviewers list`, signer, group: "programme" };
    } catch (e) { return { ok: false, verdict: `signature does not hold: ${e.message}`, signer }; }
  }
  const g = groups.find((x) => x.keys.some((k) => k.name === signer && k.role === role)) || groups.find((x) => x.keys.some((k) => k.name === signer));
  if (!g) return { ok: false, verdict: `signed by ${signer}, who is registered in no group of this drive`, signer };
  try {
    await checkChain(registryOf(g), { role, signer, revision, content_hash: hash, at, statement }, signature, fp);
    if (hash !== await contentHash(l.db, kind)) throw new KeyError(`${signer} signed it; it has changed since`);
    return { ok: true, verdict: `signature holds: ${signer} (${role}), registered in ${g.id}`, signer, group: g.id };
  } catch (e) { return { ok: false, verdict: `signature does not hold: ${e.message}`, signer }; }
}

/** Every released design on the drive (design/ and design/archive/): [{ version, file, folder, by, at, ok, verdict, groups, record, images, current }]. */
export async function releasedDesigns(drive, groups) {
  const out = [];
  const list = await reviewersOf(groups);
  const current = await readBytes(drive, "design", "design.tnrel");
  const curHash = current ? await sha256(current) : null;
  for (const folder of ["design", "design/archive"]) {
    for (const name of await filesIn(drive, folder, DESIGN_FILE)) {
      const l = await look(drive, folder, name);
      if (!l) continue;
      try {
        const rel = l.query('SELECT "version", "kind", "built_at", "built_by" FROM design_release')[0] || [];
        const sig = await signatureOf(l, "design", groups, list);
        const imgs = await filesIn(drive, folder === "design" ? "design/flight" : folder, new RegExp(`^design-${DESIGN_FILE.exec(name)[1].replace(/\./g, "\\.")}\\.[a-z-]+\\.tnfsw$`));
        const again = l.query("SELECT value FROM meta WHERE key = 'released_again_from'")[0];
        out.push({ version: DESIGN_FILE.exec(name)[1], file: `${folder}/${name}`, folder, kind: text(rel[1]), at: text(rel[2]), by: text(rel[3]), ...sig, againFrom: again ? text(again[0]) : "",
          groups: Object.fromEntries(l.query('SELECT "id", "version" FROM design_group ORDER BY "id"')),
          record: l.query('SELECT "release", "check", "result", "note" FROM integration_record ORDER BY "n"').map(([release, check, result, note]) => ({ release, check, result, note })),
          bodies: new Map(l.query('SELECT "id", "content" FROM design_node').map(([id, c]) => [id, JSON.parse(c).body])),
          images: imgs.map((n) => `${folder === "design" ? "design/flight" : folder}/${n}`), current: !!curHash && folder === "design" && await sha256(l.bytes) === curHash });
      } finally { l.close(); }
    }
  }
  const sorted = out.sort((a, b) => (vnewer(a.version, b.version) ? -1 : 1));
  sorted.reviewers = list;                 // the reviewers list as checked now: who may release (releaserIn)
  return sorted;
}
export const latestReleased = (released) => released.find((r) => r.folder === "design" && r.kind === "released") || null;

const ASSISTANT = /\b(assistant|chatgpt|gpt-\d|copilot|claude|gemini|llm)\b/i;

/** The integration checks of W8 on today's design (see.js's model), each { check, ok, lines }. ctx: { drive, design, groups }. */
export async function integrationChecks(drive, design, groups) {
  const out = [];
  const put = (check, lines, ok = !lines.some((l) => l.startsWith("!"))) => out.push({ check, ok, lines: lines.map((l) => l.replace(/^!/, "")) });
  const rows = await seenReleases(drive, groups);
  const today = todayOf(rows, design);
  const used = design.releasesUsed || {};
  // the seal and the signature chain
  const seal = [];
  for (const [gid, v] of Object.entries(used)) {
    const r = today.find((x) => x.group === gid && x.version === v);
    if (!r) { seal.push(`!${gid} ${v}: today's design holds it, but it is not on the drive`); continue; }
    if (r.rules.length) seal.push(`!${gid} ${v}: ${r.rules[0]}`);
    else if (r.ok === false) seal.push(`!${gid} ${v}: ${r.verdict}`);
    else seal.push(`${gid} ${v}: ${r.ok ? r.verdict : "sealed by the conversion's rules (the baseline), not with a person's key"}`);
  }
  for (const r of today.filter((x) => x.today === "refused")) seal.push(`!${r.group} ${r.version}: ${r.todayText}`);
  put("the seal and the signature chain", seal.length ? seal : ["!today's design holds no release"]);
  // the base still fitting
  const released = await releasedDesigns(drive, groups);
  const last = latestReleased(released);
  const base = [];
  for (const g of groups) {
    if (!(g.id in used)) continue;
    if (last && g.frame.base !== last.version) base.push(`!${g.id} is based on ${g.frame.base || "no released design"}; the design released last is ${last.version}: its subsystem engineer updates its base (W12)`);
    else if (!last && g.frame.base && !/^0\.\d+$/.test(g.frame.base)) base.push(`!${g.id} is based on ${g.frame.base}, which is no released design of this drive`);
    else base.push(`${g.id}: based on ${g.frame.base || "nothing released yet"}${last ? "" : " (this is the first release)"}`);
  }
  put("the base still fitting", base);
  // every node's method, cases and record
  const nodes = [...design.nodes.values()];
  const meth = [];
  let methods = 0, withCases = 0, vectors = 0;
  for (const n of nodes) {
    const code = (n.body.content || []).find((c) => c[0] === "code" && c[1] === "pseudocode");
    if (!n.sealed || (n.sealed === "unconfirmed" && !n.why.length)) meth.push(`!${n.id}: sealed with no record (sealed as ${n.sealed || "nothing"}, no reason)`);
    if (n.behaviour !== "method") continue;
    methods++;
    if (!code || !text(code[2]).trim()) { meth.push(`!${n.id}: its behaviour is a method, and it has none`); continue; }
    const sym = ((n.body.output || [])[0] || [])[0];
    const all = n.body.fixture || [];
    // a flight algorithm's vectors (positional, the doubles as hex: "allocation::dump 1 0") are run by the flight build's own tests
    // (fsw/tests/pcode_vectors.txt, in the seal of every flight image of the release), not by name here
    const vec = all.filter((x) => Array.isArray((() => { try { return JSON.parse(x[1] || "{}"); } catch (e) { return null; } })()));
    if (vec.length) { vectors += vec.length; meth.push(`${n.id}: ${vec.length} flight-algorithm vector(s), run by the flight build's own tests when each flight image is sealed`); }
    const fx = all.filter((x) => !vec.includes(x));
    if (!fx.length) continue;
    withCases++;
    for (const [name, inputs, expected, tol] of fx) {
      try { const got = runMethod(code[2], sym, JSON.parse(inputs || "{}"), n.id); if (!within(got, Number(expected), tol)) meth.push(`!${n.id}: case ${name} expects ${expected} and the method gives ${got}`); }
      catch (e) { meth.push(`!${n.id}: case ${name} cannot be run: ${e.message}`); }
    }
  }
  meth.push(`${methods} method(s), ${withCases} with cases run here${vectors ? `, ${vectors} flight-algorithm vector(s) left to the flight build` : ""}; every node sealed with its record`);
  put("every node's method, cases and record", meth);
  // no relation supplied by an assistant
  const ai = [];
  for (const n of nodes) for (const [s, f, , o] of n.body.content || []) if (["code", "theory", "value"].includes(s) && ASSISTANT.test(text(o))) ai.push(`!${n.id}: its ${s}.${f} says it came from ${o}`);
  put("no relation supplied by an assistant", ai.length ? ai : [`no relation of the ${nodes.length} node(s) names an assistant as its origin`]);
  // both ends of every declared range: the health map's range verdict of every closure, in every case
  const ranges = [];
  const cases = caseIds(design.hd || (design.hd = readDesign(design.db)));
  for (const c of cases) {
    let r;
    try { r = health(design.hd, c, design.evidence ? design.evidence.bundle : null); } catch (e) { ranges.push(`!case ${c}: the health map cannot be worked out: ${e.message}`); continue; }
    for (const x of r.closures) {
      if (x.verdict === "whole") continue;
      ranges.push(`!case ${c}: ${x.id} ${x.verdict === "part" ? "closes for only part of its range" : x.verdict === "blocked" ? `cannot be judged at both ends: ${x.range}` : "does not close"}${x.range && x.verdict !== "blocked" ? ` (${x.range})` : ""}`);
    }
    if (!r.closures.length) ranges.push(`case ${c}: no closure is declared in it`);
  }
  put("both ends of every declared range", ranges.length ? ranges : ["no case to judge a range in"]);
  // the declared loop settling within its tolerance
  const loops = design.loops || [];
  put("the declared loop settling within its tolerance", loops.length
    ? loops.map((l) => `!${l.block} declares the loop ${l.id}: it is iterated outside the tree (tools/pipeline_design.py), so the application cannot show here that it settles within ${l.tolerance}; release it once its relations are methods`)
    : ["no loop is declared in today's design"]);
  // every evidence closure's results made by this design
  const ev = design.closures.filter((c) => c.by === "evidence");
  put("every evidence closure's results made by this design", ev.length
    ? ev.map((c) => `!${c.id} is judged by evidence (${c.metric || "a metric"} of ${c.campaign || "a campaign"}): its results are not checked against this design here; re-fly them in the installed application`)
    : ["no closure is judged by evidence"]);
  // the children reproduce their node's cases (W13)
  const rep = [];
  for (const n of nodes.filter((x) => x.behaviour === "children" && x.estimate)) {
    const kids = nodes.filter((c) => c.parent === n.id).map((c) => c.body);
    const r = reproduce(n.body, kids);
    rep.push(r.verdict === "reproduces" ? r.lines[0] : `!${n.id} ${r.verdict}: ${r.lines.join("; ")}`);
  }
  put("broken-down nodes reproduce their cases", rep.length ? rep : ["no node is broken down"]);
  // before releasing: every red mark raised as an issue, every answer in
  const marks = redMarks(rows, groups, design);
  const issues = await issuesOf(drive, groups, design, marks);
  put("every red mark understood: raised as an issue", marks.length
    ? marks.map((m) => (issues.some((i) => i.evidence.includes(m.what)) ? `${m.what}: raised (${issues.filter((i) => i.evidence.includes(m.what)).map((i) => i.id).join(", ")})` : `!${m.what} is red and no issue is raised on it: raise it (or put it right) first`))
    : ["nothing is red"]);
  const previews = await previewsOf(drive, groups);
  const answers = await answersOf(drive, groups);
  const ans = [];
  for (const p of previews.filter((x) => used[x.group] && !vlt(used[x.group], x.version))) {
    for (const a of p.asks) {
      const got = answers.find((x) => x.release === p.release && x.answering === a);
      if (!got) ans.push(`!${a} has not answered ${p.group} ${p.version}, which moves a value it reads`);
      else if (got.verdict === "object" && !answers.some((x) => x.release === p.release && x.answering === "systems")) ans.push(`!${a} objects to ${p.group} ${p.version} and the system engineer has not decided on it`);
      else ans.push(`${a} answered ${p.group} ${p.version}: ${got.verdict}`);
    }
  }
  put("every answer in", ans.length ? ans : ["no release in today's design moves another group's value"]);
  return out;
}
const vlt = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); return x[0] !== y[0] ? x[0] < y[0] : x[1] < y[1]; };

/** What releasing does: [{ level, text }]. checks: integrationChecks; form: { version, changed, fails, targets }. */
export function releaseImpact(checks, groups, who, form, released, mode) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const se = releaserIn(released.reviewers, who);
  if (!se) add("block", reviewerCheck(released.reviewers || { present: false, verdicts: [] }, who).why);
  for (const c of checks.filter((x) => !x.ok)) add("block", `Refused whole: ${c.check}: ${c.lines.filter((l, i, a) => a.length).slice(0, 4).join("; ")}.`);
  const v = text(form.version).trim();
  if (!/^\d{4}\.\d{1,2}\.\d+$/.test(v)) add("block", "The version is year.month.sequence: 2026.12.1.");
  else if (released.some((r) => r.version === v)) add("block", `Design ${v} is released already: a release is never replaced.`);
  else if (released.length && !vnewer(v, released[0].version)) add("block", `Design ${v} is not newer than design ${released[0].version}.`);
  if (!text(form.changed).trim()) add("block", "Say what changed: it goes to everyone with the release, and into NOTES.md.");
  if (!text(form.fails).trim()) add("block", "Say what still fails, and its issues (or that nothing does): everyone reads it with the release.");
  const t = (form.targets || []).filter((x) => TARGETS.includes(x));
  if (!t.length) add("block", "Choose the flight images to build: at least one target.");
  if (mode !== "app") add("block", "The flight images are built and checked by the flight build of the installed application (TRI-NETRA): open this drive there to release the design. Every check above is shown here as it is.");
  if (!bad(out)) {
    add("info", `Writes design/design-${v}.tnrel, signed with your key as a design reviewer (on the programme file's reviewers list), with its integration record; the same as design/design.tnrel; ${t.length} flight image(s) (${t.join(", ")}) built from it into design/flight/; ${released.some((r) => r.folder === "design") ? "the design before it, with its images, into design/archive/; " : ""}NOTES.md and readable/. Every file or none.`);
  }
  return out;
}

/** The installed app seals one target's image of a released design into the drive's design/flight/. */
async function sealImage(base, file, target) {
  const r = await fetch(`${base}/v1/flight/seal`, { method: "POST", headers: { "Content-Type": "application/json", "X-Trinetra": "1" }, body: JSON.stringify({ target, design: file }) });
  const j = await r.json().catch(() => ({ error: `${r.status} ${r.statusText}` }));
  if (!r.ok || j.ok === false) throw new FileRefused(`the flight image for ${target} was not built: ${j.error || r.statusText}`, "flight");
  if (!j.passed) throw new FileRefused(`the flight image for ${target} did not pass its checks: ${(j.result.checks || []).filter((c) => !c.passed && !String(c.note).startsWith("NOT RUN")).map((c) => `${c.name}: ${c.note}`).join("; ")}`, "flight");
  return j.result;
}

const csv = (rows) => rows.map((r) => r.map((x) => { const s = text(x); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n") + "\n";

/** Release the design: every file or none. ctx: { drive, design (see.js's model, today's design), groups, who, mode, base (the app's url) }. */
export async function releaseDesign({ drive, design, groups, who, mode, base = "" }, form) {
  const checks = await integrationChecks(drive, design, groups);
  const released = await releasedDesigns(drive, groups);
  const stop = releaseImpact(checks, groups, who, form, released, mode).filter((i) => i.level === "block");
  if (stop.length) throw new FileRefused(`Not released: ${stop.map((i) => i.text).join(" ")}`, "blocked");
  const se = releaserIn(released.reviewers, who);
  const v = text(form.version).trim(), at = now(drive), name = `design-${v}.tnrel`;
  const targets = form.targets.filter((x) => TARGETS.includes(x));
  const db = new drive.SQL.Database(design.db.export());
  const record = [];
  const rec = (release, check, result, note) => record.push([record.length + 1, at, se.entry.name, release, check, result, note]);
  for (const c of checks) for (const l of c.lines) rec(`design-${v}`, c.check, c.ok ? "passed" : "refused", l);
  const answers = await answersOf(drive, groups);
  for (const a of answers) rec(a.release, `answer of ${a.answering}`, a.verdict, `${a.by}: ${a.because || a.verdict}; ${a.verdictText}`);
  const written = [];                                       // [path, name, bytes before or null]
  const put = async (path, nm, bytes, replace = false) => {
    const was = await readBytes(drive, path, nm);
    if (was && !replace) throw new FileRefused(`${path}/${nm} is there already: nothing was written over it`, "exists");
    written.push([path, nm, was]);
    await putAny(await drive.dir(path, true), nm, bytes, `${path}/${nm}`);
  };
  const fill = (withImages) => {
    db.run("DELETE FROM design_release");
    db.run("INSERT INTO design_release VALUES (?, 'released', ?, ?, ?, ?)", [v, at, se.entry.name, text(design.meta.needs_application) || null, text(design.meta.toolbox) || null]);
    db.run("DELETE FROM integration_record");
    for (const r of [...record, ...withImages]) db.run("INSERT INTO integration_record VALUES (?, ?, ?, ?, ?, ?, ?)", r);
    db.run("DELETE FROM key_signature");
    for (const [k, val] of [["design_kind", "released"], ["released_from", text((design.designRelease[0] || [])[0])], ["released_by", se.entry.name]]) db.run("INSERT OR REPLACE INTO meta VALUES (?, ?)", [k, val]);
  };
  try {
    fill([]);
    await put("design", name, db.export());                // the images are built from it first
    const images = [];
    for (const t of targets) {
      const r = await sealImage(base, `design/${name}`, t);
      images.push([record.length + images.length + 1, at, se.entry.name, `design-${v}`, `flight image ${t}`, "passed",
        `design/flight/${r.file}: image ${r.image_sha256}, algorithms ${r.algorithms}, ${r.build_id}; ${r.checks.map((c) => `${c.name} ${c.passed ? "passed" : c.note.startsWith("NOT RUN") ? "not run" : "not passed"}`).join(", ")}`]);
      written.push(["design/flight", r.file, null]);
    }
    fill(images);
    const st = { role: se.entry.role, signer: se.entry.name, revision: 0, content_hash: await contentHash(db, "design"), at, statement: `released design ${v}` };
    const signature = await sign(who.key, st);
    db.run("INSERT INTO key_signature VALUES (1, ?, ?, ?, 0, ?, ?, ?, ?)", [st.role, st.signer, who.fingerprint, st.content_hash, st.at, st.statement, signature]);
    const bytes = db.export();
    const c = checkBytes(drive.SQL, bytes, { name, expectKind: "design" });
    if (c.db) c.db.close();
    if (c.problems.length) throw new FileRefused(c.problems.join("\n"), "format");
    await putAny(await drive.dir("design"), name, bytes, `design/${name}`);
    // the one before it, with its images, into design/archive/
    for (const r of released.filter((x) => x.folder === "design")) {
      const nm = r.file.split("/").pop();
      await put("design/archive", nm, await readBytes(drive, "design", nm));
      for (const img of r.images) { const n2 = img.split("/").pop(); await put("design/archive", n2, await readBytes(drive, "design/flight", n2)); }
    }
    await put("design", "design.tnrel", bytes, true);
    const notes = await readBytes(drive, "design", "NOTES.md");
    const head = `## Design ${v}\n\nReleased ${at.slice(0, 10)} by ${se.entry.name} (design reviewer). Holds ${Object.entries(design.releasesUsed).map(([g, x]) => `${g} ${x}`).join(", ")}. Flight images: ${targets.join(", ")}.\n\n**What changed.** ${text(form.changed).trim()}\n\n**What still fails, and its issues.** ${text(form.fails).trim()}\n\n`;
    const earlier = notes ? new TextDecoder().decode(notes).replace(/^# Released designs\n\n/, "") : "";
    await put("design", "NOTES.md", utf8(`# Released designs\n\n${head}${earlier}`), true);
    const issues = await issuesOf(drive, groups, design, redMarks(await seenReleases(drive, groups), groups, design));
    await put("readable", "Groups.csv", utf8(csv([["group", "release", "subsystem engineer", "based on"], ...groups.map((g) => [g.id, design.releasesUsed[g.id] || "", g.frame.engineer, g.frame.base])])), true);
    await put("readable", "Nodes.csv", utf8(csv([["node", "group", "behaviour", "release", "sealed as"], ...[...design.nodes.values()].map((n) => [n.id, n.group, n.behaviour, n.release, n.sealed])])), true);
    await put("readable", "Status.csv", utf8(csv([["group", "last sealed", "in today's design", "in design " + v, "issues open"],
      ...groups.map((g) => [g.id, "", design.releasesUsed[g.id] || "refused or none", design.releasesUsed[g.id] || "", issues.filter((i) => i.group === g.id && !i.closed).map((i) => i.id).join(" ")])])), true);
    for (const r of released.filter((x) => x.folder === "design")) {
      await remove(drive, "design", r.file.split("/").pop());
      for (const img of r.images) await remove(drive, "design/flight", img.split("/").pop());
    }
    return { version: v, file: `design/${name}`, images: targets.length };
  } catch (err) {
    for (const [path, nm, was] of written.reverse()) {
      if (was) await putAny(await drive.dir(path), nm, was, `${path}/${nm}`).catch(() => {}); else await remove(drive, path, nm);
    }
    throw new FileRefused(`${String(err.message || err).split("\n")[0]}\nNothing was released: every file written for it was taken back.`, err.code || "write");
  } finally { db.close(); }
}

// ------------------------------------------------------------------ W16: a released design is wrong, the last good one released again

/** The released designs that can be released again: every one in design/archive/ whose signature holds. */
export const archivedGood = (released) => released.filter((r) => r.folder === "design/archive" && r.ok);

/** What releasing an archived design again does: [{ level, text }]. form: { from (its version), version (the new one), why, targets }. */
export function reReleaseImpact(groups, who, form, released, mode) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const se = releaserIn(released.reviewers, who);
  if (!se) add("block", reviewerCheck(released.reviewers || { present: false, verdicts: [] }, who).why);
  const from = released.find((r) => r.version === text(form.from).trim() && r.folder === "design/archive");
  if (!text(form.from).trim()) add("block", "Choose the released design to release again: one of design/archive/.");
  else if (!from) add("block", `Design ${form.from} is not in design/archive/: only an earlier release is released again.`);
  else if (!from.ok) add("block", `Design ${from.version}'s ${from.verdict}: a release whose signature does not hold is not released again.`);
  const v = text(form.version).trim();
  if (!/^\d{4}\.\d{1,2}\.\d+$/.test(v)) add("block", "The version is year.month.sequence: 2026.12.3.");
  else if (released.some((r) => r.version === v)) add("block", `Design ${v} is released already: a release is never replaced.`);
  else if (released.length && !vnewer(v, released[0].version)) add("block", `Design ${v} is not newer than design ${released[0].version}: the one released again goes out under a new version.`);
  if (!text(form.why).trim()) add("block", "Say why: what is wrong with the design released last, and why this one is the last good one. The notes say it to everyone.");
  const t = (form.targets || []).filter((x) => TARGETS.includes(x));
  if (!t.length) add("block", "Choose the flight images to build: at least one target.");
  if (mode !== "app") add("block", "The flight images are built and checked by the flight build of the installed application (TRI-NETRA): open this drive there to release a design again. What it would do is shown here as it is.");
  const cur = released.filter((r) => r.folder === "design");
  if (from && from.ok) add("info", `Design ${from.version} (${from.verdict}; released ${stamp(from.at)} by ${from.by || "—"}) holds ${Object.entries(from.groups).map(([g, x]) => `${g} ${x}`).join(", ") || "no group release"}: the same nodes go out again, unchanged.`);
  for (const r of cur) add("warn", `Design ${r.version}, released last, is the one taken back: it goes to design/archive/ with its images, and stays there.`);
  if (!bad(out)) {
    add("info", `Writes design/design-${v}.tnrel, design ${from.version}'s nodes and integration record with a line saying it is released again and why, signed with your key as a design reviewer (on the programme file's reviewers list); the same as design/design.tnrel; ${t.length} flight image(s) (${t.join(", ")}) built from it into design/flight/; ${cur.length ? "the design released last, with its images, into design/archive/; " : ""}NOTES.md, saying why. Every file or none.`);
  }
  return out;
}
const stamp = (t) => (t ? String(t).replace("T", " ").replace(/\.\d+Z$/, "Z") : "—");

/** Release an archived design again under a new version (W16): every file or none. */
export async function reReleaseDesign({ drive, groups, who, mode, base = "" }, form) {
  const released = await releasedDesigns(drive, groups);
  const stop = reReleaseImpact(groups, who, form, released, mode).filter((i) => i.level === "block");
  if (stop.length) throw new FileRefused(`Not released: ${stop.map((i) => i.text).join(" ")}`, "blocked");
  const se = releaserIn(released.reviewers, who);
  const from = released.find((r) => r.version === text(form.from).trim() && r.folder === "design/archive");
  const v = text(form.version).trim(), at = now(drive), name = `design-${v}.tnrel`, why = text(form.why).trim();
  const targets = form.targets.filter((x) => TARGETS.includes(x));
  const db = new drive.SQL.Database(await readBytes(drive, "design/archive", from.file.split("/").pop()));
  const record = db.exec('SELECT "n", "at", "by", "release", "check", "result", "note" FROM integration_record ORDER BY "n"').flatMap((r) => r.values);
  const again = [record.length + 1, at, se.entry.name, `design-${v}`, `released again from design ${from.version}`, "passed", `${from.file}, ${from.verdict}; why: ${why}`];
  const written = [];
  const put = async (path, nm, bytes, replace = false) => {
    const was = await readBytes(drive, path, nm);
    if (was && !replace) throw new FileRefused(`${path}/${nm} is there already: nothing was written over it`, "exists");
    written.push([path, nm, was]);
    await putAny(await drive.dir(path, true), nm, bytes, `${path}/${nm}`);
  };
  const fill = (withImages) => {
    const old = db.exec('SELECT "needs_application", "toolbox" FROM design_release').flatMap((r) => r.values)[0] || [null, null];
    db.run("DELETE FROM design_release");
    db.run("INSERT INTO design_release VALUES (?, 'released', ?, ?, ?, ?)", [v, at, se.entry.name, old[0], old[1]]);
    db.run("DELETE FROM integration_record");
    for (const r of [...record.filter((x) => !String(x[4]).startsWith("flight image ")), again, ...withImages].map((x, i) => [i + 1, ...x.slice(1)])) db.run("INSERT INTO integration_record VALUES (?, ?, ?, ?, ?, ?, ?)", r);
    db.run("DELETE FROM key_signature");
    for (const [k, val] of [["design_kind", "released"], ["released_again_from", from.version], ["released_by", se.entry.name]]) db.run("INSERT OR REPLACE INTO meta VALUES (?, ?)", [k, val]);
  };
  try {
    fill([]);
    await put("design", name, db.export());
    const images = [];
    for (const t of targets) {
      const r = await sealImage(base, `design/${name}`, t);
      images.push([0, at, se.entry.name, `design-${v}`, `flight image ${t}`, "passed",
        `design/flight/${r.file}: image ${r.image_sha256}, algorithms ${r.algorithms}, ${r.build_id}; ${r.checks.map((c) => `${c.name} ${c.passed ? "passed" : c.note.startsWith("NOT RUN") ? "not run" : "not passed"}`).join(", ")}`]);
      written.push(["design/flight", r.file, null]);
    }
    fill(images);
    const st = { role: se.entry.role, signer: se.entry.name, revision: 0, content_hash: await contentHash(db, "design"), at, statement: `released design ${from.version} again as ${v}` };
    const signature = await sign(who.key, st);
    db.run("INSERT INTO key_signature VALUES (1, ?, ?, ?, 0, ?, ?, ?, ?)", [st.role, st.signer, who.fingerprint, st.content_hash, st.at, st.statement, signature]);
    const bytes = db.export();
    const c = checkBytes(drive.SQL, bytes, { name, expectKind: "design" });
    if (c.db) c.db.close();
    if (c.problems.length) throw new FileRefused(c.problems.join("\n"), "format");
    await putAny(await drive.dir("design"), name, bytes, `design/${name}`);
    const cur = released.filter((x) => x.folder === "design");
    for (const r of cur) {
      const nm = r.file.split("/").pop();
      await put("design/archive", nm, await readBytes(drive, "design", nm));
      for (const img of r.images) { const n2 = img.split("/").pop(); await put("design/archive", n2, await readBytes(drive, "design/flight", n2)); }
    }
    await put("design", "design.tnrel", bytes, true);
    const notes = await readBytes(drive, "design", "NOTES.md");
    const head = `## Design ${v}\n\nReleased ${at.slice(0, 10)} by ${se.entry.name} (design reviewer): design ${from.version} released again, unchanged, in place of ${cur.map((r) => `design ${r.version}`).join(", ") || "nothing"}. Holds ${Object.entries(from.groups).map(([g, x]) => `${g} ${x}`).join(", ")}. Flight images: ${targets.join(", ")}.\n\n**Why.** ${why}\n\n`;
    const earlier = notes ? new TextDecoder().decode(notes).replace(/^# Released designs\n\n/, "") : "";
    await put("design", "NOTES.md", utf8(`# Released designs\n\n${head}${earlier}`), true);
    for (const r of cur) {
      await remove(drive, "design", r.file.split("/").pop());
      for (const img of r.images) await remove(drive, "design/flight", img.split("/").pop());
    }
    return { version: v, from: from.version, file: `design/${name}`, images: targets.length };
  } catch (err) {
    for (const [path, nm, was] of written.reverse()) {
      if (was) await putAny(await drive.dir(path), nm, was, `${path}/${nm}`).catch(() => {}); else await remove(drive, path, nm);
    }
    throw new FileRefused(`${String(err.message || err).split("\n")[0]}\nNothing was released: every file written for it was taken back.`, err.code || "write");
  } finally { db.close(); }
}

// ------------------------------------------------------------------ W9: each level reviews the release

/** What each person looks at in the released design: [{ level, what, says }]. myNodes: [{ group, id, body }] of the nodes they write. */
export function reviewOf(rel, groups, who, design, myNodes) {
  const out = [];
  if (!rel) return out;
  for (const n of myNodes) {
    const was = rel.bodies.get(n.id);
    out.push({ level: "node engineer", what: n.id, says: !was ? `${n.id} is not in design ${rel.version}: it joins with ${n.group}'s next release`
      : JSON.stringify(was) === JSON.stringify(n.body) ? `${n.id} holds in design ${rel.version} as you wrote it` : `${n.id} has changed since design ${rel.version}: what is released is ${n.group} ${rel.groups[n.group]}; ask for a change (W4) if it no longer holds` });
  }
  for (const g of groups.filter((x) => ownerCheck(x, who).ok && x.frame.engineer && entryOf(x, who) && entryOf(x, who).role !== SYSTEM_ROLE)) {
    const inRel = rel.groups[g.id], today = design.releasesUsed[g.id];
    out.push({ level: "subsystem engineer", what: g.id, says: `design ${rel.version} holds ${g.id} ${inRel || "no release"}; today's design holds ${today || "none"}; based on ${g.frame.base || "nothing"}${g.frame.base !== rel.version ? ` (update the base to ${rel.version}: W12)` : ""}` });
  }
  if (systemEngineerIn(groups, who)) {
    const failed = rel.record.filter((r) => r.result === "refused");
    out.push({ level: "system engineer", what: `design ${rel.version}`, says: `${rel.record.filter((r) => r.result === "passed").length} integration line(s) passed, ${failed.length} refused; ${rel.images.length} flight image(s); ${rel.verdict}` });
  }
  if (groups.some((g) => (entryOf(g, who) || {}).role === PROGRAMME_ROLE)) out.push({ level: "programme manager", what: `design ${rel.version}`, says: "decide on it in the Programme workspace (W10)" });
  return out;
}

// ------------------------------------------------------------------ W12: a group's base moves

/** What changed under a group since its base: { from, to, mount: [text], inputs: [{ node, reads, was, now }] }, or null when it is up to date. */
export async function baseChanges(drive, g, released) {
  const to = latestReleased(released);
  if (!to || g.frame.base === to.version) return null;
  const from = released.find((r) => r.version === g.frame.base) || null;
  const out = { from: g.frame.base || "", to: to.version, mount: [], inputs: [] };
  for (const m of g.mounts) {
    const a = from && from.bodies.get(m.on_block), b = to.bodies.get(m.on_block);
    if (!b) out.mount.push(`${m.on_block}, the block ${g.id} mounts on, is not in design ${to.version}`);
    else if (!a || JSON.stringify(a.output) !== JSON.stringify(b.output)) out.mount.push(`${m.on_block}: ${a ? "what it answers changed" : "new in the released design"}`);
  }
  for (const n of g.nodes.filter((x) => x.state !== "archived")) {
    const l = await look(drive, `groups/${g.id}/nodes`, `${n.id}.node.tndb`);
    if (!l) continue;
    try {
      for (const [, fromNode, fromOut] of l.query("SELECT name, from_node, from_output FROM input WHERE from_node <> ''")) {
        const b = to.bodies.get(fromNode);
        if (!b || g.nodes.some((x) => x.id === fromNode)) continue;
        const a = from && from.bodies.get(fromNode);
        const pick = (body) => (body ? (body.output || []).find((o) => !fromOut || o[0] === fromOut) || null : null);
        const was = pick(a), now_ = pick(b);
        const words = (o) => (o ? `${o[1] || "no unit"}, ${o[2] ?? "none stated"} to ${o[3] ?? "none stated"}` : "not there");
        if (JSON.stringify(was) !== JSON.stringify(now_)) out.inputs.push({ node: n.id, reads: `${fromNode}${fromOut ? `.${fromOut}` : ""}`, was: words(was), now: words(now_) });
      }
    } finally { l.close(); }
  }
  return out;
}

/** Update a group's base: group_frame.base = the released design's version, one revision naming what changed in meaning. */
export async function updateBase(drive, gid, change, who) {
  const groups = await drive.groups();
  const g = groups.find((x) => x.id === gid);
  const o = ownerCheck(g, who);
  if (!o.ok) throw new FileRefused(`Not updated: ${o.why}`, "blocked");
  if (!change) throw new FileRefused(`Not updated: ${gid} is based on the design released last already.`, "blocked");
  const s = await openToWrite(drive, `groups/${gid}`, `${gid}.group.tndb`, o.name);
  try {
    const named = change.inputs.map((x) => `${x.node} reads ${x.reads}, which changed (${x.was} to ${x.now}): its node engineer checks it`);
    const summary = `base updated from ${change.from || "nothing"} to ${change.to}${named.length ? `; ${named.join("; ")}` : "; no input changed in meaning"}`;
    await s.change(summary, (db) => db.run("UPDATE group_frame SET base = ?", [change.to]));
    await writeAll([s], [summary]);
    return summary;
  } finally { await s.close(); }
}

// ------------------------------------------------------------------ W10: the programme decides

export const DECISION_KINDS = ["gate", "risk", "case or KPI", "margin policy", "new case", "take back"];
const DECISION = /^decision_(\d+)$/;

/** Every decision of the programme on the drive, from its releases: [{ id, kind, what, because, on, withdraws, by, release, inForce, takenBackBy }]. */
export async function decisionsOf(drive, groups) {
  const out = [];
  const g = groups.find((x) => x.id === PROGRAMME);
  if (!g) return out;
  for (const r of await releasesOf(drive, PROGRAMME)) {
    const l = await look(drive, `groups/${PROGRAMME}/releases`, r.name);
    if (!l) continue;
    try {
      if ((await releaseProblems(l.db, r.name)).length) continue;
      for (const [id, c] of l.query("SELECT id, content FROM release_node")) {
        if (!DECISION.test(id) || out.some((d) => d.id === id)) continue;
        const body = JSON.parse(JSON.parse(c).body);
        const f = (k) => text((body.content.find((x) => x[0] === "decision" && x[1] === k) || [])[2]);
        out.push({ id, kind: f("kind"), what: f("what"), because: f("because"), on: f("on"), withdraws: f("withdraws"), by: text(body.node.author), release: `${PROGRAMME} ${r.version}` });
      }
    } finally { l.close(); }
  }
  for (const d of out) { const t = out.find((x) => x.withdraws === d.id); d.takenBackBy = t ? t.id : ""; d.inForce = !t && d.kind !== "take back"; }
  return out.sort((a, b) => Number(DECISION.exec(a.id)[1]) - Number(DECISION.exec(b.id)[1]));
}

/** What a decision does. form: { kind, what, because, withdraws }; rel: the released design it is on (or null). */
export function decideImpact(groups, who, form, decisions, rel, state) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const g = groups.find((x) => x.id === PROGRAMME);
  if (!g) { add("block", "This drive has no programme group (groups/programme): a decision is sealed in the programme's branch."); return out; }
  const e = entryOf(g, who);
  if (!e || e.role !== PROGRAMME_ROLE) add("block", `${who.name} is not registered in ${PROGRAMME} as the programme manager: only the programme manager decides.`);
  if (!rel) add("block", "No design is released yet: a decision is made on a released design (W8).");
  if (!DECISION_KINDS.includes(form.kind)) add("block", `Say what kind of decision: ${DECISION_KINDS.join(", ")}.`);
  if (form.kind === "take back") {
    const d = decisions.find((x) => x.id === form.withdraws);
    if (!d) add("block", "Choose the decision to take back.");
    else if (!d.inForce) add("block", `${d.id} is not in force: ${d.takenBackBy ? `${d.takenBackBy} took it back` : "it takes another back"}.`);
  } else if (!text(form.what).trim()) add("block", "Say what is decided: a gate passed or not, a risk accepted, a KPI changed, a case taken on.");
  if (!text(form.because).trim()) add("block", "Say why: the decision is read by everyone it concerns, with the design it was made on.");
  if (state) for (const i of sealImpact(state, { ok: true }, { version: proposeVersion(state.releases), notes: { believed: "x", tested: "x", known: "x" } }).filter((x) => x.level === "block")) add("block", `The programme's branch cannot be sealed: ${i.text}`);
  if (!bad(out)) {
    const n = nextDecision(decisions, state);
    add("info", `Writes groups/${PROGRAMME}/nodes/${n}.node.tndb (the decision, signed with your key), groups/${PROGRAMME}/${PROGRAMME}.group.tndb, and seals ${PROGRAMME} ${proposeVersion(state.releases)} with it: on design ${rel.version}. It joins today's design when it is rebuilt, and goes into the next release through the main valve.`);
  }
  return out;
}
const nextDecision = (decisions, state) => {
  const ns = [...decisions.map((d) => Number(DECISION.exec(d.id)[1])), ...((state && state.g.nodes) || []).map((n) => DECISION.exec(n.id)).filter(Boolean).map((m) => Number(m[1]))];
  return `decision_${ns.length ? Math.max(...ns) + 1 : 1}`;
};

/** Decide: the decision node written and signed, the programme group sealed with it; every file or none. Returns { id, version }. */
export async function decide(drive, who, form, rel) {
  const groups = await drive.groups();
  const g = groups.find((x) => x.id === PROGRAMME);
  const decisions = await decisionsOf(drive, groups);
  const state = g ? await sealState(drive, PROGRAMME, groups) : null;
  const stop = decideImpact(groups, who, form, decisions, rel, state).filter((i) => i.level === "block");
  if (stop.length) throw new FileRefused(`Not decided: ${stop.map((i) => i.text).join(" ")}`, "blocked");
  const e = entryOf(g, who);
  const id = nextDecision(decisions, state), at = now(drive);
  const root = (g.nodes.find((n) => n.id === "mgm") || g.nodes[0] || { id: "" }).id;
  const what = form.kind === "take back" ? `takes back ${form.withdraws}: ${decisions.find((d) => d.id === form.withdraws).what}` : text(form.what).trim();
  const groupBefore = await readBytes(drive, `groups/${PROGRAMME}`, `${PROGRAMME}.group.tndb`);
  const bytes0 = newFileBytes(drive.SQL, "node", id, (db) => {
    db.run("INSERT INTO node VALUES (?, ?, ?, NULL, 'added', 'leaf', ?, 'open', ?, 1)", [id, id, PROGRAMME, `Programme decision: ${what}`.slice(0, 200), e.name]);
    db.run("INSERT INTO block VALUES (?, ?, 'programme', 'stated', ?, NULL)", [id, root, e.name]);
    const c = (s, f, v) => db.run("INSERT INTO content VALUES (?, ?, ?, ?)", [s, f, v, `decided by ${e.name}`]);
    c("identity", "label", `Programme decision: ${what}`.slice(0, 200));
    c("identity", "question", `What did the programme decide on design ${rel.version}?`);
    for (const [k, v] of [["kind", form.kind], ["what", what], ["because", text(form.because).trim()], ["on", rel.version], ["withdraws", form.kind === "take back" ? form.withdraws : ""]]) if (v) c("decision", k, v);
    db.run("INSERT INTO revision VALUES (1, ?, ?, ?)", [at, e.name, `decided: ${what}`]);
  }, { writtenBy: "TRI-NETRA" });
  const ndb = new drive.SQL.Database(bytes0);
  let nodeBytes_;
  try {
    const st = { role: e.role, signer: e.name, revision: 1, content_hash: await contentHash(ndb, "node"), at, statement: `programme decision on design ${rel.version}` };
    const signature = await sign(who.key, st);
    ndb.run("INSERT INTO key_signature VALUES (1, ?, ?, ?, 1, ?, ?, ?, ?)", [st.role, st.signer, who.fingerprint, st.content_hash, st.at, st.statement, signature]);
    nodeBytes_ = ndb.export();
  } finally { ndb.close(); }
  const c = checkBytes(drive.SQL, nodeBytes_, { name: `${id}.node.tndb`, expectKind: "node" });
  if (c.db) c.db.close();
  if (c.problems.length) throw new FileRefused(c.problems.join("\n"), "format");
  const gs = await openToWrite(drive, `groups/${PROGRAMME}`, `${PROGRAMME}.group.tndb`, e.name);
  let wroteNode = false;
  try {
    await gs.change(`decided ${id}: ${what}`, (db) => {
      db.run("INSERT INTO group_node VALUES (?, ?, NULL, 'added', 'leaf', ?, 'open')", [id, id, `Programme decision: ${what}`.slice(0, 200)]);
      db.run("INSERT INTO member_node VALUES (?, ?, ?)", [id, e.name, at]);
    });
    await putNew(drive, `groups/${PROGRAMME}/nodes`, `${id}.node.tndb`, nodeBytes_);
    wroteNode = true;
    await writeAll([gs], [`decided ${id}: ${what}`]);
  } catch (err) {
    if (wroteNode) await remove(drive, `groups/${PROGRAMME}/nodes`, `${id}.node.tndb`);
    await gs.close();
    throw new FileRefused(`${String(err.message || err).split("\n")[0]}\nNothing was decided.`, err.code || "write");
  }
  await gs.close();
  try {
    const st2 = await sealState(drive, PROGRAMME, await drive.groups());
    const version = proposeVersion(st2.releases);
    await sealGroup(drive, PROGRAMME, who, { version, notes: { believed: `design ${rel.version} as released`, tested: `the programme's ${form.kind} decision on it`, known: what, issues: "" } });
    return { id, version };
  } catch (err) {
    await remove(drive, `groups/${PROGRAMME}/nodes`, `${id}.node.tndb`);
    if (groupBefore) await putAny(await drive.dir(`groups/${PROGRAMME}`), `${PROGRAMME}.group.tndb`, groupBefore, "the programme's group file").catch(() => {});
    throw new FileRefused(`${String(err.message || err).split("\n")[0]}\nNothing was decided: the decision's file is taken back and the programme's group file is as it was.`, err.code || "write");
  }
}
