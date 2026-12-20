// drive_edit.js -- writing the 2.0 drive (docs/S8_INVENTORY.md S8.11a; docs/OPERATING_2_0.md section 11, W1 to W3), the logic
// without the screens (design/js/work.js shows it):
//
//   W1  the frame of a group and its mounts          frameImpact / applyFrame     groups/<g>/<g>.group.tndb  (group_frame, mount, one revision)
//   W2  a group started; a node given to an engineer  startImpact / startGroup     groups/<g>/ (the group file, nodes/, releases/)
//                                                     assignImpact / assignNode    the group file (member_node) and the node file (node.author)
//   W3  a node edited, saved, signed                  nodeWriter / signNode        groups/<g>/nodes/<n>.node.tndb (a revision a save; key_signature)
//
// Every change shows its impact first (a list of what it changes and what stops it), writes every file it touches or none
// (writeAll: checks first, then writes, and puts back what it wrote if a later file fails), and is made through a FileSession
// (design/js/tnfile.js), so a second writer is stopped by name (the .editing marker and lock), a file that moved on is not
// overwritten, and every save is a revision in place.
//
// One code path, two thin adapters: the page writes through the folder the person picked (File System Access); the installed
// application through its routes (GET/POST /v1/drive/fs/..., engine/crates/trinetra-app/src/drive_fs.rs), which AppFolder makes look
// like the same folder.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { openFile, FileRefused, newFileBytes, checkBytes, MARKER_SUFFIX } from "./tnfile.js";
import { contentHash } from "./tncontent.js";
import { sign, checkChain, checkReviewerSeal, KeyError, verifyReviewers, DESIGN_REVIEWER } from "./tnkeys.js";
import { readDoc, check } from "./node_model.js";

export const OWNER_ROLES = ["subsystem engineer", "system engineer", "programme manager"];   // the programme manager owns the programme's branch (W10)
export const WRITER_ROLE = "node engineer";
export const CHECKER_ROLE = "checker";
const GROUP_ID = /^[a-z][a-z0-9_]{1,30}$/;
const RESERVED = new Set(["design", "daily", "integration", "issues", "results", "cases", "groups", "keys", "mgm"]);

// ------------------------------------------------------------------ the installed application's folder

/** The drive as the installed application gives it (/v1/drive/fs/...), with the interface of a picked folder. */
export class AppFolder {
  constructor(path = "", name = "the drive", base = "") {
    this.path = path;
    this.leaf = name;
    this.base = base;
    this.kind = "directory";
  }
  get name() { return this.leaf; }
  _q(route, extra = "") { return `${this.base}/v1/drive/fs/${route}?path=${encodeURIComponent(this.path)}${extra}`; }
  _sub(n) { return this.path ? `${this.path}/${n}` : n; }
  _at(n) { return new AppFolder(this._sub(n), n, this.base); }
  async _stat(n) {
    const r = await fetch(`${this.base}/v1/drive/fs/stat?path=${encodeURIComponent(this._sub(n))}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `${r.status} ${r.statusText}`);
    return r.json();
  }
  async *entries() {
    const r = await fetch(this._q("ls"));
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `${r.status} ${r.statusText}`);
    for (const e of (await r.json()).entries) yield [e.name, { kind: e.kind, name: e.name }];
  }
  async getDirectoryHandle(n, { create = false } = {}) {
    const s = await this._stat(n);
    if (s && s.kind === "directory") return this._at(n);
    if (!s && create) {
      const r = await fetch(`${this.base}/v1/drive/fs/mkdir?path=${encodeURIComponent(this._sub(n))}`, { method: "POST", headers: { "X-Trinetra": "1" } });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `${r.status} ${r.statusText}`);
      return this._at(n);
    }
    const e = new Error(`${n}: not found`);
    e.name = "NotFoundError";
    throw e;
  }
  async getFileHandle(n, { create = false } = {}) {
    const s = await this._stat(n);
    if (!s && !create) { const e = new Error(`${n}: not found`); e.name = "NotFoundError"; throw e; }
    if (s && s.kind !== "file") { const e = new Error(`${n} is a folder`); e.name = "TypeMismatchError"; throw e; }
    const where = this._sub(n), base = this.base;
    return {
      kind: "file", name: n,
      async getFile() {
        const r = await fetch(`${base}/v1/drive/fs/file?path=${encodeURIComponent(where)}`);
        if (!r.ok) { const e = new Error(`${n}: not found`); e.name = "NotFoundError"; throw e; }
        const bytes = new Uint8Array(await r.arrayBuffer());
        return { name: n, size: bytes.length, lastModified: Number(r.headers.get("X-Modified")) || 0,
          async arrayBuffer() { return bytes.slice().buffer; }, async text() { return new TextDecoder().decode(bytes); } };
      },
      async createWritable() {
        const parts = [];
        return {
          async write(d) { parts.push(typeof d === "string" ? new TextEncoder().encode(d) : new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d)); },
          async close() {
            const total = parts.reduce((a, p) => a + p.length, 0), all = new Uint8Array(total);
            let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
            const CHUNK = 48 * 1024;
            for (let off = 0; off === 0 || off < total; off += CHUNK) {
              const r = await fetch(`${base}/v1/drive/fs/put?path=${encodeURIComponent(where)}&offset=${off}&total=${total}`, { method: "POST", headers: { "X-Trinetra": "1" }, body: all.slice(off, off + CHUNK) });
              if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `${r.status} ${r.statusText}`);
            }
          },
          async abort() { parts.length = 0; },
        };
      },
    };
  }
  async removeEntry(n, { recursive = false } = {}) {
    const r = await fetch(`${this.base}/v1/drive/fs/remove?path=${encodeURIComponent(this._sub(n))}${recursive ? "&recursive=1" : ""}`, { method: "POST", headers: { "X-Trinetra": "1" } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `${r.status} ${r.statusText}`);
  }
}

// ------------------------------------------------------------------ reading a group file

function all(db, sql, params = []) {
  let st;
  try { st = db.prepare(sql); } catch (e) { return []; }
  try { st.bind(params); const out = []; while (st.step()) out.push(st.get()); return out; } finally { st.free(); }
}
const text = (v) => (v === null || v === undefined ? "" : String(v));

/** What a group file says, in full: its frame, its mounts, its registry, its nodes and who writes each. */
export function readGroup(db) {
  const info = all(db, "SELECT id, label, lead_team, lead FROM group_info")[0] || [];
  const fr = all(db, "SELECT parent_group, base, subsystem_engineer, deputy, checker_required FROM group_frame")[0] || [];
  return {
    id: text(info[0]), label: text(info[1]), leadTeam: text(info[2]), lead: text(info[3]),
    frame: { parent: text(fr[0]), base: text(fr[1]), engineer: text(fr[2]), deputy: text(fr[3]), checker: Number(fr[4] || 0) === 1 },
    mounts: all(db, "SELECT on_block, via, contract_version FROM mount ORDER BY on_block").map(([on, via, v]) => ({ on_block: text(on), via: text(via), contract_version: Number(v || 0) })),
    // the reviewers list (3.0.0): only the programme file's counts (reviewersOf)
    reviewers: all(db, "SELECT name, kind, public_key, fingerprint, added_at, added_by, signature FROM reviewer ORDER BY added_at, name, kind")
      .map(([name, kind, public_key, fingerprint, added_at, added_by, signature]) => ({ name: text(name), kind: text(kind), public_key: text(public_key), fingerprint: text(fingerprint), added_at: text(added_at), added_by: text(added_by), signature: text(signature) })),
    keys: all(db, "SELECT name, role, public_key, fingerprint, deputy_of FROM member_key ORDER BY name").map(([name, role, publicKey, fp, deputyOf]) => ({ name, role, publicKey, fingerprint: fp, deputyOf: text(deputyOf) })),
    nodes: all(db, "SELECT id, label, state, stage FROM group_node ORDER BY id").map(([id, label, state, stage]) => ({ id, label: text(label), state: text(state), stage: text(stage) })),
    assigned: new Map(all(db, "SELECT node, author FROM member_node").map(([n, a]) => [n, text(a)])),
    // an issue's latest note from the group (W11: who it is assigned to), by the issue's id
    issueNotes: new Map(all(db, "SELECT about, body FROM comment WHERE about LIKE 'issue:%' ORDER BY at, id").map(([a, b]) => [text(a).slice(6), text(b)])),
  };
}

/** The registry entry of a key (by its public key, never by the name it says), or null. */
export const entryOf = (g, who) => g.keys.find((k) => k.publicKey === who.public_key) || null;

/** The registry as chain checks want it. */
export const registryOf = (g) => g.keys.map((k) => ({ name: k.name, role: k.role, public_key: k.publicKey, deputy_of: k.deputyOf || null }));

/** Whether the key may write this group's frame: registered here as its subsystem engineer (or system engineer), or the deputy of one. */
export function ownerCheck(g, who) {
  const e = entryOf(g, who);
  if (!e) return { ok: false, why: `${who.name}'s key is not registered in ${g.id}; only its subsystem engineer (${g.frame.engineer || "not named"}) sets its frame` };
  const dep = e.deputyOf && g.keys.find((k) => k.name === e.deputyOf);
  if (OWNER_ROLES.includes(e.role) || (dep && OWNER_ROLES.includes(dep.role))) return { ok: true, name: e.name, role: OWNER_ROLES.includes(e.role) ? e.role : dep.role };
  return { ok: false, why: `${e.name} is registered in ${g.id} as ${e.role}; only its subsystem engineer (${g.frame.engineer || "not named"}) sets its frame` };
}

/** The group whose file is the programme file: it registers the programme manager and keeps the reviewers list (3.0.0). */
export const PROGRAMME_GROUP = "programme";

/** The drive's reviewers list, checked (tnkeys.verifyReviewers): { present, verdicts }. present is false when the drive holds no
 *  programme file: then there are no reviewers, and no seal or design release can be made. */
export async function reviewersOf(groups) {
  const p = groups.find((g) => g.id === PROGRAMME_GROUP);
  if (!p) return { present: false, verdicts: [] };
  return { present: true, verdicts: await verifyReviewers(p.reviewers || [], registryOf(p)) };
}

/** Whether the key may seal a group or release a design: a design reviewer whose row on the list holds, matched by public key
 *  (R01, R09). { ok, name, why }. */
export function reviewerCheck(list, who) {
  if (!who) return { ok: false, why: "Open your key: only a design reviewer seals a group or releases a design." };
  if (!list.present) return { ok: false, why: `This drive holds no programme file (groups/${PROGRAMME_GROUP}/${PROGRAMME_GROUP}.group.tndb), so no reviewers list: only a design reviewer on it seals a group or releases a design.` };
  const mine = list.verdicts.filter((v) => v.reviewer.public_key === who.public_key && v.reviewer.kind === "design");
  const v = mine.find((x) => !x.problem);
  if (v) return { ok: true, name: v.reviewer.name };
  if (mine.length) return { ok: false, why: `${who.name}'s row on the reviewers list does not hold: ${mine[0].problem}` };
  return { ok: false, why: `${who.name}'s key is not a design reviewer on the programme file's reviewers list: only a design reviewer seals a group or releases a design.` };
}

// ------------------------------------------------------------------ the drive

export class Drive {
  /** root: a folder handle (picked, or an AppFolder); the rest is what a FileSession needs. */
  constructor({ SQL, root, journal, session, profile = null, locks = null, now = () => new Date() }) {
    Object.assign(this, { SQL, root, journal, session, profile, locks, now });
  }
  async dir(path, create = false) {
    let d = this.root;
    for (const p of path.split("/").filter(Boolean)) d = await d.getDirectoryHandle(p, create ? { create: true } : undefined);
    return d;
  }
  async groupIds() {
    const out = [];
    const g = await this.dir("groups");
    for await (const [n, e] of g.entries()) if (e.kind === "directory") out.push(n);
    return out.sort();
  }
  /** A file of the drive opened to edit (its marker written): who is the registered name that goes in the marker and every revision. */
  async open(path, name, who, { readOnly = false } = {}) {
    return openFile({ SQL: this.SQL, dir: await this.dir(path), name, who, session: this.session, profile: this.profile, journal: this.journal, locks: this.locks, now: this.now, readOnly });
  }
  async openGroup(gid, who, o = {}) { return this.open(`groups/${gid}`, `${gid}.group.tndb`, who, o); }
  async openNode(gid, nid, who, o = {}) { return this.open(`groups/${gid}/nodes`, `${nid}.node.tndb`, who, o); }
  /** Every group of the drive, read (nothing is locked or changed). */
  async groups() {
    const out = [];
    for (const id of await this.groupIds()) {
      try {
        const f = await (await (await this.dir(`groups/${id}`)).getFileHandle(`${id}.group.tndb`)).getFile();
        const db = new this.SQL.Database(new Uint8Array(await f.arrayBuffer()));
        try { out.push(readGroup(db)); } finally { db.close(); }
      } catch (e) { /* a folder that holds no group file is not a group */ }
    }
    return out;
  }
  /** Who has a file open, from its marker beside it, or null. */
  async holder(path, name) {
    try {
      const f = await (await (await this.dir(path)).getFileHandle(name + MARKER_SUFFIX)).getFile();
      return JSON.parse(await f.text());
    } catch (e) { return null; }
  }
}

/** A file opened for writing, or refused by name when someone else holds it. */
export async function openToWrite(drive, path, name, who) {
  const s = await drive.open(path, name, who);
  if (s.readOnly) { const why = s.readOnlyWhy; await s.close(); throw new FileRefused(`${path}/${name} is ${why}; a second writer is stopped, nothing was changed`, "held"); }
  return s;
}

/** Every file or none: each is checked and prepared first; then written one after the other, read back; if one fails, the ones
 *  already written are put back as they were. summaries[i] is session i's revision summary. */
export async function writeAll(sessions, summaries = []) {
  const prepared = [];
  try { for (const [i, s] of sessions.entries()) prepared.push([s, await s.prepare(summaries[i] || null)]); }
  catch (e) { for (const [s, p] of prepared) s.unprepare(p); throw e; }
  const before = [];
  for (const [s] of prepared) before.push(new Uint8Array(await (await s.fh.getFile()).arrayBuffer()));
  const done = [];
  try { for (const [s, p] of prepared) { await s.commit(p); done.push(s); } }
  catch (e) {
    const stuck = [];
    for (const [i, [s, p]] of prepared.entries()) {
      if (done.includes(s)) { try { await s._write(s.fh, before[i]); } catch (err) { stuck.push(s.name); } } else s.unprepare(p);
    }
    throw new FileRefused(`${e.message.split("\n")[0]}\nNone of the ${prepared.length} file(s) was changed${stuck.length ? `, except that ${stuck.join(", ")} could not be put back` : ""}.`, e.code || "write");
  }
}

const now = (drive) => drive.now().toISOString();
const GROUP_FILE = (id) => `groups/${id}/${id}.group.tndb`;

// ------------------------------------------------------------------ W1: a group's frame and mounts

const sameMount = (a, b) => a.via === b.via && Number(a.contract_version) === Number(b.contract_version);

/** What a frame change does, before it is made: [{ level: "block" | "warn" | "info", text }]; a "block" stops it.
 *  g: the group as it is; after: { frame, mounts }; groups: every group of the drive (read); design: the open design (see.js) or null. */
export function frameImpact(g, after, groups, design) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const fr = g.frame, to = after.frame;
  const changed = [];
  for (const [k, label] of [["parent", "mounts under group"], ["base", "based on"], ["engineer", "subsystem engineer"], ["deputy", "deputy"]]) {
    if (fr[k] !== to[k]) changed.push(`${label}: ${fr[k] || "none"} to ${to[k] || "none"}`);
  }
  if (fr.checker !== to.checker) changed.push(`its nodes ${to.checker ? "need" : "no longer need"} a checker's signature`);
  const added = after.mounts.filter((m) => !g.mounts.some((x) => x.on_block === m.on_block));
  const removed = g.mounts.filter((x) => !after.mounts.some((m) => m.on_block === x.on_block));
  const altered = after.mounts.filter((m) => g.mounts.some((x) => x.on_block === m.on_block && !sameMount(x, m)));
  if (!changed.length && !added.length && !removed.length && !altered.length) add("block", "Nothing is changed: the frame and the mounts are as they are.");
  for (const c of changed) add("warn", `${g.id}: ${c}.`);
  // the people named must be registered here: a name no key stands behind is not a person the application can check
  for (const [k, label] of [["engineer", "subsystem engineer"], ["deputy", "deputy"]]) {
    if (to[k] && fr[k] !== to[k] && !g.keys.some((x) => x.name === to[k])) add("block", `${to[k]} is not registered in ${g.id}: register their key first, then name them as ${label}.`);
  }
  if (to.engineer !== fr.engineer && !to.engineer) add("block", `${g.id} needs a subsystem engineer: name one.`);
  // the group it mounts under: a group of the drive, not itself, and no loop
  if (to.parent !== fr.parent && to.parent) {
    const by = new Map(groups.map((x) => [x.id, x.id === g.id ? to.parent : x.frame.parent]));
    if (!groups.some((x) => x.id === to.parent)) add("block", `${to.parent} is not a group of this drive.`);
    else if (to.parent === g.id) add("block", `${g.id} cannot mount under itself.`);
    else { let at = to.parent; const seen = new Set(); while (at && !seen.has(at)) { seen.add(at); at = by.get(at); if (at === g.id) { add("block", `${to.parent} already sits under ${g.id}: that would make a loop in the tree.`); break; } } }
  }
  if (!fr.checker && to.checker) {
    const waiting = g.nodes.filter((n) => n.state !== "archived").length;
    add("warn", `${waiting} node(s) of ${g.id} will wait for a checker's signature as well as their node engineer's.${g.keys.some((k) => k.role === CHECKER_ROLE) ? "" : ` No checker is registered in ${g.id} yet.`}`);
  }
  // each mount, as it is added or changed: its block is a block of the design, of another group, and the contract is a version
  const bad = new Set();
  for (const m of [...added, ...altered]) {
    const where = added.includes(m) ? "new mount" : "mount";
    if (!m.on_block) { add("block", `A ${where} needs the block it mounts on.`); bad.add(m); continue; }
    if (!String(m.via).trim()) { add("block", `The ${where} on ${m.on_block} needs its contract: say, in words, what passes through it (via).`); bad.add(m); }
    if (!Number.isInteger(Number(m.contract_version)) || Number(m.contract_version) < 1) { add("block", `The ${where} on ${m.on_block} needs a contract version, a whole number from 1.`); bad.add(m); }
    if (added.includes(m)) {
      const n = design && design.nodes.get(m.on_block);
      if (!design) add("block", `Open today's design first: ${m.on_block} is checked against its blocks.`);
      else if (!n) add("block", `${m.on_block} is no block of today's design: a group mounts on a block that exists.`);
      else if (n.group === g.id) add("block", `${m.on_block} is a block of ${g.id} itself: a mount is where two groups meet.`);
      else add("info", `Mounts on ${m.on_block} (${n.label}), a block of ${n.group}: the contract between ${g.id} and ${n.group} starts at version ${m.contract_version}.`);
      const sharing = groups.filter((x) => x.id !== g.id && x.mounts.some((y) => y.on_block === m.on_block)).map((x) => x.id);
      if (sharing.length) add("warn", `${sharing.join(", ")} also mount${sharing.length === 1 ? "s" : ""} on ${m.on_block}.`);
    } else add("warn", `The mount on ${m.on_block} changes its contract (${g.mounts.find((x) => x.on_block === m.on_block).contract_version} to ${m.contract_version}): the groups on the other side are asked to acknowledge it.`);
  }
  const dup = after.mounts.map((m) => m.on_block).filter((b, i, a) => a.indexOf(b) !== i);
  for (const b of new Set(dup)) add("block", `${b} is mounted twice.`);
  for (const x of removed) {
    const under = design ? [...design.nodes.values()].filter((n) => n.group === g.id && n.parent === x.on_block).map((n) => n.id) : [];
    if (under.length) add("block", `${under.length} node(s) of ${g.id} still sit under ${x.on_block} (${under.slice(0, 3).join(", ")}${under.length > 3 ? ", …" : ""}): they have no other place in the tree, so the mount stays.`);
    else add("warn", `The mount on ${x.on_block} is taken away: nothing of ${g.id} sits under it in today's design.`);
  }
  if (!out.some((i) => i.level === "block")) {
    add("info", `Writes ${GROUP_FILE(g.id)} (one new revision) and nothing else. Today's design is built from sealed releases: this frame shows in it from ${g.id}'s next release.`);
  }
  return out;
}

/** Make a frame change: the group file, one revision, or nothing. who: the person's registered name. */
export async function applyFrame(drive, gid, after, who) {
  const s = await openToWrite(drive, `groups/${gid}`, `${gid}.group.tndb`, who);
  try {
    const before = readGroup(s.db);
    const bits = [];
    for (const [k, label] of [["parent", "mounts under"], ["base", "based on"], ["engineer", "subsystem engineer"], ["deputy", "deputy"]]) if (before.frame[k] !== after.frame[k]) bits.push(`${label} ${after.frame[k] || "none"}`);
    if (before.frame.checker !== after.frame.checker) bits.push(after.frame.checker ? "checker required" : "checker not required");
    for (const m of after.mounts) if (!before.mounts.some((x) => x.on_block === m.on_block)) bits.push(`mount on ${m.on_block}`);
    for (const x of before.mounts) if (!after.mounts.some((m) => m.on_block === x.on_block)) bits.push(`mount on ${x.on_block} removed`);
    await s.change("set the frame", (db) => {
      const nul = (v) => (v === "" || v === undefined ? null : v);
      db.run("DELETE FROM group_frame");
      db.run("INSERT INTO group_frame VALUES (?, ?, ?, ?, ?, ?)", [gid, nul(after.frame.parent), nul(after.frame.base), nul(after.frame.engineer), nul(after.frame.deputy), after.frame.checker ? 1 : 0]);
      db.run("DELETE FROM mount");
      for (const m of after.mounts) db.run("INSERT INTO mount VALUES (?, ?, ?)", [m.on_block, m.via, Number(m.contract_version)]);
    });
    await writeAll([s], [`frame: ${bits.join("; ") || "unchanged"}`]);
  } finally { await s.close(); }
}

// ------------------------------------------------------------------ W2: a group started

/** What starting a group does. spec: { id, label, leadTeam, parent, base, mounts: [{ on_block, via, contract_version }] }. */
export function startImpact(spec, who, groups, design) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  if (!GROUP_ID.test(spec.id)) add("block", "The group's id is lower-case letters, digits and _, starting with a letter (at least two characters): fdir, power_2.");
  else if (RESERVED.has(spec.id) || groups.some((x) => x.id === spec.id) || (design && design.nodes.has(spec.id))) add("block", `${spec.id} is taken: a group, a folder of the drive or a block of today's design already has that name.`);
  if (!String(spec.label).trim()) add("block", "The group needs a name people read (its label).");
  if (!spec.parent) add("block", "Say which group it mounts under.");
  else if (!groups.some((x) => x.id === spec.parent)) add("block", `${spec.parent} is not a group of this drive.`);
  if (!spec.mounts.length) add("block", "A group starts with its mount: say which block of today's design it mounts on, then start it.");
  for (const m of spec.mounts) {
    const n = design && design.nodes.get(m.on_block);
    if (!design) add("block", "Open today's design first: the mount is checked against its blocks.");
    else if (!n) add("block", `${m.on_block || "The mount"} is no block of today's design: a group mounts on a block that exists.`);
    else add("info", `Mounts on ${m.on_block} (${n.label}), a block of ${n.group}: the contract starts at version ${m.contract_version}.`);
    if (!String(m.via).trim()) add("block", `The mount on ${m.on_block || "its block"} needs its contract: say, in words, what passes through it (via).`);
    if (!Number.isInteger(Number(m.contract_version)) || Number(m.contract_version) < 1) add("block", "The contract version is a whole number from 1.");
  }
  if (!who) add("block", "Open your key: the group's first subsystem engineer is whoever starts it.");
  else if (!groups.some((g) => ownerCheck(g, who).ok)) add("block", `${who.name}'s key is not registered as a subsystem engineer or system engineer in any group of this drive: a group is started by one of them.`);
  if (!out.some((i) => i.level === "block")) {
    add("info", `${who.name} becomes ${spec.id}'s subsystem engineer, with their key registered in it; the node engineers' keys are registered next, by them.`);
    add("info", `Writes groups/${spec.id}/${spec.id}.group.tndb, and the folders groups/${spec.id}/nodes and groups/${spec.id}/releases (each with a note of what goes in it); nothing else. Its nodes are broken down and issued next.`);
  }
  return out;
}

const NOTES = {
  nodes: "This group's node files go here, one per node: <node>.node.tndb. Each is written by the node engineer the group file names.",
  releases: "This group's sealed releases go here: <group>-<version>.tnrel, written by sealing, never changed after.",
};

/** Start a group: its folder, its group file written as the format asks, every file or none. Returns the group's id. */
export async function startGroup(drive, who, spec) {
  const at = now(drive), id = spec.id;
  const bytes = newFileBytes(drive.SQL, "group", id, (db) => {
    const nul = (v) => (v === "" || v === undefined ? null : v);
    db.run("INSERT INTO group_info VALUES (?, ?, ?, ?)", [id, spec.label, nul(spec.leadTeam), null]);
    db.run("INSERT INTO group_frame VALUES (?, ?, ?, ?, ?, ?)", [id, spec.parent, nul(spec.base), who.name, null, 0]);
    for (const m of spec.mounts) db.run("INSERT INTO mount VALUES (?, ?, ?)", [m.on_block, m.via, Number(m.contract_version)]);
    db.run("INSERT INTO member_key VALUES (?, ?, ?, ?, ?, ?, ?)", [who.name, "subsystem engineer", who.public_key, who.fingerprint, null, at, who.name]);
    db.run("INSERT INTO revision VALUES (1, ?, ?, ?)", [at, who.name, `started: mounts under ${spec.parent}`]);
  }, { writtenBy: "TRI-NETRA" });
  const c = checkBytes(drive.SQL, bytes, { name: `${id}.group.tndb`, expectKind: "group" });
  if (c.db) c.db.close();
  if (c.problems.length) throw new FileRefused(c.problems.join("\n"), "format");
  const groups = await drive.dir("groups");
  try {
    await groups.getDirectoryHandle(id);
    throw new FileRefused(`groups/${id} exists: nothing was started`, "exists");
  } catch (e) { if (e instanceof FileRefused) throw e; }
  try {
    const g = await groups.getDirectoryHandle(id, { create: true });
    for (const sub of ["nodes", "releases"]) await put(await g.getDirectoryHandle(sub, { create: true }), "NOTE.txt", new TextEncoder().encode(NOTES[sub] + "\n"));
    await put(g, `${id}.group.tndb`, bytes);
  } catch (e) {
    await groups.removeEntry(id, { recursive: true }).catch(() => {});
    throw new FileRefused(`${e.message.split("\n")[0]}\nNothing was started: groups/${id} is not left behind.`, e.code || "write");
  }
  return id;
}

async function put(dir, name, bytes) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable({ keepExistingData: false });
  try { await w.write(bytes); } catch (e) { await w.abort().catch(() => {}); throw e; }
  await w.close();
}

// ------------------------------------------------------------------ W2: a node given to an engineer

/** What giving a node to an engineer does. g: the group; nid; author: a registered name; nodeSigned: how many signatures the node file holds. */
export function assignImpact(g, nid, author, nodeSigned) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  if (!g.nodes.some((n) => n.id === nid)) add("block", `${nid} is not a node of ${g.id}.`);
  const who = g.keys.find((k) => k.name === author);
  if (!author) add("block", "Choose the node engineer.");
  else if (!who) add("block", `${author} is not registered in ${g.id}: register their key first.`);
  else if (![WRITER_ROLE, CHECKER_ROLE].includes(who.role)) add("block", `${author} is registered in ${g.id} as ${who.role}, not as a node engineer.`);
  const was = g.assigned.get(nid);
  if (was === author && author) add("block", `${nid} is already ${author}'s.`);
  if (nodeSigned > 0) add("block", `${nid} carries ${nodeSigned} signature(s): giving it to someone else would stand them on content they did not write. A signed node is changed by a new revision of its engineer.`);
  if (!out.some((i) => i.level === "block")) {
    if (was) add("warn", `${nid} was ${was}'s; from now only ${author} writes it.`);
    else add("info", `${nid} has no engineer yet; from now only ${author} writes it.`);
    add("info", `Writes ${GROUP_FILE(g.id)} (who writes ${nid}) and groups/${g.id}/nodes/${nid}.node.tndb (its author), each with a revision, or neither.`);
  }
  return out;
}

/** Give a node to an engineer: the group file and the node file, together or not at all. */
export async function assignNode(drive, gid, nid, author, who) {
  const gs = await openToWrite(drive, `groups/${gid}`, `${gid}.group.tndb`, who);
  let ns = null;
  try {
    ns = await openToWrite(drive, `groups/${gid}/nodes`, `${nid}.node.tndb`, who);
    const at = now(drive);
    await gs.change(`${nid} to ${author}`, (db) => { db.run("DELETE FROM member_node WHERE node = ?", [nid]); db.run("INSERT INTO member_node VALUES (?, ?, ?)", [nid, author, at]); });
    await ns.change(`issued to ${author}`, (db) => db.run("UPDATE node SET author = ?", [author]));
    await writeAll([gs, ns], [`${nid} given to ${author}`, `issued to ${author}`]);
  } finally { if (ns) await ns.close(); await gs.close(); }
}

// ------------------------------------------------------------------ W3: a node written and signed

/** Who writes a node: the one its group file names (else the one its node file names); null when nobody is named. */
export function nodeWriter(g, nid, nodeAuthor) { return g.assigned.get(nid) || text(nodeAuthor) || null; }

/** Whether this key may write this node: it is registered in the group under the name that writes the node. */
export function writeCheck(g, nid, nodeAuthor, who) {
  const w = nodeWriter(g, nid, nodeAuthor);
  const e = entryOf(g, who);
  if (!w) return { ok: false, why: `${nid} has no node engineer yet: ${g.frame.engineer || "the group's subsystem engineer"} gives it to one (System, Give a node to an engineer).` };
  if (!e) return { ok: false, why: `${who.name}'s key is not registered in ${g.id}; ${nid} is written by ${w}.`, writer: w };
  if (e.name !== w && e.deputyOf === w) {                 // W16: someone is away, and their deputy writes and signs for them, as them in role
    const p = g.keys.find((k) => k.name === w);
    return { ok: true, name: e.name, role: p ? p.role : e.role, writer: w, deputy: w };
  }
  if (e.name !== w) return { ok: false, why: `${nid} is written by ${w}; ${e.name} is registered in ${g.id} but is not its node engineer${e.deputyOf ? ` (nor ${w}'s deputy: ${e.name} is ${e.deputyOf}'s)` : ""}. One writer to a file.`, writer: w };
  return { ok: true, name: e.name, role: e.role, writer: w };
}

/** The signatures a node file holds, each checked through the registry: [{ n, signer, role, at, statement, revision, ok, problem }]. */
export async function signaturesOf(session, g, list = null) {
  const now_ = await contentHash(session.db, "node");
  const reg = registryOf(g);
  const out = [];
  for (const [n, role, signer, fp, revision, hash, at, statement, signature] of session.query("SELECT n, role, signer, key_fingerprint, revision, content_hash, at, statement, signature FROM key_signature ORDER BY n")) {
    const st = { role, signer, revision, content_hash: hash, at, statement };
    let problem = null;
    try {
      // 3.0.0 (D4): a design reviewer signs a node an accepted proposal changed; that signature checks against the reviewers list
      if (role === DESIGN_REVIEWER) {
        if (!list) throw new KeyError(`${signer} signed as a design reviewer; the reviewers list is not read here`);
        await checkReviewerSeal(list.verdicts, st, signature, fp);
      } else await checkChain(reg, st, signature, fp);
      if (hash !== now_) problem = `${signer} signed revision ${revision}; the node has changed since`;
    } catch (e) { problem = e instanceof KeyError ? e.message : String(e.message || e); }
    out.push({ n, signer, role, at, statement, revision, ok: !problem, problem });
  }
  return out;
}

/** The problems a signature waits on: [] when the node may be signed. */
export function signBlockers(session, g, who, ctx = {}) {
  const out = [];
  const entry = entryOf(g, who);
  if (!entry) out.push(`${who.name}'s key is not registered in ${g.id}.`);
  if (session.readOnly) out.push(`${session.name} is read-only here: ${session.readOnlyWhy}.`);
  if (session.dirty) out.push("There are changes not saved yet: save first, a signature stands behind a saved revision.");
  const open = session.query("SELECT about FROM change_request WHERE state = 'open' AND about LIKE 'contract:%'");
  if (open.length) out.push(`The contract of ${open.map((r) => r[0].replace(/^contract:/, "")).join(", ")} changed and is not acknowledged: acknowledge it first (Contract changes, above).`);
  const bad = check(readDoc(session), ctx).filter((p) => p.level === "!");
  if (bad.length) out.push(`${bad.length} check(s) still fail (${bad.slice(0, 3).map((p) => p.code).join(", ")}${bad.length > 3 ? ", …" : ""}): a node is signed when its checks pass.`);
  return out;
}

/** Sign what the saved node holds, as the role the group registered this key for: one row in key_signature, one revision. */
export async function signNode(drive, session, g, who, statement, ctx = {}) {
  const blockers = signBlockers(session, g, who, ctx);
  if (blockers.length) throw new FileRefused(`Not signed: ${blockers.join(" ")}`, "blocked");
  const e = entryOf(g, who);
  const writer = session.query("SELECT author FROM node")[0][0];
  const nid = session.query("SELECT id FROM node")[0][0];
  const w = writeCheck(g, nid, writer, who);
  if (!(w.ok || (e.role === CHECKER_ROLE && g.frame.checker))) throw new FileRefused(`Not signed: ${w.why}`, "blocked");
  if (e.role === CHECKER_ROLE && e.name === w.writer) throw new FileRefused(`Not signed: ${e.name} writes ${nid}; its checker is someone else.`, "blocked");
  const revision = session.query("SELECT coalesce(max(n), 0) FROM revision")[0][0];
  const st = { role: w.ok && w.deputy ? w.role : e.role, signer: e.name, revision, content_hash: await contentHash(session.db, "node"), at: now(drive), statement: String(statement || "the day's work").trim() || "the day's work" };
  const signature = await sign(who.key, st);
  await session.change(`signed: ${st.statement}`, (db) => {
    const n = db.exec("SELECT coalesce(max(n), 0) + 1 FROM key_signature")[0].values[0][0];
    db.run("INSERT INTO key_signature VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [n, st.role, st.signer, who.fingerprint, st.revision, st.content_hash, st.at, st.statement, signature]);
  });
  await writeAll([session], [`signed by ${e.name} as ${st.role}${w.ok && w.deputy ? ` (the deputy of ${w.deputy})` : ""}: ${st.statement}`]);
  return st;
}

/** Whether a group asks for a checker, and whether the node has the checker's signature yet. */
export function checkerState(g, signatures) {
  if (!g.frame.checker) return { asked: false, done: true };
  const done = signatures.some((s) => s.ok && s.role === CHECKER_ROLE);
  return { asked: true, done };
}
