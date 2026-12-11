// integrate_edit.js -- the integration stage on the 2.0 drive (docs/S8_INVENTORY.md S8.12; docs/OPERATING_2_0.md section 11, W6, W7, W11 and
// W16), the logic without the screens (design/js/integrate_work.js shows it):
//
//   W16  a release refused     todayOf                         which release of each group today's design holds; a newer one refused is marked
//   W6   the red marks         redMarks                        each refused release that today's design stands in for, and each refusal the
//                                                              design names, traced to its cause and its owner, with the issues raised on it
//   W11  an issue              issuesOf / raiseImpact / raiseIssue   issues/<n>-<group>.tnissue, written once, signed by who raised it
//                              assignImpact / assignIssue      the addressed group's file (a comment about issue:<id>, one revision)
//                                                              resolved by the release whose notes name it; closed when today's design holds
//                                                              that release and the mark is no longer red (derived: the issue file never changes)
//   W7   values that move      previewsOf / answersOf          every release that moves a value a node of another group reads, and the answers
//                              answerImpact / answer           integration/<g>-<v>.<answering group>.tnanswer, fine or object, because…, signed
//                              decideImpact / answer           integration/<g>-<v>.systems.tnanswer: the system engineer's decision on an objection
//
// A file it makes (an issue, an answer) is made whole, checked as its format asks, signed with the key of the person who makes it (the
// signature's content hash is the file's own, design/js/tncontent.js), and written once: one that is there already is refused by name and
// never replaced. tests/test_pages.py (IntegrateBrowser) holds what it writes to tndb check and tndb verify-signature.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { FileRefused, checkBytes, newFileBytes } from "./tnfile.js";
import { contentHash } from "./tncontent.js";
import { sign, checkChain, KeyError } from "./tnkeys.js";
import { openToWrite, writeAll, entryOf, ownerCheck, registryOf, WRITER_ROLE, CHECKER_ROLE } from "./drive_edit.js";
import { look, releasesOf, releaseProblems, versionKey } from "./seal_edit.js";

const text = (v) => (v === null || v === undefined ? "" : String(v));
const now = (drive) => drive.now().toISOString();
const newer = (a, b) => { const x = versionKey(a), y = versionKey(b); return x[0] !== y[0] ? x[0] > y[0] : x[1] > y[1]; };
const showNum = (v) => (v === null || v === undefined ? "none stated" : String(v));
export const SYSTEMS = "systems";                          // the answering group of the system engineer's decision
export const VERDICTS = ["fine", "object"];
export const DECISIONS = ["ask next version", "allocation changed", "release anyway"];

// ------------------------------------------------------------------ files made whole, signed, written once

async function folderFiles(drive, path, re) {
  const out = [];
  let d;
  try { d = await drive.dir(path); } catch (e) { return out; }
  for await (const [n, e] of d.entries()) if (e.kind === "file" && re.test(n)) out.push(n);
  return out.sort();
}

/** A file of the given kind, filled, then signed by who as role: its bytes, checked as the format asks. */
async function signedBytes(drive, kind, id, fill, who, role, statement) {
  const first = newFileBytes(drive.SQL, kind, id, fill, { writtenBy: "TRI-NETRA" });
  const db = new drive.SQL.Database(first);
  try {
    const st = { role, signer: who.name, revision: 0, content_hash: await contentHash(db, kind), at: now(drive), statement };
    const signature = await sign(who.key, st);
    db.run("INSERT INTO key_signature VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)", [st.role, st.signer, who.fingerprint, st.revision, st.content_hash, st.at, st.statement, signature]);
    const bytes = db.export();
    const c = checkBytes(drive.SQL, bytes, { name: id, expectKind: kind });
    if (c.db) c.db.close();
    if (c.problems.length) throw new FileRefused(c.problems.join("\n"), "format");
    return bytes;
  } finally { db.close(); }
}

/** Write a new file into a folder of the drive, never over one that is there. */
async function putNew(drive, path, name, bytes) {
  const dir = await drive.dir(path, true);
  try { await dir.getFileHandle(name); throw new FileRefused(`${path}/${name} is there already: a file made here is written once and never replaced; nothing was written`, "exists"); }
  catch (e) { if (e instanceof FileRefused) throw e; }
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable({ keepExistingData: false });
  try { await w.write(bytes); } catch (e) { await w.abort().catch(() => {}); throw e; }
  await w.close();
  const back = new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer());
  if (back.length !== bytes.length || back.some((b, i) => b !== bytes[i])) throw new FileRefused(`${path}/${name} did not read back as written`, "write");
}

/** The one signature of a made file, checked through a group's registry: { ok, verdict }. */
async function holds(l, kind, g) {
  const s = l.query("SELECT role, signer, key_fingerprint, revision, content_hash, at, statement, signature FROM key_signature ORDER BY n");
  if (!s.length) return { ok: false, verdict: "not signed" };
  const [role, signer, fp, revision, hash, at, statement, signature] = s.at(-1);
  if (!g) return { ok: false, verdict: `signed by ${signer}, whose group is not on this drive` };
  try {
    await checkChain(registryOf(g), { role, signer, revision, content_hash: hash, at, statement }, signature, fp);
    if (hash !== await contentHash(l.db, kind)) throw new KeyError(`${signer} signed it; it has changed since`);
    return { ok: true, verdict: `signature holds: ${signer} (${role})` };
  } catch (e) { return { ok: false, verdict: `signature does not hold: ${e.message}` }; }
}

/** Where a key is registered: the group asked for first, else the first group of the drive that registers it. { g, entry } or null. */
function registeredIn(groups, who, first) {
  const order = [...groups.filter((g) => g.id === first), ...groups.filter((g) => g.id !== first)];
  for (const g of order) { const e = entryOf(g, who); if (e) return { g, entry: e }; }
  return null;
}

// ------------------------------------------------------------------ W16: which release today's design holds

/** Each release of the drive (seenReleases' rows), with what today's design does with it: { today: "in" | "refused" | "superseded" | "newer" | "older", text }. */
export function todayOf(rows, design) {
  const used = (design && design.releasesUsed) || {};
  const soundNewest = new Map();
  for (const r of rows) if (!r.rules.length && (!soundNewest.has(r.group) || newer(r.version, soundNewest.get(r.group)))) soundNewest.set(r.group, r.version);
  return rows.map((r) => {
    const holds_ = used[r.group];
    let today, t;
    if (r.rules.length) {
      const sound = soundNewest.get(r.group);
      if (sound && newer(sound, r.version)) { today = "superseded"; t = `refused; ${r.group} ${sound} is sealed after it`; }
      else { today = "refused"; t = `refused: ${holds_ ? `today's design keeps ${r.group} ${holds_}` : `today's design holds no release of ${r.group}`} until the next one passes`; }
    } else if (holds_ === r.version) { today = "in"; t = "in today's design"; }
    else if (holds_ && newer(r.version, holds_)) { today = "newer"; t = `newer than today's design (${r.group} ${holds_}): it joins when today's design is rebuilt`; }
    else { today = "older"; t = holds_ ? `today's design holds ${r.group} ${holds_}` : "not in today's design"; }
    return { ...r, today, todayText: t };
  });
}

// ------------------------------------------------------------------ W6: the red marks

/** The red marks a person can act on: [{ what, group, node, cause, owner, evidence }]. rows: seenReleases' rows; design: the open design. */
export function redMarks(rows, groups, design) {
  const out = [];
  const ownerOf = (gid) => { const g = groups.find((x) => x.id === gid); return g && g.frame.engineer ? `${g.frame.engineer} (${gid}'s subsystem engineer)` : `${gid}'s subsystem engineer, not named`; };
  for (const r of todayOf(rows, design)) {
    if (r.today !== "refused") continue;
    const what = `groups/${r.group}/releases/${r.group}-${r.version}.tnrel`;
    out.push({ what, group: r.group, node: "", cause: r.rules[0], owner: ownerOf(r.group), evidence: `${what}: ${r.rules.join("; ")}. ${r.todayText}.` });
  }
  const named = new Set(out.map((m) => `${m.group}-`));
  for (const x of (design && design.refused) || []) {
    const t = typeof x === "string" ? x : JSON.stringify(x);
    const rel = /^([a-z][a-z0-9_]*)-\d+\.\d+\.tnrel/.exec(t);
    if (rel && named.has(`${rel[1]}-`)) continue;          // already traced from the drive
    if (/no sealed release yet/.test(t)) continue;           // a group not yet released is not a fault
    const gid = rel ? rel[1] : "";
    out.push({ what: t.split(":")[0], group: gid, node: "", cause: t, owner: gid ? ownerOf(gid) : "the system engineer (today's design)", evidence: t });
  }
  return out;
}

// ------------------------------------------------------------------ W11: issues

const ISSUE_FILE = /^(\d+)-([a-z][a-z0-9_]*)\.tnissue$/;

/** Every issue of the drive, read as it is, with its derived state:
 *  [{ id, n, file, group, node, at, by, title, body, evidence, addressedTo, assigned, resolvedBy, closed, state, ok, verdict }]. */
export async function issuesOf(drive, groups, design, marks = null, rows = null) {
  const out = [];
  const notes = new Map();                                   // group -> [{ version, issues: [id], sound }]
  for (const name of await folderFiles(drive, "issues", ISSUE_FILE)) {
    const l = await look(drive, "issues", name);
    if (!l) continue;
    try {
      const r = l.query("SELECT id, group_id, node, at, by, title, body, evidence, addressed_to, state FROM issue")[0];
      if (!r) continue;
      const [id, gid, node, at, by, title, body, evidence, addressedTo] = r.map(text);
      const g = groups.find((x) => x.id === gid);
      const signer = text(l.query("SELECT signer FROM key_signature ORDER BY n")[0]?.[0]);
      const reg = groups.find((x) => x.id === gid && x.keys.some((k) => k.name === signer)) || groups.find((x) => x.keys.some((k) => k.name === signer));
      const sig = await holds(l, "issue", reg);
      out.push({ id, n: Number(ISSUE_FILE.exec(name)[1]), file: `issues/${name}`, group: gid, node, at, by, title, body, evidence, addressedTo, ...sig, assigned: g ? g.issueNotes.get(id) || "" : "" });
    } finally { l.close(); }
  }
  for (const i of out) {
    if (!notes.has(i.group)) notes.set(i.group, await releaseNotes(drive, i.group));
    const by = notes.get(i.group).find((r) => r.sound && r.issues.includes(i.id));
    i.resolvedBy = by ? by.version : "";
    const used = design && design.releasesUsed ? design.releasesUsed[i.group] : "";
    const stillRed = (marks || []).some((m) => i.evidence.includes(m.what));
    i.closed = !!(by && used && !newer(by.version, used) && !stillRed);
    i.state = i.closed ? `closed by ${i.group} ${by.version}`
      : by ? `resolved by ${i.group} ${by.version}; closes when today's design holds ${i.group} ${by.version}${stillRed ? " and the mark is no longer red" : ""}`
        : "open";
  }
  return out.sort((a, b) => a.n - b.n);
}

/** What each release of a group says it resolves: [{ version, issues, sound }] oldest first. */
async function releaseNotes(drive, gid) {
  const out = [];
  for (const r of await releasesOf(drive, gid)) {
    const l = await look(drive, `groups/${gid}/releases`, r.name);
    if (!l) continue;
    try {
      let notes = {};
      try { notes = JSON.parse(l.query("SELECT statement FROM signature WHERE role = 'sealed'").at(-1)[0]).notes || {}; } catch (e) { notes = {}; }
      out.push({ version: r.version, issues: text(notes.issues).split(/[\s,;]+/).filter(Boolean), sound: !(await releaseProblems(l.db, r.name)).length });
    } finally { l.close(); }
  }
  return out;
}

/** What raising an issue does: [{ level, text }]. form: { group, node, title, body, evidence }. */
export function raiseImpact(form, groups, who, issues) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const g = groups.find((x) => x.id === form.group);
  if (!form.group) add("block", "Say which group the issue is addressed to.");
  else if (!g) add("block", `${form.group} is not a group of this drive.`);
  if (g && text(form.node).trim() && !g.nodes.some((n) => n.id === text(form.node).trim())) add("block", `${text(form.node).trim()} is not a node of ${g.id}: leave it empty when the issue is the group's.`);
  if (!text(form.title).trim()) add("block", "Give the issue a title: one line that says what is wrong.");
  if (!text(form.body).trim()) add("block", "Say what is wrong, and what would show it is put right.");
  if (!text(form.evidence).trim()) add("block", "Give the evidence: the red mark, the file, the check that failed.");
  const at = registeredIn(groups, who, form.group);
  if (!at) add("block", `${who.name}'s key is not registered in any group of this drive: an issue is signed, and a signature is checked through a group's registry.`);
  if (!out.some((i) => i.level === "block")) {
    const n = nextIssue(issues);
    add("info", `Addressed to ${g.frame.engineer || "its subsystem engineer (not named)"}, ${g.id}'s subsystem engineer${text(form.node).trim() ? `, about ${text(form.node).trim()}` : ""}: they see it in My work and assign it.`);
    add("info", `Writes issues/${n}-${g.id}.tnissue, signed with your key as ${at.entry.role} of ${at.g.id}, and nothing else. It is resolved by a release of ${g.id} whose notes name ${n}-${g.id}.`);
  }
  return out;
}
const nextIssue = (issues) => (issues.length ? Math.max(...issues.map((i) => i.n)) + 1 : 1);

/** Raise an issue: issues/<n>-<group>.tnissue, written once, signed. Returns its id. */
export async function raiseIssue(drive, who, form, groups, issues) {
  const items = raiseImpact(form, groups, who, issues);
  const stop = items.filter((i) => i.level === "block");
  if (stop.length) throw new FileRefused(`Not raised: ${stop.map((i) => i.text).join(" ")}`, "blocked");
  const g = groups.find((x) => x.id === form.group);
  const at = registeredIn(groups, who, form.group);
  const id = `${nextIssue(issues)}-${g.id}`;
  const when = now(drive);
  const bytes = await signedBytes(drive, "issue", id, (db) => {
    db.run("INSERT INTO issue VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', NULL)",
      [id, g.id, text(form.node).trim() || null, when, at.entry.name, text(form.title).trim(), text(form.body).trim(), text(form.evidence).trim(), g.frame.engineer || null]);
  }, { ...who, name: at.entry.name }, at.entry.role, `raised: ${text(form.title).trim()}`);
  await putNew(drive, "issues", `${id}.tnissue`, bytes);
  return id;
}

/** What assigning an issue does. issue: issuesOf's row; name: a registered name of the issue's group. */
export function assignImpact(issue, name, groups, who) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const g = groups.find((x) => x.id === issue.group);
  if (!g) { add("block", `${issue.group} is not a group of this drive.`); return out; }
  const owner = ownerCheck(g, who);
  if (!owner.ok) add("block", `${owner.why}; an issue addressed to ${g.id} is assigned by its subsystem engineer.`);
  const k = g.keys.find((x) => x.name === name);
  if (!name) add("block", "Choose whom to assign it to.");
  else if (!k) add("block", `${name} is not registered in ${g.id}.`);
  if (issue.assigned === `assigned to ${name}`) add("block", `${issue.id} is already assigned to ${name}.`);
  if (issue.closed) add("block", `${issue.id} is closed.`);
  if (!out.some((i) => i.level === "block")) add("info", `Writes groups/${g.id}/${g.id}.group.tndb (who works on ${issue.id}), with a revision; the issue file is not changed.`);
  return out;
}

/** Assign an issue: a comment about issue:<id> in the addressed group's file, one revision. */
export async function assignIssue(drive, issue, name, groups, who) {
  const stop = assignImpact(issue, name, groups, who).filter((i) => i.level === "block");
  if (stop.length) throw new FileRefused(`Not assigned: ${stop.map((i) => i.text).join(" ")}`, "blocked");
  const g = groups.find((x) => x.id === issue.group);
  const me = entryOf(g, who).name;
  const s = await openToWrite(drive, `groups/${g.id}`, `${g.id}.group.tndb`, me);
  try {
    const at = now(drive);
    const summary = `issue ${issue.id} assigned to ${name}`;
    await s.change(summary, (db) => {
      const n = db.exec("SELECT count(*) + 1 FROM comment WHERE about = ?", [`issue:${issue.id}`])[0].values[0][0];
      db.run("INSERT INTO comment VALUES (?, ?, ?, ?, NULL, ?, 0)", [`issue-${issue.id}-${n}`, at, me, `issue:${issue.id}`, `assigned to ${name}`]);
    });
    await writeAll([s], [summary]);
  } finally { await s.close(); }
}

/** Who may be assigned an issue of a group: its registered node engineers, checkers and its subsystem engineer. */
export const assignable = (g) => g.keys.filter((k) => [WRITER_ROLE, CHECKER_ROLE, "subsystem engineer"].includes(k.role)).map((k) => k.name);

// ------------------------------------------------------------------ W7: values that move, and their answers

const ANSWER_FILE = /^([a-z][a-z0-9_]*)-(\d+\.\d+)\.([a-z][a-z0-9_]*)\.tnanswer$/;

/** Every sound release that moves a value read by a node of another group: [{ group, version, release, moves, asks }].
 *  moves: [{ node, output, was, now, readers: [{ group, node }] }]; asks: the other groups whose nodes read a moved value. */
export async function previewsOf(drive, groups) {
  const reads = new Map();                                 // node -> [{ group, node }] that read it, from the node files as they are
  for (const x of groups) {
    for (const n of x.nodes) {
      if (n.state === "archived") continue;
      const l = await look(drive, `groups/${x.id}/nodes`, `${n.id}.node.tndb`);
      if (!l) continue;
      try { for (const [from, fo] of l.query("SELECT from_node, from_output FROM input WHERE from_node <> ''")) { if (!reads.has(from)) reads.set(from, []); reads.get(from).push({ group: x.id, node: n.id, output: text(fo) }); } } finally { l.close(); }
    }
  }
  const out = [];
  for (const g of groups) {
    let prev = null;
    for (const r of await releasesOf(drive, g.id)) {
      const l = await look(drive, `groups/${g.id}/releases`, r.name);
      if (!l) continue;
      let outputs;
      try {
        if ((await releaseProblems(l.db, r.name)).length) continue;
        outputs = new Map(l.query("SELECT id, content FROM release_node").map(([id, c]) => [id, JSON.parse(JSON.parse(c).body).output || []]));
      } finally { l.close(); }
      if (prev) {
        const moves = [];
        for (const [nid, outs] of outputs) {
          const was = prev.outputs.get(nid);
          if (!was) continue;
          for (const o of outs) {
            const w = was.find((x) => x[0] === o[0]);
            if (!w || (text(w[1]) === text(o[1]) && w[2] === o[2] && w[3] === o[3])) continue;
            const readers = (reads.get(nid) || []).filter((x) => x.group !== g.id && (!x.output || x.output === o[0]));
            if (readers.length) moves.push({ node: nid, output: o[0], was: `${text(w[1]) || "no unit"}, ${showNum(w[2])} to ${showNum(w[3])}`, now: `${text(o[1]) || "no unit"}, ${showNum(o[2])} to ${showNum(o[3])}`, readers });
          }
        }
        if (moves.length) out.push({ group: g.id, version: r.version, from: prev.version, release: `${g.id}-${r.version}`, moves, asks: [...new Set(moves.flatMap((m) => m.readers.map((x) => x.group)))].sort() });
      }
      prev = { version: r.version, outputs };
    }
  }
  return out;
}

/** Every answer of the drive: [{ file, release, group, answering, verdict, because, at, by, ok, verdictText }]. */
export async function answersOf(drive, groups) {
  const out = [];
  for (const name of await folderFiles(drive, "integration", ANSWER_FILE)) {
    const [, gid, version, answering] = ANSWER_FILE.exec(name);
    const l = await look(drive, "integration", name);
    if (!l) continue;
    try {
      const r = l.query("SELECT release, answering_group, verdict, because, at, by FROM answer")[0];
      if (!r) continue;
      const reg = groups.find((x) => x.id === (answering === SYSTEMS ? gid : answering));
      const sig = await holds(l, "answer", reg);
      out.push({ file: `integration/${name}`, release: text(r[0]), group: gid, version, answering: text(r[1]), verdict: text(r[2]), because: text(r[3]), at: text(r[4]), by: text(r[5]), ok: sig.ok, verdictText: sig.verdict });
    } finally { l.close(); }
  }
  return out;
}

/** What answering a release does. p: a previewsOf row; answering: the group answered for; form: { verdict, because }. */
export function answerImpact(p, answering, groups, who, form, answers) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  const g = groups.find((x) => x.id === answering);
  if (!p) { add("block", "Choose the release to answer."); return out; }
  if (!g) { add("block", `${answering} is not a group of this drive.`); return out; }
  const e = entryOf(g, who);
  if (!e || e.role !== "subsystem engineer") add("block", `${who.name} is not registered in ${g.id} as its subsystem engineer: the subsystem engineer of each group named answers for it.`);
  if (!p.asks.includes(answering)) add("block", `${p.group} ${p.version} moves no value a node of ${answering} reads.`);
  if (answers.some((a) => a.release === p.release && a.answering === answering)) add("block", `${answering} has answered ${p.group} ${p.version} already: an answer is given once.`);
  if (!VERDICTS.includes(form.verdict)) add("block", "Answer fine, or object.");
  if (form.verdict === "object" && !text(form.because).trim()) add("block", "Say why: an objection says what the change would break, so the system engineer can decide on it.");
  if (!out.some((i) => i.level === "block")) {
    if (form.verdict === "object") add("warn", `The system engineer decides on the objection: ask ${p.group} for its next version, change an allocation in the frame, or release anyway.`);
    add("info", `Writes integration/${p.release}.${answering}.tnanswer (${form.verdict}), signed with your key as ${answering}'s subsystem engineer, and nothing else.`);
  }
  return out;
}

/** What the system engineer's decision on an objection does. o: the objection (an answersOf row); form: { verdict, because }. */
export function decideImpact(o, groups, who, form, answers) {
  const out = [];
  const add = (level, t) => out.push({ level, text: t });
  if (!o) { add("block", "Choose the objection to decide on."); return out; }
  const g = groups.find((x) => x.id === o.group);
  const e = g && entryOf(g, who);
  const dep = e && e.deputyOf && g.keys.find((k) => k.name === e.deputyOf);
  if (!e || !(e.role === "system engineer" || (dep && dep.role === "system engineer"))) add("block", `${who.name} is not registered in ${o.group} as its system engineer: only the system engineer decides an objection.`);
  if (answers.some((a) => a.release === o.release && a.answering === SYSTEMS)) add("block", `${o.group} ${o.version} is decided already.`);
  if (!DECISIONS.includes(form.verdict)) add("block", `Decide one of three: ${DECISIONS.join(", ")}.`);
  if (!text(form.because).trim()) add("block", "Say why: the decision is the record every later look at this release reads.");
  if (!out.some((i) => i.level === "block")) {
    if (form.verdict === "release anyway") add("warn", `${o.answering}'s objection is kept in the record and raised to the programme manager; ${o.group} ${o.version} goes into the next design release as it is.`);
    if (form.verdict === "ask next version") add("warn", `${o.group}'s subsystem engineer is asked for its next version; ${o.group} ${o.version} waits.`);
    if (form.verdict === "allocation changed") add("warn", "The allocation is changed in the frame (System, the frame of the group it falls to): this records why.");
    add("info", `Writes integration/${o.release}.${SYSTEMS}.tnanswer (${form.verdict}), signed with your key as the system engineer, and nothing else.`);
  }
  return out;
}

/** Write an answer: integration/<release>.<answering>.tnanswer, signed, once. registryGroup: the group whose registry holds the signer. */
export async function answer(drive, who, { release, answering, verdict, because }, registryGroup) {
  const e = entryOf(registryGroup, who);
  if (!e) throw new FileRefused(`${who.name}'s key is not registered in ${registryGroup.id}: nothing was written`, "blocked");
  const name = `${release}.${answering}.tnanswer`;
  const bytes = await signedBytes(drive, "answer", name.replace(/\.tnanswer$/, ""), (db) => {
    db.run("INSERT INTO answer VALUES (?, ?, ?, ?, ?, ?)", [release, answering, verdict, text(because).trim() || null, now(drive), e.name]);
  }, { ...who, name: e.name }, e.role, `${answering === SYSTEMS ? "decided" : "answered"} ${release}: ${verdict}`);
  await putNew(drive, "integration", name, bytes);
  return `integration/${name}`;
}
