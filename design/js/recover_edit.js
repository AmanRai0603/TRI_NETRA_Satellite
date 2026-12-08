// recover_edit.js -- what a person asks of others, and what goes wrong (docs/OPERATING_2_0.md section 4, My work; section 11, W14 and W16;
// docs/S8_INVENTORY.md S8.15b): the logic without the screens (design/js/recover_work.js shows it, in My work, System and the node's page).
//
//   W14  something needs the code     DEV_KINDS / developerImpact / askDeveloper   a request for the developer, with its example, written into
//                                     developerRequests                            the node it holds up (a change_request developer:<node>);
//                                                                                  every request on the drive, and what each node waits for
//   My work: contract requests        contractWork(drive, groups, who)              the contract changes addressed to you: one to acknowledge on a
//                                                                                  node you write, one asked of a contract you own, one you asked
//   W16  a node file left in Downloads  unchangedSince(drive, g)                    each node of a group as its signatures stand: unchanged since its
//                                                                                  last signature (a file saved by downloading is still in its
//                                                                                  engineer's Downloads, named) or changed since
//   W16  the drive cannot be reached  reachable(drive) / unreachableWords(drive, e)  said by name, with what to do; nothing is lost
// A request is a row of the node file's change_request table, which no signature covers (a request never breaks one), written as one
// revision of the file, every file or none (drive_edit.js writeAll).
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { FileRefused } from "./tnfile.js";
import { openToWrite, writeAll, entryOf, ownerCheck } from "./drive_edit.js";
import { look, contractRequests } from "./seal_edit.js";
import { contentHash } from "./tncontent.js";

const text = (v) => (v === null || v === undefined ? "" : String(v));
const stamp = (t) => (t ? String(t).replace("T", " ").replace(/\.\d+Z$/, "Z") : "—");
const named = (g, who) => { const e = entryOf(g, who); return e ? e.name : null; };

// ------------------------------------------------------------------ W14: a request for the developer

export const DEVELOPER = "developer:";
/** What the code may need (docs/OPERATING_2_0.md section 11, W14). */
export const DEV_KINDS = ["a toolbox function", "a port type", "a picture or a check", "a flight target or a rig channel",
  "a fault in the application", "a fault in the engine's core", "a fault in a translator", "a fault in the flight software's runtime", "a fault in the rigs"];

/** The nodes a key writes, across the drive's groups: [{ group, node, writer }]. */
export function nodesWritten(groups, who) {
  const out = [];
  for (const g of groups) {
    const me = named(g, who);
    if (!me) continue;
    for (const n of g.nodes) if (n.state !== "archived" && g.assigned.get(n.id) === me) out.push({ group: g.id, node: n.id, writer: me });
  }
  return out;
}

/** What writing the request does: [{ level, text }]. form: { node (group/node), kind, what, example }. */
export function developerImpact(groups, who, form) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const mine = nodesWritten(groups, who);
  const pick = mine.find((x) => `${x.group}/${x.node}` === form.node);
  if (!mine.length) add("block", `${who.name} writes no node on this drive: a request for the developer holds up a node you write, and is written into it.`);
  else if (!pick) add("block", "Choose the node it holds up: one of the nodes you write.");
  if (!DEV_KINDS.includes(form.kind)) add("block", `Say what it needs: ${DEV_KINDS.join(", ")}.`);
  if (!text(form.what).trim()) add("block", "Say what is needed, in words: the developer builds from it.");
  if (!text(form.example).trim()) add("block", "Give its example: the numbers that go in and what should come out, or the steps that show the fault. A request without its example is not written.");
  if (pick && !out.some((i) => i.level === "block")) {
    add("info", `Writes the request into groups/${pick.group}/nodes/${pick.node}.node.tndb, one revision (no signature is touched: a request is not part of what is signed).`);
    add("info", `Until an application release builds it (W15), ${pick.node} stays open or keeps its estimate, and its page says what it waits for.`);
  }
  return out;
}

/** Write the request into the node it holds up: one revision, the file or nothing. Returns its id. */
export async function askDeveloper(drive, groups, who, form) {
  const stop = developerImpact(groups, who, form).filter((i) => i.level === "block");
  if (stop.length) throw new FileRefused(`Not written: ${stop.map((i) => i.text).join(" ")}`, "blocked");
  const [gid, nid] = form.node.split("/");
  const g = groups.find((x) => x.id === gid);
  const me = named(g, who);
  const s = await openToWrite(drive, `groups/${gid}/nodes`, `${nid}.node.tndb`, me);
  try {
    const at = drive.now().toISOString();
    const id = `dev-${nid}-${at}`;
    const body = JSON.stringify({ kind: form.kind, what: text(form.what).trim(), example: text(form.example).trim() });
    await s.change(`asked the developer for ${form.kind}`, (db) => db.run("INSERT INTO change_request VALUES (?, ?, ?, ?, ?, 'asked')", [id, at, me, `${DEVELOPER}${nid}`, body]));
    await writeAll([s], [`a request for the developer: ${form.kind}`]);
    return id;
  } finally { await s.close(); }
}

/** A developer request's row, read: { id, at, by, node, state, kind, what, example }. */
function devRow([id, at, by, about, body, state]) {
  let b = {};
  try { b = JSON.parse(body || "{}"); } catch (e) { b = { what: text(body) }; }
  return { id, at, by, node: text(about).slice(DEVELOPER.length), state, kind: text(b.kind), what: text(b.what), example: text(b.example) };
}
export const developerRequestsIn = (l) => l.query("SELECT id, at, by, about, body, state FROM change_request WHERE about LIKE 'developer:%' ORDER BY at").map(devRow);

/** Every request for the developer on the drive: [{ group, node, id, at, by, kind, what, example, state }], newest first. */
export async function developerRequests(drive, groups) {
  const out = [];
  for (const g of groups) {
    for (const n of g.nodes) {
      if (n.state === "archived") continue;
      const l = await look(drive, `groups/${g.id}/nodes`, `${n.id}.node.tndb`);
      if (!l) continue;
      try { for (const r of developerRequestsIn(l)) out.push({ group: g.id, ...r }); } finally { l.close(); }
    }
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
}

// ------------------------------------------------------------------ My work: the contract requests addressed to you

/** The contract requests addressed to this key, read from every node file of the drive: [{ kind, group, node, about, output, version,
 *  by, at, body, state, next }]. kind: "acknowledge" (a contract a node you write reads changed: acknowledge it on that node's page),
 *  "answer" (a node engineer asks a change of a contract of your group: change it in System, or not), "asked" (one you asked, and its
 *  state). Nothing is written. */
export async function contractWork(drive, groups, who) {
  const out = [];
  const groupOf = (nid) => groups.find((g) => g.nodes.some((n) => n.id === nid)) || null;
  for (const g of groups) {
    const me = named(g, who);
    for (const n of g.nodes) {
      if (n.state === "archived") continue;
      const l = await look(drive, `groups/${g.id}/nodes`, `${n.id}.node.tndb`);
      if (!l) continue;
      let rs;
      try { rs = contractRequests(l); } finally { l.close(); }
      for (const r of rs) {
        const base = { group: g.id, node: n.id, about: r.node, output: r.output, version: r.version, by: r.by, at: r.at, body: text(r.body), state: r.state };
        if (r.state === "open" && me && g.assigned.get(n.id) === me) {
          out.push({ ...base, kind: "acknowledge", next: `Acknowledge the contract of ${r.node}${r.output ? `.${r.output}` : ""} (version ${r.version}) on ${n.id}: open ${n.id}, read the change, and acknowledge it` });
        }
        if (r.state === "asked") {
          const owner = groupOf(r.node);
          if (owner && ownerCheck(owner, who).ok) out.push({ ...base, kind: "answer", next: `Answer ${r.by}'s request on ${n.id}: change the contract of ${r.node} in System (Change a contract), or tell them why not` });
          if (me && r.by === me) out.push({ ...base, kind: "asked", next: `Asked of ${owner ? `${owner.id}'s subsystem engineer, ${owner.frame.engineer || "not named yet"}` : `the owner of ${r.node}`}: waiting for the contract to change` });
        }
        if (r.state === "answered" && me && r.by === me) out.push({ ...base, kind: "asked", next: `Answered: the contract of ${r.node} changed (${n.id} is asked to acknowledge it if it reads it)` });
      }
    }
  }
  const order = { acknowledge: 0, answer: 1, asked: 2 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || (a.at < b.at ? -1 : 1));
}

// ------------------------------------------------------------------ W16: a node file saved by download and left in Downloads

/** Each node of a group whose file holds a signature, as its signatures stand: { node, writer, signer, signedRevision, at, revision
 *  (its newest), unchanged, file } (file: the name a download of it carries). The subsystem engineer reads it: a node expected to move
 *  that reads unchanged since its last signature may have been saved by downloading, and its file is in its engineer's Downloads. */
export async function unchangedSince(drive, g) {
  const out = [];
  for (const n of g.nodes) {
    if (n.state === "archived") continue;
    const l = await look(drive, `groups/${g.id}/nodes`, `${n.id}.node.tndb`);
    if (!l) continue;
    try {
      const sig = l.query("SELECT signer, revision, at, content_hash FROM key_signature ORDER BY n DESC LIMIT 1")[0];
      if (!sig) continue;
      const rev = Number(l.query("SELECT coalesce(max(n), 0) FROM revision")[0][0]);
      const last = l.query("SELECT at, by FROM revision WHERE summary NOT LIKE 'signed%' ORDER BY n DESC LIMIT 1")[0] || [null, null];
      // unchanged: what the node holds now is what was signed (the signature's own revision changes nothing it covers)
      const same = (await contentHash(l.db, "node")) === text(sig[3]);
      out.push({ node: n.id, writer: g.assigned.get(n.id) || text(l.query("SELECT author FROM node")[0]?.[0]), signer: text(sig[0]), signedRevision: Number(sig[1]), at: text(sig[2]),
        revision: rev, lastAt: text(last[0]), lastBy: text(last[1]), unchanged: same, file: `${n.id}.node.tndb` });
    } finally { l.close(); }
  }
  return out;
}
export const unchangedWords = (r) => (r.unchanged
  ? `unchanged since its last signature (${r.signer}, revision ${r.signedRevision}, ${stamp(r.at)}): if ${r.writer || "its engineer"} saved later work by downloading, it is in their Downloads folder, named ${r.file}, and not on the drive until it is put in its place`
  : `changed since its last signature: what it holds now (revision ${r.revision}, ${r.lastBy || "—"}, ${stamp(r.lastAt)}) is not what ${r.signer} signed at revision ${r.signedRevision}`);

// ------------------------------------------------------------------ W16: saved by downloading

/** The node file as it is now, with the unsaved changes as one revision ("saved by downloading"), checked as a save is; the session is
 *  left as it was (its changes stay unsaved, kept in this browser). */
export function downloadBytes(session) {
  const db = new session.SQL.Database(session.bytes());
  try {
    const n = (db.exec("SELECT coalesce(max(n), 0) FROM revision")[0].values[0][0] || 0) + 1;
    db.run("INSERT INTO revision (n, at, by, summary) VALUES (?, ?, ?, ?)", [n, session.now().toISOString(), session.who, `saved by downloading: ${session.pending.join("; ") || "nothing changed since the last revision"}`]);
    const bytes = db.export();
    const problems = session._checkOut(bytes);
    if (problems.length) throw new FileRefused(problems.join("\n"), "format");
    return bytes;
  } finally { db.close(); }
}

// ------------------------------------------------------------------ W16: the drive cannot be reached

/** Whether the drive's folder answers now (its top level can be listed). */
export async function reachable(drive) {
  try { const it = drive.root.entries(); await it.next(); if (it.return) await it.return(); return true; } catch (e) { return false; }
}

/** The drive's name as a person knows it: the folder's path in the installed app, the folder's name in a page. */
export const driveName = (drive) => drive.where || (drive.root && drive.root.name) || "the drive";

/** What a failed write says when the drive cannot be reached: by name, with what to do; nothing is lost. */
export function unreachableWords(drive, e) {
  return `The drive cannot be reached: ${driveName(drive)} does not answer (${text(e && e.message ? e.message : e).split("\n")[0]}). Nothing is lost, only delayed: `
    + "your changes are kept on this computer, in this browser, and the files already open stay open to work on. When the drive is back (the network, Drive for desktop, the disk), save again: what you kept is written then.";
}
