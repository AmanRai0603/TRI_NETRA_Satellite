// tnproposal.js -- proposals (.tnproposal, docs/PROPOSALS.md; docs/PLAN_3_0.md D1) in the page: one
// version of a change anyone may propose, written whole and stamped with its author's key. The same
// format and checks as engine/crates/trinetra-design/src/proposal.rs, held to it by a test that writes
// in each and reads in the other (engine/crates/trinetra-design/tests/proposal_cross.rs).
//
//   the file   meta, one proposal row, its changes, its impact summary, and exactly one key_signature:
//              the author as "proposal author", revision = the version, over the file's content hash
//   refused    a stamp missing, a second stamp, another key than the author's, or content changed after
//              the stamp (as a sealed release is, R07): FileRefused with code "tampered"
//   shared     proposals/<id>/<author>_<title>_v<n>.tnproposal, beside review_<n>.json and status.json;
//              nothing in a proposal folder is ever deleted
//
// Nothing here touches the page: the Edit and Review screens (edit.js, review.js) show what it reports.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { TNDB_SCHEMA } from "./tndb_schema.js";
import { FileRefused, checkBytes, newFileBytes } from "./tnfile.js";
import { contentHash } from "./tncontent.js";
import { fingerprint, sign, verify } from "./tnkeys.js";

export const AUTHOR_ROLE = "proposal author";
export const KINDS = ["node_revision", "node_new", "contract", "case", "scenario", "learn", "requirement", "request"];
export const FOLDER = "proposals";
export const STATUSES = ["draft", "shared", "changes_asked", "accepted", "declined"];
export const VERDICTS = ["needs_change", "accept", "decline"];

const isHex64 = (s) => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
const unb64 = (s) => { try { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch { return null; } };
const json = (v) => { try { JSON.parse(v); return true; } catch { return false; } };

/** A name as it may stand in a file name: lower case, letters and digits, runs of anything else one "-". */
export function slug(s) {
  let out = "";
  for (const c of String(s).toLowerCase()) {
    if (/[a-z0-9]/.test(c)) out += c;
    else if (!out.endsWith("-")) out += "-";
  }
  return out.replace(/^-+|-+$/g, "").slice(0, 60).replace(/^-+|-+$/g, "");
}

/** A new proposal's id: p-<yyyymmddhhmm>-<the author's fingerprint, 8 hex>, from an RFC 3339 time. */
export function newId(authorFingerprint, at) {
  const digits = String(at).replace(/\D/g, "").slice(0, 12);
  if (digits.length < 12 || !isHex64(authorFingerprint)) throw new FileRefused(`a proposal id needs a time to the minute (got ${JSON.stringify(at)}) and the author's fingerprint`, "proposal");
  return `p-${digits}-${authorFingerprint.slice(0, 8)}`;
}

/** The file name of a version: <author>_<title>_v<n>.tnproposal. */
export const fileName = (p) => `${slug(p.author)}_${slug(p.title)}_v${p.version}.tnproposal`;
/** Where a version is shared, relative to the drive: proposals/<id>/<file name>. */
export const sharedPath = (p) => `${FOLDER}/${p.id}/${fileName(p)}`;
/** The name of version n's review note. */
export const reviewName = (n) => `review_${n}.json`;

/** Everything a proposal must be before it is written or after it is read, named (the library's words). */
export async function problems(p) {
  const out = [];
  if (!p.id || slug(p.id) !== p.id) out.push(`the id ${JSON.stringify(p.id)} is not a folder name (lower case, letters, digits and -)`);
  for (const w of ["title", "author", "at"]) if (!String(p[w] || "").trim()) out.push(`a proposal has no ${w}`);
  if (!slug(p.author || "") || !slug(p.title || "")) out.push("the author and the title each need a letter or a digit (they name the file)");
  const k = unb64(p.author_key || "");
  if (!k || k.length !== 32) out.push("the author's key is not 32 bytes of base64");
  else if ((await fingerprint(k)) !== p.author_fingerprint) out.push("the author's fingerprint is not their key's");
  if (!isHex64(p.base_fingerprint)) out.push("the base design's fingerprint is not a SHA-256 in hex");
  if (!(p.version >= 1)) out.push(`version ${p.version} (versions count from 1)`);
  else if (p.version === 1 && p.previous) out.push("version 1 names a previous version");
  else if (p.version > 1 && !isHex64(p.previous)) out.push(`version ${p.version} does not name version ${p.version - 1}'s content hash`);
  if (!p.changes || !p.changes.length) out.push("a proposal that changes nothing");
  (p.changes || []).forEach((c, i) => {
    if (!KINDS.includes(c.kind)) out.push(`change ${i + 1}: kind ${JSON.stringify(c.kind)} is not one of ${KINDS.join(", ")}`);
    if (!String(c.target || "").trim()) out.push(`change ${i + 1}: it names nothing it changes`);
    for (const w of ["before", "after"]) if (c[w] && !json(c[w])) out.push(`change ${i + 1}: its ${w} value is not JSON`);
  });
  return out;
}

/** The statement an author's stamp says. */
export const statement = (p) => `I propose ${p.id} version ${p.version}`;

const CHANGE_COLS = ["kind", "target", "field", "before", "after", "note"];
const IMPACT_COLS = ["aspect", "target", "detail"];

/** The bytes of one version, stamped with the author's key (a Web Crypto key from tnkeys.unlock).
 *  Refuses a proposal with any problem, or a key that is not the one it names. Returns
 *  { bytes, hash }: hash is the content hash version n+1 names as `previous`. */
export async function write(SQL, p, signingKey, { schema = TNDB_SCHEMA } = {}) {
  const pr = await problems(p);
  if (pr.length) throw new FileRefused(`not written: ${pr.join("; ")}`, "proposal");
  const s = (v) => (v == null ? "" : String(v));
  const bytes0 = newFileBytes(SQL, "proposal", p.id, (db) => {
    db.run("INSERT INTO proposal VALUES (?,?,?,?,?,?,?,?,?,?,?)", [p.id, p.title, p.author, p.author_key, p.author_fingerprint,
      p.base_fingerprint, p.version, s(p.previous), s(p.reviewer), p.at, s(p.summary)]);
    p.changes.forEach((c, i) => db.run("INSERT INTO proposal_change VALUES (?,?,?,?,?,?,?)", [i + 1, ...CHANGE_COLS.map((k) => s(c[k]))]));
    (p.impact || []).forEach((c, i) => db.run("INSERT INTO proposal_impact VALUES (?,?,?,?)", [i + 1, ...IMPACT_COLS.map((k) => s(c[k]))]));
  }, { schema });
  const db = new SQL.Database(bytes0);
  try {
    const hash = await contentHash(db, "proposal", schema);
    const st = { role: AUTHOR_ROLE, signer: p.author, revision: p.version, content_hash: hash, at: p.at, statement: statement(p) };
    const sig = await sign(signingKey, st);
    try { await verify(p.author_key, st, sig); } catch { throw new FileRefused(`not written: the key given is not ${p.author}'s key the proposal names`, "proposal"); }
    db.run("INSERT INTO key_signature VALUES (?,?,?,?,?,?,?,?,?)", [1, st.role, st.signer, p.author_fingerprint, st.revision, st.content_hash, st.at, st.statement, sig]);
    return { bytes: db.export(), hash };
  } finally { db.close(); }
}

function all(db, sql) {
  const r = db.exec(sql);
  return r.length ? r[0].values : [];
}

/** One version from its bytes, checked: a proposal file of this page's format, with no problem, and
 *  one stamp by the author's own key over exactly what it holds. Returns { proposal, hash }; anything
 *  else is a FileRefused (code "format" or "tampered"). */
export async function read(SQL, bytes, { name = "the proposal", schema = TNDB_SCHEMA } = {}) {
  const { db, problems: fp } = checkBytes(SQL, bytes, { name, schema, expectKind: "proposal" });
  try {
    if (fp.length) throw new FileRefused(fp.join("; "), "format");
    const rows = all(db, 'SELECT "id","title","author","author_key","author_fingerprint","base_fingerprint","version","previous","reviewer","at","summary" FROM proposal');
    if (rows.length !== 1) throw new FileRefused(`${name}: a proposal holds one proposal row, this holds ${rows.length}`, "tampered");
    const [r] = rows;
    const str = (v) => (v == null ? "" : String(v));
    const p = { id: str(r[0]), title: str(r[1]), author: str(r[2]), author_key: str(r[3]), author_fingerprint: str(r[4]), base_fingerprint: str(r[5]),
      version: Number(r[6]), previous: str(r[7]), reviewer: str(r[8]), at: str(r[9]), summary: str(r[10]),
      changes: all(db, `SELECT ${CHANGE_COLS.map((c) => `"${c}"`).join(",")} FROM proposal_change ORDER BY n`).map((x) => Object.fromEntries(CHANGE_COLS.map((c, i) => [c, str(x[i])]))),
      impact: all(db, `SELECT ${IMPACT_COLS.map((c) => `"${c}"`).join(",")} FROM proposal_impact ORDER BY n`).map((x) => Object.fromEntries(IMPACT_COLS.map((c, i) => [c, str(x[i])]))) };
    const refuse = (m) => { throw new FileRefused(`${name}: refused: ${m}`, "tampered"); };
    const pr = await problems(p);
    if (pr.length) refuse(pr.join("; "));
    const metaId = all(db, `SELECT "value" FROM meta WHERE "key" = 'id'`).map((x) => x[0])[0];
    if (metaId !== p.id) refuse(`the file says it is ${JSON.stringify(metaId)}, its proposal row says ${JSON.stringify(p.id)}`);
    const sigs = all(db, 'SELECT "role","signer","key_fingerprint","revision","content_hash","at","statement","signature" FROM key_signature');
    if (sigs.length !== 1) refuse(`a proposal carries exactly one stamp, its author's; this carries ${sigs.length}`);
    const [g] = sigs;
    const st = { role: str(g[0]), signer: str(g[1]), revision: Number(g[3]), content_hash: str(g[4]), at: str(g[5]), statement: str(g[6]) };
    if (st.role !== AUTHOR_ROLE || st.signer !== p.author || st.revision !== p.version) {
      refuse(`the stamp is ${st.signer} as ${st.role} on version ${st.revision}, not ${p.author} as ${AUTHOR_ROLE} on version ${p.version}`);
    }
    if (str(g[2]) !== p.author_fingerprint) refuse(`the stamp is made with another key than ${p.author}'s the proposal names`);
    try { await verify(p.author_key, st, str(g[7])); } catch (e) { refuse(e.message); }
    const hash = await contentHash(db, "proposal", schema);
    if (st.content_hash !== hash) refuse(`${p.author} stamped other content than this file holds (it was changed after it was stamped)`);
    return { proposal: p, hash };
  } finally { if (db) db.close(); }
}

/** Whether `next` follows `prev` (whose content hash is prevHash); throws a FileRefused naming why not. */
export function follows(prev, prevHash, next) {
  if (next.id !== prev.id) throw new FileRefused(`${next.id} is another proposal than ${prev.id}`, "proposal");
  if (next.version !== prev.version + 1) throw new FileRefused(`version ${next.version} does not follow version ${prev.version}`, "proposal");
  if (next.previous !== prevHash) throw new FileRefused(`version ${next.version} names another version ${prev.version} than this one`, "proposal");
}

/** The fingerprint a proposal is based on: the trinetra-content/1 hash of a design file's bytes. */
export async function designFingerprint(SQL, bytes, { schema = TNDB_SCHEMA } = {}) {
  const { db, problems: fp } = checkBytes(SQL, bytes, { name: "the design", schema, expectKind: "design" });
  try {
    if (fp.length) throw new FileRefused(fp.join("; "), "format");
    return await contentHash(db, "design", schema);
  } finally { if (db) db.close(); }
}

/** A reviewer's note, checked as the library checks it: { id, version, by, at, verdict, note }. */
export function readReview(text) {
  let n;
  try { n = JSON.parse(text); } catch (e) { throw new FileRefused(`not a review note: ${e.message}`, "proposal"); }
  if (!VERDICTS.includes(n.verdict)) throw new FileRefused(`a review note's verdict is one of ${VERDICTS.join(", ")}, not ${JSON.stringify(n.verdict)}`, "proposal");
  if (!String(n.by || "").trim() || !(n.version >= 1)) throw new FileRefused("a review note names who wrote it and the version it is about", "proposal");
  if (n.verdict !== "accept" && !String(n.note || "").trim()) throw new FileRefused(`a ${n.verdict} note says why`, "proposal");
  return n;
}

/** The next status: the current one's history kept, this state added; nothing dropped. */
export function nextStatus(cur, { id, status, version, reviewer, at, by }) {
  if (!STATUSES.includes(status)) throw new FileRefused(`a proposal's status is one of ${STATUSES.join(", ")}, not ${JSON.stringify(status)}`, "proposal");
  const history = [...((cur && cur.history) || []), { status, version, at, by }];
  return { id, status, version, reviewer, at, history };
}

/** Read a status file, refusing a state that is not one of STATUSES. */
export function readStatus(text) {
  let st;
  try { st = JSON.parse(text); } catch (e) { throw new FileRefused(`not a proposal status: ${e.message}`, "proposal"); }
  for (const s of [st.status, ...(st.history || []).map((h) => h.status)]) {
    if (!STATUSES.includes(s)) throw new FileRefused(`a proposal's status is one of ${STATUSES.join(", ")}, not ${JSON.stringify(s)}`, "proposal");
  }
  return st;
}
