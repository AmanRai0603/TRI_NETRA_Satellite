// review.js -- TRI-NETRA 3.0, the Review screen (docs/PLAN_3_0.md D4; docs/PROPOSALS.md). Registered once on the shell's rail
// (shell_app.js); workstream D fills this file.
//
//   the queue       every proposal on the drive's proposals/<id>/: each version read and checked (tnproposal.js: a tampered one is
//                   named, never used), its status.json and its reviewers' notes (review_<n>.json)
//   behind          a proposal whose base is not today's design is marked behind, and recomputed on today's: each change applies,
//                   is new, or was changed since by someone else (then it is not accepted until a new version)
//   overlap         two open proposals that touch the same node, case line or contract are flagged, each naming the other
//   the difference  each change, before and after; what else it reaches; the closures it moves (the N2 view of C3 draws the same
//                   impact rows when it is there)
//   needs change    a note (review_<n>.json, "needs_change"); the status moves to changes_asked; the author's next save is version n+1
//   decline         with its reason; the status moves to declined
//   accept          only a design reviewer on the programme file's list (R01, R09): every change is applied to the drive's files
//                   (a node's field, a new node, a contract, a case line); the reviewer signs each file changed, as design reviewer,
//                   naming the proposal (the owner's decision of 20 Dec 2026); each group touched is sealed; in the installed app
//                   today's design is rebuilt; the status moves to accepted and names the releases (the proposal stays where it is)
//   reviewers       (D7) the programme file's reviewers list, each row checked, and Add a reviewer from their key file (reviewers.js)
//   Nothing is ever deleted: a note, a version and a status are each written once, and the status keeps its history.
//
// The contract every 3.0 screen keeps with the shell: SCREEN and view(ctx); ctx is the shell's: { design, db, SQL, mode,
// identity, groups, drive, go, screen, rebuild }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, section, banner, field, button, toolbar, impactList, table, badge } from "./tn_ui.js";
import { FileRefused, sha256 } from "./tnfile.js";
import { contentHash } from "./tncontent.js";
import { sign, DESIGN_REVIEWER } from "./tnkeys.js";
import { FOLDER, read, readStatus, readReview, nextStatus, reviewName, follows } from "./tnproposal.js";
import { reviewersOf, reviewerCheck, openToWrite, writeAll } from "./drive_edit.js";
import { applyContract, contractUsers, contractOf, look, sealGroup, releasesOf, proposeVersion } from "./seal_edit.js";
import { issueNodes } from "./release_edit.js";
import { designFacts, baseOf } from "./edit.js";
import { groupN2 } from "./connections.js";
import { liveImpact } from "./ease.js";
import { panel as reviewersPanel } from "./reviewers.js";

export const SCREEN = { id: "review", label: "Review", workstream: "D",
  what: "The proposals waiting for a reviewer: the difference, the impact on the N2 and the closures, and needs change, accept or decline. Nothing is ever deleted." };

/** The statuses a reviewer still acts on. */
export const OPEN = ["shared", "changes_asked"];
const VERSION = /_v(\d+)\.tnproposal$/;
const REVIEW = /^review_(\d+)\.json$/;
const text = (v) => (v === null || v === undefined ? "" : String(v));
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return s; } };

// ------------------------------------------------------------------ the queue

async function entriesOf(dir) { const out = []; for await (const [n, e] of dir.entries()) out.push([n, e]); return out.sort((a, b) => (a[0] < b[0] ? -1 : 1)); }
async function bytesOf(dir, name) { return new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer()); }
async function textOf(dir, name) { return (await (await dir.getFileHandle(name)).getFile()).text(); }

/** Every proposal on the drive: [{ id, versions: [{ n, name, proposal, hash } | { n, name, refused }], latest, status, notes, problems }].
 *  A version that does not read (tampered, another format) is named, never used. */
export async function queueOf(drive, SQL) {
  let root;
  try { root = await drive.dir(FOLDER); } catch (e) { return []; }
  const out = [];
  for (const [id, e] of await entriesOf(root)) {
    if (e.kind !== "directory") continue;
    const dir = await root.getDirectoryHandle(id);
    const versions = [], notes = [], problems = [];
    let status = null;
    for (const [name, f] of await entriesOf(dir)) {
      if (f.kind !== "file") continue;
      const v = VERSION.exec(name), r = REVIEW.exec(name);
      if (v) {
        try { const got = await read(SQL, await bytesOf(dir, name), { name: `${FOLDER}/${id}/${name}` }); versions.push({ n: Number(v[1]), name, ...got }); }
        catch (err) { versions.push({ n: Number(v[1]), name, refused: err.message }); problems.push(err.message); }
      } else if (r) {
        try { notes.push({ name, ...readReview(await textOf(dir, name)) }); } catch (err) { problems.push(`${FOLDER}/${id}/${name}: ${err.message}`); }
      } else if (name === "status.json") {
        try { status = readStatus(await textOf(dir, name)); } catch (err) { problems.push(`${FOLDER}/${id}/status.json: ${err.message}`); }
      }
    }
    versions.sort((a, b) => a.n - b.n);
    const good = versions.filter((v) => v.proposal);
    for (let i = 1; i < good.length; i++) {
      try { follows(good[i - 1].proposal, good[i - 1].hash, good[i].proposal); } catch (err) { problems.push(`${FOLDER}/${id}: ${err.message}`); }
    }
    for (const v of good) if (v.proposal.id !== id) problems.push(`${FOLDER}/${id}/${v.name} is proposal ${v.proposal.id}, not ${id}`);
    notes.sort((a, b) => a.version - b.version);
    out.push({ id, versions, latest: good.at(-1) || null, status, notes, problems });
  }
  return out;
}

/** Whether an entry is still open (shared, or waiting on its author's next version): what overlaps is told among these. */
export const isOpen = (e) => !!(e.latest && e.status && OPEN.includes(e.status.status));
/** Whether an entry waits on a reviewer: its latest version is the one shared. One that waits on its author is not answered. */
export const waitsOnReviewer = (e) => !!(e.latest && e.status && e.status.status === "shared" && e.status.version === e.latest.proposal.version);
const whyNot = (e) => (e.status && e.status.status === "changes_asked" ? `${e.id} waits on its author's version ${e.status.version + 1}: there is nothing to answer yet`
  : `${e.id} is ${e.status ? e.status.status : "not shared"}: there is nothing to answer`);

/** Each change of the latest version recomputed on today's design (edit.js designFacts): [{ change, now, state }]. state: "applies"
 *  (today's value is the one the author saw), "changed since" (someone else changed it: not accepted until a new version), "new",
 *  "taken since" (a new node's id is now used), or "recorded" (a scenario or a Request: checked by B2 or by a code reviewer). */
export function recompute(entry, facts) {
  const p = entry.latest.proposal;
  return p.changes.map((c) => {
    let now = null, state = "applies";
    if (c.kind === "node_revision" || c.kind === "learn") {
      const n = facts.nodes.get(c.target);
      if (!n) state = "changed since";
      else { now = n.content[c.field]; const was = c.before ? parse(c.before) : null; if (text(now) !== text(was ?? "")) state = "changed since"; }
    } else if (c.kind === "node_new") state = facts.nodes.has(c.target) ? "taken since" : "new";
    else if (c.kind === "contract") {
      const o = ((facts.facts.get(c.target) || {}).outputs || {})[c.field];
      const b = parse(c.before) || {};
      now = o ? { unit: o[0] ?? null, lower: o[1] ?? null, upper: o[2] ?? null } : null;
      if (!o || text(now.unit) !== text(b.unit) || text(now.lower) !== text(b.lower) || text(now.upper) !== text(b.upper)) state = "changed since";
    } else if (c.kind === "case" || c.kind === "requirement") {
      const row = (facts.cases.get(c.target) || []).find((r) => r.key === c.field);
      now = row ? row.value : null;
      if (!row || text(row.value) !== text(parse(c.before))) state = "changed since";
    } else state = "recorded";
    return { change: c, now, state };
  });
}

/** What a proposal touches: node ids, case lines (case.key), contracts (node.output), scenarios. */
export function touches(p) {
  const out = new Set();
  for (const c of p.changes) {
    if (["node_revision", "learn", "node_new"].includes(c.kind)) out.add(c.target);
    else if (c.kind === "contract") { out.add(c.target); out.add(`${c.target}.${c.field}`); }
    else if (c.kind === "case" || c.kind === "requirement") out.add(`${c.target}.${c.field}`);
    else if (c.kind === "scenario") out.add(`scenario:${c.target}`);
  }
  return out;
}

/** Every pair of open proposals that touch the same thing: [{ a, b, on: [...] }]. */
export function overlaps(queue) {
  const open = queue.filter(isOpen);
  const out = [];
  for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
    const ta = touches(open[i].latest.proposal), tb = touches(open[j].latest.proposal);
    const on = [...ta].filter((x) => tb.has(x)).sort();
    if (on.length) out.push({ a: open[i].id, b: open[j].id, on });
  }
  return out;
}

/** The impact on the N2 (C3's components): every change to a field of a node of today's design worked out in a case by the live
 *  impact the node editor and Connections use (ease.js liveImpact), merged: { caseId, edited, nodes, closures, why, n2 } where n2 is
 *  the group N2 (connections.js groupN2) and a cell is marked when its wires feed a node the proposal changes or moves. m: see.js's
 *  model of today's design. */
export function n2Impact(m, p, caseId) {
  const edited = [], nodes = new Map(), closures = new Map(), why = [];
  for (const c of p.changes) {
    if (!["node_revision", "learn"].includes(c.kind) || !m.nodes.has(c.target)) continue;
    edited.push(c.target);
    if (!caseId) continue;
    const L = liveImpact(m, c.target, { [c.field]: text(parse(c.after)) }, caseId);
    if (L.why) why.push(`${c.target}: ${L.why}`);
    for (const n of L.nodes || []) if (!nodes.has(n.id)) nodes.set(n.id, n);
    for (const x of L.closures || []) if (!closures.has(x.id)) closures.set(x.id, x);
  }
  const marked = new Set([...edited, ...nodes.keys()]);
  const G = groupN2(m);
  const n2 = { groups: G.groups, cells: [...G.cells.entries()].map(([k, v]) => ({ key: k, n: v.n, moved: [...v.to].some((id) => marked.has(id)) })) };
  return { caseId, edited: [...new Set(edited)], nodes: [...nodes.values()], closures: [...closures.values()], why, n2 };
}

// ------------------------------------------------------------------ the answers

async function writeNew(dir, name, bytes, where) {
  try { await dir.getFileHandle(name); throw new FileRefused(`${where} is there already: nothing is written over`, "exists"); }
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
const utf8 = (s) => new TextEncoder().encode(s);

/** The reviewer's name on the drive's list, or a FileRefused naming why the key may not answer. */
async function reviewerOf(drive, who) {
  if (!who) throw new FileRefused("Open your key: only a design reviewer answers a proposal.", "identity");
  const r = reviewerCheck(await reviewersOf(await drive.groups()), who);
  if (!r.ok) throw new FileRefused(r.why, "blocked");
  return r.name;
}

/** A reviewer's note on the latest version, and the status it moves to: review_<n>.json written once, status.json with its history. */
async function answer(drive, entry, who, verdict, note, at, extra = {}) {
  if (!waitsOnReviewer(entry)) throw new FileRefused(`${whyNot(entry)}.`, "blocked");
  const name = await reviewerOf(drive, who);
  const v = entry.latest.proposal.version;
  const review = { id: entry.id, version: v, by: name, at, verdict, note: text(note).trim() };
  readReview(JSON.stringify(review));                          // refused by name when it is not a note (a decline without its reason)
  const dir = await drive.dir(`${FOLDER}/${entry.id}`);
  await writeNew(dir, reviewName(v), utf8(JSON.stringify(review, null, 1) + "\n"), `${FOLDER}/${entry.id}/${reviewName(v)}`);
  const to = { needs_change: "changes_asked", decline: "declined", accept: "accepted" }[verdict];
  const status = { ...nextStatus(entry.status, { id: entry.id, status: to, version: v, reviewer: entry.status.reviewer || name, at, by: name }), ...extra };
  await writeAny(dir, "status.json", utf8(JSON.stringify(status, null, 1) + "\n"), `${FOLDER}/${entry.id}/status.json`);
  return { review, status };
}

/** Needs change: a note says what to change; the author's next save is version n+1. */
export const needsChange = (drive, entry, who, note, at) => answer(drive, entry, who, "needs_change", note, at);
/** Decline, with the reason. */
export const decline = (drive, entry, who, reason, at) => answer(drive, entry, who, "decline", reason, at);

/** Sign an open file as the design reviewer who accepted a proposal: one key_signature row over what it holds, one revision. */
async function signAsReviewer(session, kind, who, name, statement, at) {
  const revision = session.query("SELECT coalesce(max(n), 0) FROM revision")[0][0];
  const st = { role: DESIGN_REVIEWER, signer: name, revision, content_hash: await contentHash(session.db, kind), at, statement };
  const signature = await sign(who.key, st);
  await session.change(`signed by ${name} as design reviewer: ${statement}`, (db) => {
    const n = db.exec("SELECT coalesce(max(n), 0) + 1 FROM key_signature")[0].values[0][0];
    db.run("INSERT INTO key_signature VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [n, st.role, st.signer, who.fingerprint, st.revision, st.content_hash, st.at, st.statement, signature]);
  });
  await writeAll([session], [`signed by ${name} as design reviewer: ${statement}`]);
}

/** What accepting does, before it is done: [{ level, text }]; a "block" stops it. facts: today's design (edit.js designFacts). */
export function acceptImpact(entry, facts, groups, { behind = false } = {}) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  if (!waitsOnReviewer(entry)) { add("block", `${whyNot(entry)}.`); return out; }
  if (behind) add("warn", "It is behind: it was written on another design than today's, and is recomputed on today's below.");
  for (const r of recompute(entry, facts)) {
    const c = r.change, at = `${c.target}${c.field ? `.${c.field}` : ""}`;
    if (r.state === "changed since") add("block", `${at} was changed since the author saw it (now ${text(r.now) || "none"}): ask for a new version on today's design.`);
    else if (r.state === "taken since") add("block", `${c.target} is a node of today's design now: ask for a new version.`);
    else if (r.state === "recorded") add("info", c.kind === "request" ? `The request "${text((parse(c.after) || {}).title)}" goes to the code reviewers: the design does not change with it.` : `The scenario ${c.target} is recorded; the scenario editor (B2) takes it into the design.`);
    else add("info", `${c.kind}: ${at} ${c.before ? `${c.before} → ` : ""}${c.after}`);
    if (c.kind === "node_new") {
      const a = parse(c.after) || {};
      const g = groups.find((x) => x.id === a.group);
      if (!g) add("block", `${c.target} joins ${a.group || "no group"}, which is not on the drive.`);
      else if (!a.under || !(g.nodes.some((n) => n.id === a.under) || g.mounts.some((m) => m.on_block === a.under))) add("block", `${c.target} sits under ${a.under || "nothing"}, which is neither a node of ${g.id} nor a block it mounts on: ask for a new version that names one.`);
    }
    if (["node_revision", "learn", "contract"].includes(c.kind) && !groups.some((g) => g.nodes.some((n) => n.id === c.target))) add("block", `${c.target} is no node of a group on the drive.`);
  }
  const gs = groupsTouched(entry.latest.proposal, groups);
  if (gs.length) add("info", `Every file changed is signed with your key as design reviewer, naming ${entry.id} version ${entry.latest.proposal.version}; then ${gs.join(", ")} ${gs.length > 1 ? "are" : "is"} sealed, and today's design is rebuilt in the installed app.`);
  return out;
}

function groupsTouched(p, groups) {
  const out = new Set();
  for (const c of p.changes) {
    if (c.kind === "node_new") out.add((parse(c.after) || {}).group);
    else if (["node_revision", "learn", "contract"].includes(c.kind)) { const g = groups.find((x) => x.nodes.some((n) => n.id === c.target)); if (g) out.add(g.id); }
  }
  return [...out].filter(Boolean).sort();
}

/** Accept: apply every change to the drive's files, sign each file changed as design reviewer, seal each group touched, write the
 *  note and the status (accepted, naming the releases). facts: today's design. Returns { releases, files, status }. */
export async function accept(drive, entry, who, at, facts, { behind = false } = {}) {
  const name = await reviewerOf(drive, who);
  let groups = await drive.groups();
  const stop = acceptImpact(entry, facts, groups, { behind }).filter((i) => i.level === "block");
  if (stop.length) throw new FileRefused(`Not accepted: ${stop.map((i) => i.text).join(" ")}`, "blocked");
  const p = entry.latest.proposal;
  const statement = `applies ${p.id} version ${p.version}, accepted`;
  const files = [];
  const signFile = async (path, file, kind) => {
    const s = await openToWrite(drive, path, file, name);
    try { await signAsReviewer(s, kind, who, name, statement, at); } finally { await s.close(); }
  };
  for (const c of p.changes) {
    if (c.kind === "node_revision" || c.kind === "learn") {
      const g = groups.find((x) => x.nodes.some((n) => n.id === c.target));
      const path = `groups/${g.id}/nodes`, file = `${c.target}.node.tndb`;
      const i = c.field.indexOf("."), sec = i < 0 ? c.field : c.field.slice(0, i), fld = i < 0 ? "" : c.field.slice(i + 1);
      const s = await openToWrite(drive, path, file, name);
      try {
        await s.change(`${c.field} from ${p.id} version ${p.version}`, (db) => {
          db.run("DELETE FROM content WHERE section = ? AND field = ?", [sec, fld]);
          db.run("INSERT INTO content (section, field, value, origin) VALUES (?, ?, ?, ?)", [sec, fld, text(parse(c.after)), `${p.author}'s proposal ${p.id} version ${p.version}, accepted by ${name}`]);
        });
        await writeAll([s], [`${c.field}: ${p.author}'s proposal ${p.id} version ${p.version}, accepted by ${name}`]);
        await signAsReviewer(s, "node", who, name, statement, at);
      } finally { await s.close(); }
      files.push(`${path}/${file}`);
    } else if (c.kind === "contract") {
      const g = groups.find((x) => x.nodes.some((n) => n.id === c.target));
      const l = await look(drive, `groups/${g.id}/nodes`, `${c.target}.node.tndb`);
      let outputs = [];
      try { outputs = contractOf(l).outputs.map((x) => x.name); } finally { l.close(); }
      const a = parse(c.after) || {};
      const users = await contractUsers(drive, groups, c.target, c.field, outputs);
      await applyContract(drive, g.id, c.target, { output: c.field, unit: a.unit, lower: a.lower, upper: a.upper, reasonLower: a.reason_lower, reasonUpper: a.reason_upper,
        why: `${text(c.note) || "as proposed"} (${p.author}'s proposal ${p.id} version ${p.version}, accepted by ${name})` }, name, users);
      await signFile(`groups/${g.id}/nodes`, `${c.target}.node.tndb`, "node");
      files.push(`groups/${g.id}/${g.id}.group.tndb`, `groups/${g.id}/nodes/${c.target}.node.tndb`, ...users.map((u) => `groups/${u.group}/nodes/${u.node}.node.tndb`));
    } else if (c.kind === "node_new") {
      const a = parse(c.after) || {};
      await issueNodes(drive, a.group, [{ line: 1, id: c.target, label: a.label, under: a.under, output: c.target, engineer: null, formula: "" }], who,
        { summary: `issued ${c.target}: ${p.author}'s proposal ${p.id} version ${p.version}, accepted by ${name}` });
      groups = await drive.groups();
      await signFile(`groups/${a.group}/nodes`, `${c.target}.node.tndb`, "node");
      files.push(`groups/${a.group}/${a.group}.group.tndb`, `groups/${a.group}/nodes/${c.target}.node.tndb`);
    } else if (c.kind === "case" || c.kind === "requirement") {
      const file = `${c.target}.tncase`;
      const s = await openToWrite(drive, "cases", file, name);
      try {
        const hit = s.query("SELECT count(*) FROM case_line WHERE key = ?", [c.field])[0][0];
        if (!hit) throw new FileRefused(`cases/${file} has no line ${c.field}`, "blocked");
        await s.change(`${c.field} from ${p.id} version ${p.version}`, (db) => db.run("UPDATE case_line SET value = ? WHERE key = ?", [text(parse(c.after)), c.field]));
        await writeAll([s], [`${c.field} = ${text(parse(c.after))}: ${p.author}'s proposal ${p.id} version ${p.version}, accepted by ${name}`]);
        await signAsReviewer(s, "case", who, name, statement, at);
      } finally { await s.close(); }
      files.push(`cases/${file}`);
    }
  }
  const releases = [];
  for (const gid of groupsTouched(p, groups)) {
    const version = proposeVersion(await releasesOf(drive, gid));
    await sealGroup(drive, gid, who, { version, notes: { believed: `${gid} as released before ${p.id}`, tested: `reviewed by ${name}: ${p.changes.length} change(s) of ${p.author}'s proposal`, known: `${p.id} version ${p.version}: ${p.title}`, issues: "" } });
    releases.push(`${gid}-${version}`);
    files.push(`groups/${gid}/releases/${gid}-${version}.tnrel`);
  }
  const { status } = await answer(drive, entry, who, "accept", `accepted: ${releases.join(", ") || "no group release (the design does not change)"}`, at, { releases });
  return { releases, files: [...new Set(files)].sort(), status };
}

// ------------------------------------------------------------------ the screen

const st = { open: null, note: "", done: null };
const STATE_BADGE = { applies: ["applies", "ok"], new: ["new", "ok"], "changed since": ["changed since", "error"], "taken since": ["taken since", "error"], recorded: ["recorded", ""] };

export function view(ctx) {
  const box = h("div", { "data-testid": "screen-review" });
  if (ctx && ctx.screen) ctx.screen("review");
  if (!ctx || !ctx.design || !ctx.db) {
    box.append(section(SCREEN.label, h("p", {}, SCREEN.what), banner("info", "Open a design first.", "A proposal is judged against today's design: open it, with the drive whose proposals/ folder holds them.")));
    if (ctx && ctx.drive) box.append(reviewersPanel(ctx));     // D7: the reviewers list needs only the drive
    return box;
  }
  if (!ctx.drive) {
    box.append(section(SCREEN.label, h("p", {}, SCREEN.what), banner("info", "Open the drive's folder.", "The proposals are read from its proposals/ folder: open it above (in a page) or build today's design from it (in the installed app).")));
    return box;
  }
  box.append(section(SCREEN.label, h("p", {}, SCREEN.what), h("p", { class: "tn-help", "data-testid": "review-reading" }, "Reading the drive's proposals…")));
  draw(box, ctx).catch((e) => box.replaceChildren(section(SCREEN.label, banner("error", "The proposals could not be read.", e.message))));
  return box;
}

async function draw(box, ctx) {
  const [queue, base] = [await queueOf(ctx.drive, ctx.SQL), await baseOf(ctx.db)];
  const facts = designFacts(ctx.db);
  const groups = await ctx.drive.groups();
  const over = overlaps(queue);
  const who = ctx.identity && ctx.identity.who;
  const redraw = () => { box.replaceChildren(); draw(box, ctx); };
  const rows = queue.map((e) => {
    const p = e.latest && e.latest.proposal;
    const others = over.filter((o) => o.a === e.id || o.b === e.id).map((o) => (o.a === e.id ? o.b : o.a));
    return { id: e.id, title: p ? p.title : "(no version reads)", author: p ? p.author : "", version: p ? p.version : "", status: e.status ? e.status.status : "not shared",
      reviewer: e.status ? e.status.reviewer : "", behind: !!(p && p.base_fingerprint !== base), overlap: others, problems: e.problems, e };
  });
  const list = table([
    { label: "Proposal", render: (r) => h("span", { "data-testid": `review-row-${r.id}` }, `${r.title} (${r.id})`) },
    { label: "Author", key: "author" }, { label: "Version", key: "version" },
    { label: "Status", render: (r) => badge(r.status, OPEN.includes(r.status) ? "warn" : r.status === "accepted" ? "ok" : "") },
    { label: "Reviewer", key: "reviewer" },
    { label: "Against today's design", render: (r) => (r.behind ? badge("behind", "warn") : r.version ? badge("current", "ok") : "") },
    { label: "Overlaps", render: (r) => (r.overlap.length ? h("span", { "data-testid": `review-overlap-${r.id}` }, badge(`overlaps ${r.overlap.join(", ")}`, "warn")) : "") },
    { label: "Problems", render: (r) => (r.problems.length ? r.problems.join(" · ") : "") },
  ], rows, { testid: "review-queue", empty: "No proposal is on this drive's proposals/ folder.", onRow: (r) => { st.open = r.id; st.note = ""; st.done = null; redraw(); } });
  const parts = [h("p", {}, SCREEN.what), st.done ? h("div", { "data-testid": "review-done" }, banner("ok", "Written.", st.done)) : null,
    over.length ? h("div", { "data-testid": "review-overlaps" }, banner("warn", `${over.length} pair(s) of open proposals touch the same thing.`, over.map((o) => `${o.a} and ${o.b}: ${o.on.join(", ")}`).join(" · "))) : null,
    list];
  const open = rows.find((r) => r.id === st.open);
  if (open && open.e.latest) parts.push(detail(ctx, open, facts, groups, base, who, redraw));
  box.replaceChildren(section(SCREEN.label, ...parts), reviewersPanel(ctx));
}

const firstCase = (ctx) => { try { return [...designFacts(ctx.db).cases.keys()][0] || null; } catch (e) { return null; } };
const closuresOf = (ctx, p) => { try { return n2Impact(ctx.design, p, firstCase(ctx)).closures; } catch (e) { return []; } };

/** The impact on the N2: the group N2 with the cells whose wires feed a node the proposal changes or moves marked (*), and the nodes it moves. */
function n2Section(ctx, p) {
  let I;
  try { I = n2Impact(ctx.design, p, firstCase(ctx)); } catch (e) { return h("div", { "data-testid": "review-n2" }, banner("warn", "The impact on the N2 could not be worked out.", e.message)); }
  const cells = new Map(I.n2.cells.map((c) => [c.key, c]));
  const rows = I.n2.groups.map((g) => ({ g }));
  return h("div", { "data-testid": "review-n2" },
    h("h3", {}, "The impact on the N2"),
    h("p", { class: "tn-help" }, I.edited.length ? `In the case ${I.caseId || "(none)"}: it changes ${I.edited.join(", ")} and moves ${I.nodes.length} other node(s) and ${I.closures.length} closure(s). A cell marked * holds wires that feed one of them.${I.why.length ? ` ${I.why.join("; ")}.` : ""}`
      : "It changes no field of a node of today's design: nothing is drawn on the N2."),
    table([{ label: "From \\ to", key: "g" }, ...I.n2.groups.map((to) => ({ label: to, render: (r) => { const c = cells.get(`${r.g}>${to}`); return c ? `${c.n}${c.moved ? " *" : ""}` : ""; } }))], rows, { testid: "review-n2-groups", empty: "The design has no group." }),
    table([{ label: "Node it moves", key: "id" }, { label: "Was", render: (x) => text(x.before) }, { label: "Now", render: (x) => text(x.after) }, { label: "Health", render: (x) => (x.was === x.health ? text(x.health) : `${text(x.was)} → ${text(x.health)}`) }],
      I.nodes, { testid: "review-n2-nodes", empty: "No other node moves." }));
}

function detail(ctx, r, facts, groups, base, who, redraw) {
  const e = r.e, p = e.latest.proposal;
  const re = recompute(e, facts);
  const msg = h("div", { "data-testid": "review-msg" });
  const note = field("Your note", { value: st.note, testid: "review-note", multiline: true, help: "What to change (needs change), or why not (decline). Accepting needs no note.", onInput: (v) => { st.note = v; } });
  const at = () => new Date().toISOString();
  const run = (label, fn, testid, kind = "default") => button(label, async () => {
    msg.replaceChildren();
    try { st.done = await fn(); st.note = ""; redraw(); } catch (err) { msg.replaceChildren(banner("error", `Not written: ${label.toLowerCase()}.`, err.message)); }
  }, { kind, testid, title: label });
  const impact = acceptImpact(e, facts, groups, { behind: r.behind });
  const canAnswer = waitsOnReviewer(e);
  const acts = canAnswer ? toolbar(
    run("Needs change", async () => { await needsChange(ctx.drive, e, who, st.note, at()); return `${p.author} is asked for version ${p.version + 1}.`; }, "review-needs-change"),
    run("Decline", async () => { await decline(ctx.drive, e, who, st.note, at()); return `${e.id} is declined; it stays on the drive with your reason.`; }, "review-decline"),
    run("Accept", async () => {
      const res = await accept(ctx.drive, e, who, at(), facts, { behind: r.behind });
      let rebuilt = "";
      if (ctx.rebuild) { const b = await ctx.rebuild(); rebuilt = b && b.text ? ` ${b.text}` : ""; }
      else rebuilt = " Build today's design again from the drive to see it there (the releases are sealed: it joins today's design when that is rebuilt).";
      return `${e.id} is accepted: ${res.releases.join(", ") || "no group release"}; ${res.files.length} file(s) written and signed.${rebuilt}`;
    }, "review-accept", "primary")) : h("p", { class: "tn-help" }, `${whyNot(e)}.`);
  return section(`${p.title} — version ${p.version}`, h("div", { "data-testid": "review-detail" },
    h("p", {}, `By ${p.author}, ${p.at.replace("T", " ").replace(/\.\d+Z$/, "Z")}, shared with ${p.reviewer || "nobody yet"}. ${p.summary}`),
    r.behind ? banner("warn", "Behind today's design.", "It was written on another design: each change is recomputed on today's below.") : null,
    h("h3", {}, "The difference"),
    table([{ label: "Change", render: (x) => x.change.kind }, { label: "What", render: (x) => `${x.change.target}${x.change.field ? `.${x.change.field}` : ""}` },
      { label: "Before", render: (x) => text(x.change.before) || "(new)" }, { label: "After", render: (x) => text(x.change.after) },
      { label: "Today", render: (x) => badge(...(STATE_BADGE[x.state] || [x.state, ""])) }, { label: "Why", render: (x) => text(x.change.note) }], re, { testid: "review-diff" }),
    h("h3", {}, "What else it reaches"),
    table([{ label: "Where", key: "aspect" }, { label: "What", key: "target" }, { label: "How", key: "detail" }], p.impact, { testid: "review-impact", empty: "Nothing else." }),
    n2Section(ctx, p),
    h("h3", {}, "The closures it moves"),
    table([{ label: "Closure", key: "id" }, { label: "Was", render: (x) => text(x.was) }, { label: "Now", render: (x) => text(x.answer) }, { label: "How", render: (x) => x.how || "worked out in the case" }],
      [...closuresOf(ctx, p), ...p.impact.filter((i) => i.aspect === "closure").map((i) => ({ id: i.target, was: "", answer: "", how: i.detail }))], { testid: "review-closures", empty: "No closure moves." }),
    h("h3", {}, "The notes so far"),
    table([{ label: "Version", key: "version" }, { label: "By", key: "by" }, { label: "Verdict", key: "verdict" }, { label: "Note", key: "note" }], e.notes, { testid: "review-notes", empty: "No note yet." }),
    h("h3", {}, "Accepting it"), impactList(impact), note.el, acts, msg));
}
