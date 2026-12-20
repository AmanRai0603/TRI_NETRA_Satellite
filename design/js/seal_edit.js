// seal_edit.js -- writing the 2.0 drive, the second half of the ownership stage (docs/S8_INVENTORY.md S8.11b; docs/OPERATING_2_0.md section 11,
// W4 and W5), the logic without the screens (design/js/seal_work.js shows it):
//
//   W4  a contract changes     contractImpact / applyContract   the group file (contract, one revision), the node file of the owner of the output
//                              acknowledge / askContract         and each reader's node file (a request in it, one revision); a reader's page shows
//                                                                the request until it is acknowledged, and a node does not sign over one
//   W5  a group is sealed      sealState / sealImpact / sealGroup   groups/<g>/releases/<g>-<version>.tnrel, signed with the subsystem engineer's key
//                              seenReleases                      every release of the drive, who sealed it, when, and whether its signature holds
//
// The release is made by the repository's own sealing rules: tools/convert_2_0.py seal_baseline and tools/release.py (the node bodies, their
// fingerprints, the release's fingerprint and its seal); tests/test_pages.py holds the page's release to tools/release.py, `tndb check-release`,
// `tndb verify-signature` and to a release made by seal_baseline itself (the nodes' sealed bodies must be the same text). Every change shows its
// impact first and writes every file or none; a release is one new file, read back, never replaced.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { FileRefused, checkBytes, newFileBytes, sha256 } from "./tnfile.js";
import { contentHash } from "./tncontent.js";
import { sign, checkChain, checkReviewerSeal, KeyError, DESIGN_REVIEWER } from "./tnkeys.js";
import { TNDB_SCHEMA } from "./tndb_schema.js";
import { openToWrite, writeAll, registryOf, nodeWriter, signaturesOf, reviewersOf, reviewerCheck, CHECKER_ROLE } from "./drive_edit.js";

const text = (v) => (v === null || v === undefined ? "" : String(v));
const stamp = (t) => (t ? String(t).replace("T", " ").replace(/\.\d+Z$/, "Z") : "—");
const now = (drive) => drive.now().toISOString();
function q(db, sql, params = []) {
  const st = db.prepare(sql);
  try { st.bind(params); const out = []; while (st.step()) out.push(st.get()); return out; } finally { st.free(); }
}

/** A file of the drive read as it is (nothing is held or changed): { db, query, close }, or null when it is not there. */
export async function look(drive, path, name) {
  let f;
  try { f = await (await (await drive.dir(path)).getFileHandle(name)).getFile(); } catch (e) { return null; }
  const bytes = new Uint8Array(await f.arrayBuffer());
  const db = new drive.SQL.Database(bytes);
  return { db, name, bytes, query: (sql, p) => q(db, sql, p), close: () => db.close() };
}
const nodeFile = (drive, gid, nid) => look(drive, `groups/${gid}/nodes`, `${nid}.node.tndb`);

// ------------------------------------------------------------------ W4: a contract changes

/** A contract request's about: contract:<node>[.<output>][@<version>] (a reader's open request names the version; a node engineer's ask may not). */
const ABOUT = /^contract:([^.@]+)(?:\.([^@]+))?(?:@(\d+))?$/;
export const parseAbout = (about) => { const m = ABOUT.exec(text(about)); return m ? { node: m[1], output: m[2] || "", version: m[3] ? Number(m[3]) : 0 } : null; };

/** The contract requests in a node file: [{ id, at, by, about, body, state, node, output, version }]. */
export function contractRequests(l) {
  return q(l.db, "SELECT id, at, by, about, body, state FROM change_request WHERE about LIKE 'contract:%' ORDER BY at")
    .map(([id, at, by, about, body, state]) => ({ id, at, by, about, body, state, ...(parseAbout(about) || { node: "", output: "", version: 0 }) }));
}
export const openRequests = (l) => contractRequests(l).filter((r) => r.state === "open");

/** The outputs of a node file and what its contract says now: { outputs: [{ name, unit, lower, upper }], version, signed, author }. */
export function contractOf(l) {
  return {
    outputs: q(l.db, "SELECT name, unit, lower, upper, reason_lower, reason_upper FROM output ORDER BY rowid").map(([name, unit, lower, upper, rl, ru]) => ({ name, unit: text(unit), lower, upper, reasonLower: text(rl), reasonUpper: text(ru) })),
    version: Number(q(l.db, "SELECT contract_version FROM node")[0]?.[0] || 0),
    signed: q(l.db, "SELECT count(*) FROM key_signature")[0][0],
    author: text(q(l.db, "SELECT author FROM node")[0]?.[0]),
  };
}

/** What the group file says of a node's contract (its row's version, 0 when it has none). */
export async function contractRow(drive, gid, nid, output) {
  const l = await look(drive, `groups/${gid}`, `${gid}.group.tndb`);
  if (!l) return null;
  try { const r = l.query("SELECT unit, version, readers FROM contract WHERE node = ? AND output = ?", [nid, output])[0]; return r ? { unit: text(r[0]), version: Number(r[1] || 0), readers: text(r[2]) } : null; } finally { l.close(); }
}

/** Every node of the drive that reads this node (an input from it), and every ask a node engineer made about its contract.
 *  readers: [{ group, node, author, held, asks }] (held: who has the file open, or null); outputs: this node's output names. */
export async function contractUsers(drive, groups, nid, output, outputs) {
  const out = [];
  for (const g of groups) {
    for (const n of g.nodes) {
      if (n.state === "archived" || n.id === nid) continue;
      const l = await nodeFile(drive, g.id, n.id);
      if (!l) continue;
      try {
        // an input of this node reads its output unless it names another output of it (the page keeps the quantity there)
        const reads = l.query("SELECT from_output FROM input WHERE from_node = ?", [nid]).some(([o]) => !text(o) || o === output || !outputs.includes(o));
        const asks = contractRequests(l).filter((r) => r.state === "asked" && r.node === nid);
        if (!reads && !asks.length) continue;
        out.push({ group: g.id, node: n.id, author: g.assigned.get(n.id) || text(q(l.db, "SELECT author FROM node")[0]?.[0]), asks, reads,
          held: await drive.holder(`groups/${g.id}/nodes`, `${n.id}.node.tndb`) });
      } finally { l.close(); }
    }
  }
  return out;
}

const num = (v) => (v === "" || v === null || v === undefined ? null : Number(v));
const showNum = (v) => (v === null || v === undefined ? "none stated" : String(v));

/** What a contract change does, before it is made: [{ level: "block" | "warn" | "info", text }]. cur: contractOf + row; after: { output, unit, lower, upper, why };
 *  users: contractUsers; held: [{ file, who, since }] the files already held. */
export function contractImpact({ g, nid, cur, row, after, users, held = [], writer }) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const o = cur.outputs.find((x) => x.name === after.output);
  if (!g.nodes.some((n) => n.id === nid)) { add("block", `${nid} is not a node of ${g.id}.`); return out; }
  if (!o) { add("block", `${nid} states no output ${after.output || ""}: the contract is what a node answers.`); return out; }
  const lo = num(after.lower), hi = num(after.upper);
  if ((lo !== null && !Number.isFinite(lo)) || (hi !== null && !Number.isFinite(hi))) add("block", "The lowest and the highest value are numbers (or empty for none stated).");
  const changes = [];
  if (text(after.unit) !== text(o.unit)) changes.push(`unit: ${text(o.unit) || "none stated"} to ${text(after.unit) || "none stated"}`);
  if (lo !== o.lower && !(lo === null && o.lower === null)) changes.push(`lowest value: ${showNum(o.lower)} to ${showNum(lo)}`);
  if (hi !== o.upper && !(hi === null && o.upper === null)) changes.push(`highest value: ${showNum(o.upper)} to ${showNum(hi)}`);
  if (text(after.reasonLower) !== o.reasonLower && lo !== null) changes.push("why the lowest value is what it is");
  if (text(after.reasonUpper) !== o.reasonUpper && hi !== null) changes.push("why the highest value is what it is");
  if (lo !== null && !String(after.reasonLower || "").trim()) add("block", "Say why the lowest value is what it is: a bound with no reason cannot be signed.");
  if (hi !== null && !String(after.reasonUpper || "").trim()) add("block", "Say why the highest value is what it is: a bound with no reason cannot be signed.");
  if (!changes.length) add("block", "Nothing is changed: the contract is as it is.");
  if (lo !== null && hi !== null && lo > hi) add("block", "The lowest value is above the highest.");
  if (!String(after.why || "").trim()) add("block", "Say what changed and why: the readers are told it, in your words.");
  const from = Math.max(1, cur.version, row ? row.version : 0), to = from + 1;
  for (const c of changes) add("warn", `${nid}.${o.name}: ${c}.`);
  if (changes.length) add("warn", `The contract of ${nid}.${o.name} rises from version ${from} to ${to}.`);
  const readers = users.filter((u) => u.reads);
  if (!readers.length) add("info", `No node reads ${nid}.${o.name} yet: nothing to acknowledge.`);
  for (const r of readers) add("warn", `${r.node} (${r.group}, ${r.author || "no engineer yet"}) reads ${nid}.${o.name}: it is asked to acknowledge the change, and its page shows it until it does.`);
  for (const u of users) for (const a of u.asks) add("info", `Answers ${a.by}'s request on ${u.node}: "${a.body}"`);
  if (cur.signed > 0 && changes.length) add("warn", `${nid} carries ${cur.signed} signature(s); its content changes with its contract, so they no longer hold: ${writer || "its node engineer"} signs it again.`);
  for (const h of held) add("block", `${h.file} is open for editing by ${h.who}${h.since ? ` since ${stamp(h.since)}` : ""}: one writer at a time, so nothing was changed. Ask them to close it.`);
  if (!out.some((i) => i.level === "block")) {
    const files = new Set([`groups/${g.id}/${g.id}.group.tndb`, `groups/${g.id}/nodes/${nid}.node.tndb`, ...users.map((u) => `groups/${u.group}/nodes/${u.node}.node.tndb`)]);
    add("info", `Writes ${files.size} file(s): ${[...files].join(", ")}, each with a revision, or none of them.`);
  }
  return out;
}

/** Make a contract change: every file written, or none. users: contractUsers. Returns the new version. */
export async function applyContract(drive, gid, nid, after, who, users) {
  const opened = [];
  try {
    const gf = await openToWrite(drive, `groups/${gid}`, `${gid}.group.tndb`, who); opened.push(gf);
    const nf = await openToWrite(drive, `groups/${gid}/nodes`, `${nid}.node.tndb`, who); opened.push(nf);
    const cur = contractOf({ db: nf.db });
    const row = q(gf.db, "SELECT version FROM contract WHERE node = ? AND output = ?", [nid, after.output])[0];
    const from = Math.max(1, cur.version, row ? Number(row[0]) : 0), to = from + 1;
    const o = cur.outputs.find((x) => x.name === after.output);
    if (!o) throw new FileRefused(`${nid} states no output ${after.output}`, "blocked");
    const lo = num(after.lower), hi = num(after.upper), unit = text(after.unit) || null;
    const bits = [];
    if (text(after.unit) !== text(o.unit)) bits.push(`unit ${text(o.unit) || "none"} to ${text(after.unit) || "none"}`);
    if (lo !== o.lower) bits.push(`lowest ${showNum(o.lower)} to ${showNum(lo)}`);
    if (hi !== o.upper) bits.push(`highest ${showNum(o.upper)} to ${showNum(hi)}`);
    const body = `${nid}.${after.output} is at version ${to}: ${bits.join("; ")}. ${String(after.why).trim()}`;
    const at = now(drive);
    const readers = users.filter((u) => u.reads);
    const groupsRead = [...new Set(readers.map((u) => u.group).filter((x) => x !== gid))].sort();
    await gf.change(`contract of ${nid}.${after.output} to version ${to}`, (db) => {
      db.run("DELETE FROM contract WHERE node = ? AND output = ?", [nid, after.output]);
      db.run("INSERT INTO contract VALUES (?, ?, ?, ?, ?)", [nid, after.output, unit, to, groupsRead.join(",")]);
    });
    await nf.change(`contract of ${nid}.${after.output} to version ${to}`, (db) => {
      const rl = lo === null ? null : text(after.reasonLower).trim() || null, ru = hi === null ? null : text(after.reasonUpper).trim() || null;
      db.run("UPDATE output SET unit = ?, lower = ?, upper = ?, reason_lower = ?, reason_upper = ? WHERE name = ?", [unit, lo, hi, rl, ru, after.output]);
      const sym = q(db, "SELECT value FROM content WHERE section = 'output' AND field = 'symbol'")[0];
      if (sym && sym[0] === after.output) {
        for (const [f, v] of [["unit", unit], ["lower", lo === null ? null : String(lo)], ["upper", hi === null ? null : String(hi)], ["reason_lower", rl], ["reason_upper", ru]]) {
          db.run("DELETE FROM content WHERE section = 'output' AND field = ?", [f]);
          if (v !== null) db.run("INSERT INTO content (section, field, value, origin) VALUES ('output', ?, ?, ?)", [f, v, `typed by ${who}`]);
        }
      }
      db.run("UPDATE node SET contract_version = ?", [to]);
    });
    const summaries = [`contract of ${nid}.${after.output} to version ${to}`, `contract of ${nid}.${after.output} to version ${to}: ${String(after.why).trim()}`];
    const done = new Set();
    for (const u of users) {
      if (done.has(`${u.group}/${u.node}`)) continue;
      done.add(`${u.group}/${u.node}`);
      const rs = await openToWrite(drive, `groups/${u.group}/nodes`, `${u.node}.node.tndb`, who); opened.push(rs);
      await rs.change(`contract of ${nid}.${after.output} changed`, (db) => {
        if (u.reads) db.run("INSERT INTO change_request VALUES (?, ?, ?, ?, ?, 'open')", [`cc-${nid}-${after.output}-v${to}`, at, who, `contract:${nid}.${after.output}@${to}`, body]);
        db.run("UPDATE change_request SET state = 'answered' WHERE state = 'asked' AND about LIKE ?", [`contract:${nid}%`]);
      });
      summaries.push(`${u.reads ? `asked to acknowledge the contract of ${nid}.${after.output} (version ${to})` : `request answered: the contract of ${nid} changed`}`);
    }
    await writeAll(opened, summaries);
    return to;
  } finally { for (const s of opened.reverse()) await s.close(); }
}

/** A reader acknowledges a contract change: the request is closed in its node file, one revision, saved at once. */
export async function acknowledge(session, request, who) {
  if (session.dirty) throw new FileRefused("There are changes not saved yet: save them first, then acknowledge.", "blocked");
  await session.change(`acknowledged the contract of ${request.node}.${request.output} (version ${request.version}) as ${who}`, (db) => db.run("UPDATE change_request SET state = 'acknowledged' WHERE id = ?", [request.id]));
  await session.save();
}

/** A node engineer asks for a contract change, as a request in their own node file (saved at once). */
export async function askContract(session, node, body, who) {
  const t = String(body || "").trim();
  if (!node) throw new FileRefused("Choose the node whose contract you ask to change.", "blocked");
  if (!t) throw new FileRefused("Say what you ask for: the owner reads it.", "blocked");
  if (session.dirty) throw new FileRefused("There are changes not saved yet: save them first, then ask.", "blocked");
  const at = session.now().toISOString();
  await session.change(`asked a change of the contract of ${node}`, (db) => db.run("INSERT INTO change_request VALUES (?, ?, ?, ?, ?, 'asked')", [`ask-${node}-${at}`, at, who, `contract:${node}`, t]));
  await session.save();
}

// ------------------------------------------------------------------ W5: the seal

export const versionKey = (v) => String(v).split(".").map(Number);
const newer = (a, b) => { const x = versionKey(a), y = versionKey(b); return x[0] !== y[0] ? x[0] > y[0] : x[1] > y[1]; };

/** Every release of a group on the drive: [{ name, version }] oldest first. */
export async function releasesOf(drive, gid) {
  const out = [];
  let d;
  try { d = await drive.dir(`groups/${gid}/releases`); } catch (e) { return out; }
  for await (const [n, e] of d.entries()) {
    const m = e.kind === "file" && /^(.+)-(\d+\.\d+)\.tnrel$/.exec(n);
    if (m && m[1] === gid) out.push({ name: n, version: m[2] });
  }
  return out.sort((a, b) => (newer(a.version, b.version) ? 1 : -1));
}
/** The version the application proposes: the next minor after the newest release (0.1 when there is none). */
export const proposeVersion = (releases) => { if (!releases.length) return "0.1"; const [a, b] = versionKey(releases.at(-1).version); return `${a}.${b + 1}`; };

/** What the drive says of a group, for its seal: every node's file read as it is. */
export async function sealState(drive, gid, groups) {
  const g = groups.find((x) => x.id === gid);
  const nodes = [];
  const names = new Set();
  try { for await (const [n, e] of (await drive.dir(`groups/${gid}/nodes`)).entries()) if (e.kind === "file" && n.endsWith(".node.tndb")) names.add(n.slice(0, -".node.tndb".length)); } catch (e) { /* no nodes folder */ }
  const list = await reviewersOf(groups);                 // 3.0.0: a design reviewer's signature on a node checks against it (D4)
  const reads = new Map();                                // node -> [{ group, node }] that read it, across the drive
  for (const x of groups) {
    for (const n of x.nodes) {
      if (n.state === "archived") continue;
      const l = await nodeFile(drive, x.id, n.id);
      if (!l) continue;
      try { for (const [from] of l.query("SELECT from_node FROM input WHERE from_node <> ''")) { if (!reads.has(from)) reads.set(from, []); reads.get(from).push({ group: x.id, node: n.id }); } } finally { l.close(); }
    }
  }
  for (const n of g.nodes.filter((x) => x.state !== "archived")) {
    const path = `groups/${gid}/nodes`;
    const l = await nodeFile(drive, gid, n.id);
    if (!l) { nodes.push({ id: n.id, present: false }); continue; }
    try {
      const author = text(l.query("SELECT author FROM node")[0]?.[0]);
      nodes.push({ id: n.id, present: true, author, writer: nodeWriter(g, n.id, author), sigs: await signaturesOf(l, g, list), reqs: contractRequests(l),
        outputs: contractOf(l).outputs, held: await drive.holder(path, `${n.id}.node.tndb`) });
    } finally { l.close(); }
  }
  const listed = new Set(g.nodes.map((n) => n.id));
  const dup = [];
  for (const x of groups) if (x.id !== gid) for (const n of x.nodes) if (listed.has(n.id) && n.state !== "archived") dup.push({ id: n.id, group: x.id });
  const releases = await releasesOf(drive, gid);
  let previous = null;
  for (const r of [...releases].reverse()) {                // what moves is told against the newest sound release: a refused one is in no design (W16)
    const rl = await look(drive, `groups/${gid}/releases`, r.name);
    if (!rl) continue;
    try {
      if ((await releaseProblems(rl.db, r.name)).length) continue;
      previous = { version: r.version, nodes: new Map(rl.query("SELECT id, content FROM release_node").map(([id, c]) => [id, JSON.parse(JSON.parse(c).body)])) };
      break;
    } finally { rl.close(); }
  }
  return { g, nodes, extra: [...names].filter((n) => !listed.has(n)).sort(), dup, releases, previous, reads };
}

/** The values a release moves: [{ node, output, was, now, readers }] against the previous release. */
export function movedValues(state) {
  const out = [];
  if (!state.previous) return out;
  for (const n of state.nodes) {
    const was = state.previous.nodes.get(n.id);
    if (!n.present || !was) continue;
    for (const o of n.outputs) {
      const w = (was.output || []).find((x) => x[0] === o.name);
      if (w && (text(w[1]) !== text(o.unit) || w[2] !== o.lower || w[3] !== o.upper)) {
        out.push({ node: n.id, output: o.name, was: `${text(w[1]) || "no unit"}, ${showNum(w[2])} to ${showNum(w[3])}`, now: `${text(o.unit) || "no unit"}, ${showNum(o.lower)} to ${showNum(o.upper)}`, readers: state.reads.get(n.id) || [] });
      }
    }
  }
  return out;
}

/** What sealing does, and what stops it: [{ level, text }]. form: { version, notes: { believed, tested, known, issues } }; owner: reviewerCheck's verdict (3.0.0: a design reviewer seals). */
export function sealImpact(state, owner, form) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const g = state.g;
  if (!owner.ok) add("block", owner.why);
  for (const n of state.nodes) {
    if (!n.present) { add("block", `${n.id} is a node of ${g.id}, but groups/${g.id}/nodes/${n.id}.node.tndb is not there.`); continue; }
    const w = n.writer || "its node engineer";
    if (n.held) add("block", `${n.id} is open for editing by ${n.held.who}${n.held.since ? ` since ${stamp(n.held.since)}` : ""}: it is sealed as saved, so ask them to close it.`);
    const holding = n.sigs.filter((s) => s.ok);
    if (!n.sigs.length) add("block", `${n.id} is not signed: nobody has signed it; ${w} signs it first.`);
    else if (!holding.length) { const last = n.sigs.at(-1); add("block", `${n.id} is behind: ${last.signer} signed revision ${last.revision} and the node has changed since; ${w} signs it again.`); }
    // 3.0.0 (D4, the owner's decision of 20 Dec 2026): a node an accepted proposal changed is signed by the design reviewer who
    // accepted it, in place of its node engineer and its checker
    const byReviewer = holding.some((s) => s.role === DESIGN_REVIEWER);
    if (holding.length && !byReviewer && !holding.some((s) => s.signer === n.writer && s.role !== CHECKER_ROLE)) add("block", `${n.id} is signed by ${holding.map((s) => s.signer).join(", ")}, not by its node engineer ${w}.`);
    if (g.frame.checker && holding.length && !byReviewer && !holding.some((s) => s.role === CHECKER_ROLE && s.signer !== n.writer)) add("block", `${g.id} asks for a checker: ${n.id} waits for a checker's signature.`);
    for (const r of n.reqs.filter((x) => x.state === "open")) add("block", `${n.id} has not acknowledged the contract of ${r.node}.${r.output} (version ${r.version}): ${w} acknowledges it on the node's page.`);
  }
  for (const e of state.extra) add("block", `groups/${g.id}/nodes/${e}.node.tndb is in the folder but is no node of ${g.id}: its group file does not list it.`);
  for (const d of state.dup) add("block", `${d.id} is also a node of ${d.group}: a node is in one group only.`);
  const v = String(form.version || "").trim();
  const newest = state.releases.at(-1);
  if (!/^\d+\.\d+$/.test(v)) add("block", `The version is MAJOR.MINOR, two whole numbers with a dot: ${proposeVersion(state.releases)}.`);
  else if (state.releases.some((r) => r.version === v)) add("block", `${g.id} ${v} already exists: a release is never replaced; seal the next version.`);
  else if (newest && !newer(v, newest.version)) add("block", `${g.id} ${v} is not newer than ${g.id} ${newest.version}.`);
  const n = form.notes || {};
  if (!String(n.believed || "").trim() || !String(n.tested || "").trim() || !String(n.known || "").trim()) add("block", "The release notes are asked for: what was believed, what was tested, and what is now known (an issue it resolves is optional).");
  for (const m of movedValues(state)) {
    const other = [...new Set(m.readers.map((r) => r.group).filter((x) => x !== g.id))];
    add(other.length ? "warn" : "info", `${m.node}.${m.output} moves: ${m.was} in ${state.previous.version}, ${m.now} now; read by ${m.readers.map((r) => `${r.node} (${r.group})`).join(", ") || "no node"}${other.length ? `; the subsystem engineers of ${other.join(", ")} see it in their My work` : ""}.`);
  }
  if (!out.some((i) => i.level === "block")) {
    add("info", `Writes groups/${g.id}/releases/${g.id}-${v}.tnrel (${state.nodes.length} nodes, every one signed by its engineer or by the design reviewer who accepted a proposal that changed it), signed with your key, and nothing else. Today's design is built from the newest sound release of each group: ${g.id} ${v} joins it when it is rebuilt.`);
  }
  return out;
}

// ---- the body of a node as the repository seals it (tools/convert_2_0.py seal_baseline), with Python's own text for numbers

class Real { constructor(v) { this.v = v; } }
const typed = (t, v) => { if (t === "blob") throw new FileRefused("A node's table holds a blob: it cannot be sealed.", "format"); return t === "real" ? new Real(v) : v; };
function rowsOf(db, cols, from, tail = "") {
  return q(db, `SELECT ${cols.map((c) => `typeof("${c}"), "${c}"`).join(", ")} FROM ${from} ${tail}`).map((r) => cols.map((_, i) => typed(r[2 * i], r[2 * i + 1])));
}
/** Python's repr of a float (json.dumps writes it): 1.0, 0.0001, 1e-05, 1.5e+16. */
export function pyFloat(x) {
  if (Number.isNaN(x)) return "NaN";
  if (!Number.isFinite(x)) return x > 0 ? "Infinity" : "-Infinity";
  if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
  let [m, ex] = x.toExponential().split("e");
  const exp = parseInt(ex, 10), neg = m.startsWith("-");
  if (neg) m = m.slice(1);
  const digits = m.replace(".", "");
  let s;
  if (exp >= -4 && exp < 16) s = exp >= 0 ? `${digits.slice(0, exp + 1).padEnd(exp + 1, "0")}.${digits.slice(exp + 1) || "0"}` : `0.${"0".repeat(-exp - 1)}${digits}`;
  else s = `${digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits}e${exp < 0 ? "-" : "+"}${String(Math.abs(exp)).padStart(2, "0")}`;
  return (neg ? "-" : "") + s;
}
/** json.dumps(v, ensure_ascii=False, separators=(",", ":")). */
export function pyJson(v) {
  if (v === null || v === undefined) return "null";
  if (v instanceof Real) return pyFloat(v.v);
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : pyFloat(v);
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(pyJson).join(",")}]`;
  return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}:${pyJson(x)}`).join(",")}}`;
}
const cols = (t) => TNDB_SCHEMA.tables[t].map((c) => c[0]);
/** A node's body text, the one seal_baseline makes. */
export function bodyText(db) {
  const nodeCols = ["id", "sheet", "group_id", "stage", "layer", "kind", "label", "author", "contract_version"];
  const node = Object.fromEntries(nodeCols.map((c, i) => [c, rowsOf(db, nodeCols, "node")[0][i]]));
  return pyJson({
    node,
    content: rowsOf(db, ["section", "field", "value", "origin"], "content", "WHERE section <> 'status' ORDER BY section, field, rowid"),
    input: rowsOf(db, ["name", "from_node", "from_output", "unit"], "input", "ORDER BY name"),
    output: rowsOf(db, ["name", "unit", "lower", "upper", "reason_lower", "reason_upper"], "output", "ORDER BY name"),
    fixture: rowsOf(db, ["name", "inputs", "expected", "tolerance", "source", "outside"], "fixture", "ORDER BY name"),
    attachment: [],
    signature: rowsOf(db, ["role", "name", "at", "statement"], "signature", "ORDER BY at, role, name"),
    block: rowsOf(db, cols("block"), "block"),
    port: rowsOf(db, cols("port"), "port", "ORDER BY name, direction"),
    loop: rowsOf(db, cols("loop"), '"loop"', "ORDER BY id"),
    closure: rowsOf(db, cols("closure"), "closure", "ORDER BY id"),
  });
}
const utf8 = (s) => new TextEncoder().encode(s);

/** tools/release.py's rules on a release (the same words): [problem]. */
export async function releaseProblems(db, name) {
  const out = [];
  const rel = q(db, "SELECT group_id, version, sealed_at, sealed_by, fingerprint FROM release");
  if (rel.length !== 1) return [`${name}: ${rel.length} release rows, not one`];
  const [gid, version, , by, fp] = rel[0];
  if (name !== `${gid}-${version}.tnrel`) out.push(`${name}: holds ${gid} ${version}; the file is named for another`);
  if (!/^\d+\.\d+$/.test(version || "")) out.push(`${name}: version ${version} is not MAJOR.MINOR`);
  const lines = [], ids = new Set();
  for (const [id, nfp, content] of q(db, "SELECT id, fingerprint, content FROM release_node ORDER BY id")) {
    ids.add(id); lines.push(`${id} ${nfp}`);
    if (await sha256(utf8(content)) !== nfp) out.push(`${name}: ${id}: its fingerprint is not the SHA-256 of its content`);
    let x, body;
    try { x = JSON.parse(content); body = JSON.parse(x.body); } catch (e) { out.push(`${name}: ${id}: its content is not a sealed node (${e.message})`); continue; }
    if (await sha256(utf8(x.body)) !== x.body_fingerprint) out.push(`${name}: ${id}: its body fingerprint is not the SHA-256 of its body`);
    if ((body.node || {}).id !== id) out.push(`${name}: ${id}: its body is about ${(body.node || {}).id}`);
    if (!["confirmed", "unconfirmed"].includes(x.sealed_as)) out.push(`${name}: ${id}: sealed as ${x.sealed_as}, not confirmed or unconfirmed`);
    else if (x.sealed_as === "unconfirmed" && !(x.why && x.why.length)) out.push(`${name}: ${id}: sealed unconfirmed with no reason given`);
  }
  if (await sha256(utf8(lines.sort().join("\n"))) !== fp) out.push(`${name}: the release fingerprint is not the SHA-256 of its nodes' fingerprints`);
  const live = new Set(q(db, "SELECT id FROM group_node WHERE state <> 'archived'").map((r) => r[0]));
  const missing = [...live].filter((x) => !ids.has(x)), extra = [...ids].filter((x) => !live.has(x));
  if (missing.length || extra.length) out.push(`${name}: its nodes are not the group's: missing ${missing.slice(0, 5)}, extra ${extra.slice(0, 5)}`);
  const seals = q(db, "SELECT name, statement FROM signature WHERE role = 'sealed'");
  let st = {};
  try { st = seals.length ? JSON.parse(seals.at(-1)[1]) : {}; } catch (e) { st = {}; }
  if (!seals.length || st.version !== version || st.fingerprint !== fp || seals.at(-1)[0] !== by) out.push(`${name}: no seal by ${by} naming ${version} and its fingerprint`);
  return out;
}

/** Seal a group: groups/<g>/releases/<g>-<version>.tnrel, written once, signed with a design reviewer's key (3.0.0: only a key on the
 *  programme file's reviewers list seals, R01, R09), read back and checked. Returns { name, version, nodes }. */
export async function sealGroup(drive, gid, who, form) {
  const groups = await drive.groups();
  const state = await sealState(drive, gid, groups);
  const owner = reviewerCheck(await reviewersOf(groups), who);
  const stop = sealImpact(state, owner, form).filter((i) => i.level === "block");
  if (stop.length) throw new FileRefused(`Not sealed: ${stop.map((i) => i.text).join(" ")}`, "blocked");
  const e = { name: owner.name, role: DESIGN_REVIEWER };
  const at = now(drive), ver = String(form.version).trim(), name = `${gid}-${ver}.tnrel`;
  const rows = [];
  for (const n of state.nodes) {
    const l = await nodeFile(drive, gid, n.id);
    try {
      const body = bodyText(l.db);
      const stage = rowsOf(l.db, ["stage"], "node")[0][0];
      const holding = n.sigs.filter((s) => s.ok);
      const why = [...holding.map((s) => `signed by ${s.signer} (${s.role}) at ${stamp(s.at)}: ${s.statement}`),
        "unconfirmed: the signatures above are the record; no checked-by line with a test vector from outside the code is part of a signature"];
      const content = pyJson({ body, body_fingerprint: await sha256(utf8(body)), sealed_as: "unconfirmed", why, work: "signed", author: n.writer || null, stage: stage ?? null });
      rows.push([n.id, await sha256(utf8(content)), content]);
    } finally { l.close(); }
  }
  const fp = await sha256(utf8(rows.map(([id, h]) => `${id} ${h}`).sort().join("\n")));
  const gl = await look(drive, `groups/${gid}`, `${gid}.group.tndb`);
  const copy = {};
  try { for (const t of ["group_info", "stage", "group_node", "edge", "contract", "group_frame", "mount"]) copy[t] = q(gl.db, `SELECT * FROM "${t}"`); } finally { gl.close(); }
  const notes = Object.fromEntries(["believed", "tested", "known", "issues"].map((k) => [k, String((form.notes || {})[k] || "").trim()]));
  const statement = JSON.stringify({ statement: `sealed ${ver}: ${notes.known}`, version: ver, fingerprint: fp, notes });
  const bytes0 = newFileBytes(drive.SQL, "release", `${gid}-${ver}`, (db) => {
    db.run("INSERT INTO release VALUES (?, ?, ?, ?, ?)", [gid, ver, at, e.name, fp]);
    for (const r of rows) db.run("INSERT INTO release_node VALUES (?, ?, ?)", r);
    for (const [t, rs] of Object.entries(copy)) for (const r of rs) db.run(`INSERT INTO "${t}" VALUES (${r.map(() => "?").join(", ")})`, r);
    db.run("INSERT INTO signature VALUES (?, ?, ?, ?)", ["sealed", e.name, at, statement]);
  }, { writtenBy: "TRI-NETRA" });
  const c0 = checkBytes(drive.SQL, bytes0, { name, expectKind: "release" });
  let bytes;
  try {
    if (c0.problems.length) throw new FileRefused(c0.problems.join("\n"), "format");
    const st = { role: e.role, signer: e.name, revision: 0, content_hash: await contentHash(c0.db, "release"), at, statement: `sealed ${ver}` };
    const signature = await sign(who.key, st);
    c0.db.run("INSERT INTO key_signature VALUES (1, ?, ?, ?, 0, ?, ?, ?, ?)", [st.role, st.signer, who.fingerprint, st.content_hash, st.at, st.statement, signature]);
    const own = await releaseProblems(c0.db, name);
    if (own.length) throw new FileRefused(`The release made does not hold to tools/release.py's rules, so it was not written: ${own.join(" ")}`, "format");
    bytes = c0.db.export();
  } finally { c0.db.close(); }
  const c1 = checkBytes(drive.SQL, bytes, { name, expectKind: "release" });
  if (c1.db) c1.db.close();
  if (c1.problems.length) throw new FileRefused(c1.problems.join("\n"), "format");
  const dir = await drive.dir(`groups/${gid}/releases`);
  try { await dir.getFileHandle(name); throw new FileRefused(`${name} exists: a release is never replaced`, "exists"); } catch (err) { if (err instanceof FileRefused) throw err; }
  try {
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable({ keepExistingData: false });
    try { await w.write(bytes); } catch (err) { await w.abort().catch(() => {}); throw err; }
    await w.close();
    const back = new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer());
    if (await sha256(back) !== await sha256(bytes)) throw new FileRefused(`${name}: the file read back is not what was written`, "verify");
  } catch (err) {
    await dir.removeEntry(name).catch(() => {});
    throw new FileRefused(`${String(err.message || err).split("\n")[0]}\nNothing was sealed: ${name} is not left behind.`, err.code || "write");
  }
  return { name, version: ver, nodes: rows.length };
}

/** Every release of the drive as a person sees it: who sealed it, when, which version, and whether its signature holds. */
export async function seenReleases(drive, groups) {
  const out = [];
  const list = await reviewersOf(groups);
  for (const g of groups) {
    for (const r of await releasesOf(drive, g.id)) {
      const l = await look(drive, `groups/${g.id}/releases`, r.name);
      if (!l) continue;
      try {
        const c = checkBytes(drive.SQL, l.bytes, { name: r.name, expectKind: "release" });
        if (c.db) c.db.close();
        const info = l.query("SELECT sealed_at, sealed_by FROM release")[0] || [];
        const seal = l.query("SELECT statement FROM signature WHERE role = 'sealed'").at(-1);
        let notes = {};
        try { notes = (JSON.parse(seal[0]).notes) || {}; } catch (e) { notes = {}; }
        const sigs = l.query("SELECT role, signer, key_fingerprint, revision, content_hash, at, statement, signature FROM key_signature ORDER BY n");
        const now_ = await contentHash(l.db, "release");
        let verdict = "not signed with a key: sealed by the conversion's rules", ok = null;
        if (sigs.length) {
          const [role, signer, fp, revision, hash, at, statement, signature] = sigs.at(-1);
          try {
            const st = { role, signer, revision, content_hash: hash, at, statement };
            // a seal made under 2.0's rules (the group's owner, through its registry) is kept as it was made; every new seal is a design reviewer's
            if (role === DESIGN_REVIEWER) await checkReviewerSeal(list.verdicts, st, signature, fp); else await checkChain(registryOf(g), st, signature, fp);
            if (hash !== now_) throw new KeyError(`${signer} signed this release; it has changed since`);
            verdict = role === DESIGN_REVIEWER ? `signature holds: ${signer} (${role})` : `signature holds: ${signer} (${role}), sealed under 2.0's rules`; ok = true;
          }
          catch (e) { verdict = `signature does not hold: ${e.message}`; ok = false; }
        }
        const rules = c.problems.length ? c.problems : await releaseProblems(l.db, r.name);
        out.push({ group: g.id, version: r.version, by: text(info[1]), at: text(info[0]), nodes: l.query("SELECT count(*) FROM release_node")[0][0], verdict, ok, rules, notes });
      } finally { l.close(); }
    }
  }
  return out;
}
