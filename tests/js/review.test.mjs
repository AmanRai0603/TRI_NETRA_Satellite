// review.test.mjs -- the Review screen's flow (design/js/review.js; docs/PLAN_3_0.md D4) on a copy of the example drive, under
// Node: a proposal is drafted and shared (edit.js), a reviewer asks for changes, version 2 is shared, the reviewer accepts it, and
// exactly the files named below are written; two open proposals on the same node are flagged; a decline keeps its reason; a key
// that is not a design reviewer is refused; a tampered version is named in the queue, never used. Nothing is deleted.
//
//   node tests/js/review.test.mjs DRIVE_DIR DESIGN.tndb
// DRIVE_DIR: a copy of tests/fixtures/example_group with fdir's nodes signed by Test Engineer (tests/test_review_screen.py
// prepares it, and checks the release afterwards); DESIGN.tndb: today's design built from it.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { createRequire } from "node:module";
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { NodeFolder, MemoryJournal } from "./node_folder.mjs";

const require = createRequire(import.meta.url);
const ROOT = new URL("../../", import.meta.url).pathname;
const SQL = await require(ROOT + "design/vendor/sqljs/sql-wasm.js")({ wasmBinary: readFileSync(ROOT + "design/vendor/sqljs/sql-wasm.wasm") });
const E = await import(ROOT + "design/js/edit.js");
const R = await import(ROOT + "design/js/review.js");
const K = await import(ROOT + "design/js/tnkeys.js");
const { Drive } = await import(ROOT + "design/js/drive_edit.js");

const [driveDir, designPath] = process.argv.slice(2);
const db = new SQL.Database(readFileSync(designPath));
const facts = E.designFacts(db);
const base = await E.baseOf(db);
const drive = new Drive({ SQL, root: new NodeFolder(driveDir), journal: new MemoryJournal(), session: "review-test", profile: "test", locks: null });
let passed = 0, failed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log(`PASS ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); } }
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`); };
const refused = async (fn, re, m) => { let why = null; try { await fn(); } catch (e) { why = e.message; } ok(why && re.test(why), `${m}: ${why}`); };

// the people: their keys as the example drive keeps them (tests/fixtures/example_group/README.md)
async function person(file, passphrase) {
  const k = JSON.parse(readFileSync(path.join(driveDir, "keys", `${file}.tnkey`), "utf8"));
  return { name: k.name, public_key: k.public_key, fingerprint: k.fingerprint, key: await K.unlock(k, passphrase) };
}
const author = await person("test_engineer", "test-only engineer passphrase");
const second = await person("test_second", "test-only second passphrase");
const reviewer = await person("test_owner", "test-only owner passphrase");    // the drive's programme manager and first design reviewer

// what is on the drive, file by file, to tell exactly what each step writes
function snapshot() {
  const out = {};
  const walk = (d) => { for (const n of readdirSync(d)) { const p = path.join(d, n); if (statSync(p).isDirectory()) walk(p); else out[path.relative(driveDir, p)] = createHash("sha256").update(readFileSync(p)).digest("hex"); } };
  walk(driveDir);
  return out;
}
const changed = (a, b) => ({ added: Object.keys(b).filter((k) => !(k in a)).sort(), changed: Object.keys(b).filter((k) => k in a && a[k] !== b[k]).sort(), removed: Object.keys(a).filter((k) => !(k in b)).sort() });

async function propose(who, title, forms, reviewerName, prev = null, at = "2026-12-20T10:00:00.000Z") {
  const rs = forms.map(([pathId, form]) => E.changeFor(pathId, facts, form));
  for (const r of rs) eq(r.problems.filter((x) => x.level === "block"), [], `${title}: nothing stops it`);
  const p = E.draft({ who, base, title, summary: title, reviewer: reviewerName, changes: rs.flatMap((r) => r.changes), impact: rs.flatMap((r) => r.impact), at, prev });
  const made = await E.writeVersion(SQL, p, who);
  await E.shareVersion(drive, p, made, at);
  return { p, made };
}
const entry = async (id) => (await R.queueOf(drive, SQL)).find((e) => e.id === id);

let first, other, v2;
await test("draft and share: version 1 of the engineer's proposal is in the queue, open, current, overlapping nothing", async () => {
  first = await propose(author, "Recovery on the rig", [["value", { node: "gq_3", field: "value.number", after: "120", note: "the recovery time measured on the rig" }],
    ["learn", { node: "fdir_sensor_health", key: "explain.simply", after: "A sensor reading far from the model is no reading." }]], "Test Owner");
  const q = await R.queueOf(drive, SQL);
  eq(q.map((e) => [e.id, e.latest.proposal.version, e.status.status]), [[first.p.id, 1, "shared"]], "the queue");
  ok(R.isOpen(q[0]) && q[0].latest.proposal.base_fingerprint === base, "open, on today's design");
  eq(R.overlaps(q), [], "no overlap yet");
  eq(R.recompute(q[0], facts).map((x) => x.state), ["applies", "applies"], "each change applies on today's design");
});

await test("the impact on the N2: worked out in the case by the live impact Connections uses, the group N2 marked where it changes a node", async () => {
  const { loadDesign } = await import(ROOT + "design/js/see.js");
  const meta = Object.fromEntries(db.exec('SELECT "key", "value" FROM meta')[0].values);
  const m = loadDesign(db, meta);
  const I = R.n2Impact(m, first.p, [...facts.cases.keys()][0]);
  eq([I.caseId, I.edited], ["ais_3u", ["gq_3", "fdir_sensor_health"]], "the case and the nodes it changes");
  ok(I.n2.groups.includes("fdir"), `the group N2's groups: ${I.n2.groups}`);
  ok(Array.isArray(I.nodes) && Array.isArray(I.closures) && Array.isArray(I.why), "what it moves, as lists");
  eq(R.n2Impact(m, { changes: [{ kind: "request", target: "a tool", field: "", before: "", after: "{}" }] }, "ais_3u").edited, [], "a Request changes no node");
});

await test("two open proposals on the same node are flagged, each naming the other", async () => {
  other = await propose(second, "Recovery from the datasheet", [["value", { node: "gq_3", field: "value.number", after: "130", note: "the datasheet's figure" }]], "Test Owner", null, "2026-12-20T10:30:00.000Z");
  const q = await R.queueOf(drive, SQL);
  const ov = R.overlaps(q);
  eq(ov.length, 1, "one pair");
  eq([[ov[0].a, ov[0].b].sort(), ov[0].on], [[first.p.id, other.p.id].sort(), ["gq_3"]], "the pair and what they share");
});

await test("only a design reviewer answers: the engineer's note is refused, and nothing is written", async () => {
  const [e1, e2] = [await entry(first.p.id), await entry(other.p.id)];
  const before = snapshot();
  await refused(() => R.needsChange(drive, e1, author, "x", "2026-12-20T11:00:00.000Z"), /not a design reviewer/, "a node engineer may not answer");
  await refused(() => R.decline(drive, e2, reviewer, "  ", "2026-12-20T11:00:00.000Z"), /says why/, "a decline without its reason");
  eq(changed(before, snapshot()), { added: [], changed: [], removed: [] }, "nothing written");
});

await test("needs change: review_1.json and the status, nothing else", async () => {
  const before = snapshot();
  const { review, status } = await R.needsChange(drive, await entry(first.p.id), reviewer, "Cite the rig run's log.", "2026-12-20T11:00:00.000Z");
  eq([review.verdict, review.version, review.by, status.status, status.history.map((h) => h.status)], ["needs_change", 1, "Test Owner", "changes_asked", ["shared", "changes_asked"]], "the note and the status");
  eq(changed(before, snapshot()), { added: [`proposals/${first.p.id}/review_1.json`], changed: [`proposals/${first.p.id}/status.json`], removed: [] }, "exactly these files");
});

await test("a note is never written twice: answering version 1 again is refused, nothing written", async () => {
  const e = await entry(first.p.id);
  const before = snapshot();
  await refused(() => R.decline(drive, { ...e, status: { ...e.status, status: "shared" } }, reviewer, "no", "2026-12-20T11:05:00.000Z"), /review_1\.json is there already/, "a second note on version 1");
  await refused(() => R.decline(drive, e, reviewer, "no", "2026-12-20T11:05:00.000Z"), /waits on its author.s version 2/, "answering a proposal that waits on its author");
  eq(changed(before, snapshot()), { added: [], changed: [], removed: [] }, "nothing written");
});

await test("version 2: the same proposal, naming version 1, shared beside it", async () => {
  // the Edit screen offers the author what waits on them, read from the drive (edit.js waitingOnMe); nobody else sees it there
  const mine = await E.waitingOnMe(drive, SQL, author);
  eq(mine.map((m) => [m.id, m.version, m.reviewer]), [[first.p.id, 1, "Test Owner"]], "what waits on the author");
  eq(await E.waitingOnMe(drive, SQL, second), [], "nothing waits on the second author");
  const e = { latest: mine[0].prev };
  const before = snapshot();
  v2 = await propose(author, "", [["value", { node: "gq_3", field: "value.number", after: "118", note: "the rig run's log, run 42" }],
    ["learn", { node: "fdir_sensor_health", key: "explain.simply", after: "A sensor reading far from the model is no reading." }]], "Test Owner",
  { proposal: e.latest.proposal, hash: e.latest.hash }, "2026-12-21T09:00:00.000Z");
  eq([v2.p.id, v2.p.version, v2.p.title], [first.p.id, 2, "Recovery on the rig"], "version 2");
  eq(changed(before, snapshot()), { added: [`proposals/${first.p.id}/test-engineer_recovery-on-the-rig_v2.tnproposal`], changed: [`proposals/${first.p.id}/status.json`], removed: [] }, "exactly these files");
  const back = await entry(first.p.id);
  eq([back.latest.proposal.version, back.status.status, back.versions.length, back.problems], [2, "shared", 2, []], "the queue reads both versions, chained");
});

await test("accept: the changes applied and signed as design reviewer, fdir sealed 0.2, the status names the release; exactly these files", async () => {
  const e = await entry(first.p.id);
  eq(R.acceptImpact(e, facts, await drive.groups()).filter((i) => i.level === "block"), [], "nothing stops it");
  await refused(() => R.accept(drive, e, author, "2026-12-21T10:00:00.000Z", facts), /not a design reviewer/, "a node engineer may not accept");
  const before = snapshot();
  const res = await R.accept(drive, e, reviewer, "2026-12-21T10:00:00.000Z", facts);
  eq(res.releases, ["fdir-0.2"], "the release it sealed");
  eq(res.files, ["groups/fdir/nodes/fdir_sensor_health.node.tndb", "groups/fdir/nodes/gq_3.node.tndb", "groups/fdir/releases/fdir-0.2.tnrel"], "the files it says it wrote");
  eq(changed(before, snapshot()), {
    added: ["groups/fdir/releases/fdir-0.2.tnrel", `proposals/${first.p.id}/review_2.json`],
    changed: ["groups/fdir/nodes/fdir_sensor_health.node.tndb", "groups/fdir/nodes/gq_3.node.tndb", `proposals/${first.p.id}/status.json`],
    removed: [] }, "exactly these files");
  eq([res.status.status, res.status.version, res.status.releases, res.status.history.map((h) => h.status)], ["accepted", 2, ["fdir-0.2"], ["shared", "changes_asked", "shared", "accepted"]], "the status");
  // the node holds the accepted value, signed by the reviewer as design reviewer over exactly what it holds
  const n = new SQL.Database(readFileSync(path.join(driveDir, "groups/fdir/nodes/gq_3.node.tndb")));
  eq(n.exec("SELECT value FROM content WHERE section = 'value' AND field = 'number'")[0].values, [["118"]], "gq_3's value");
  eq(n.exec("SELECT role, signer, statement FROM key_signature ORDER BY n DESC LIMIT 1")[0].values, [["design reviewer", "Test Owner", `applies ${first.p.id} version 2, accepted`]], "its last signature");
  // and every file of the proposal is still there
  const files = readdirSync(path.join(driveDir, "proposals", first.p.id)).sort();
  eq(files, ["review_1.json", "review_2.json", "status.json", "test-engineer_recovery-on-the-rig_v1.tnproposal", "test-engineer_recovery-on-the-rig_v2.tnproposal"], "nothing deleted");
});

await test("after the accept: the overlapping proposal is behind on the node it shares, and a decline keeps its reason", async () => {
  const q = await R.queueOf(drive, SQL);
  eq(R.overlaps(q), [], "the accepted one is no longer open");
  const o = q.find((x) => x.id === other.p.id);
  // recomputed on today's design rebuilt from the drive (here: the node file as the accept left it)
  const now = { ...facts, nodes: new Map(facts.nodes) };
  now.nodes.set("gq_3", { ...facts.nodes.get("gq_3"), content: { ...facts.nodes.get("gq_3").content, "value.number": "118" } });
  eq(R.recompute(o, now).map((x) => x.state), ["changed since"], "gq_3 was changed since its author saw it");
  ok(R.acceptImpact(o, now, await drive.groups()).some((i) => i.level === "block" && /changed since/.test(i.text)), "so it is not accepted");
  const before = snapshot();
  const { status } = await R.decline(drive, o, reviewer, "Superseded by the rig run (accepted).", "2026-12-21T11:00:00.000Z");
  eq(status.status, "declined", "declined");
  eq(changed(before, snapshot()), { added: [`proposals/${other.p.id}/review_1.json`], changed: [`proposals/${other.p.id}/status.json`], removed: [] }, "exactly these files");
});

await test("a tampered version is named in the queue and never used", async () => {
  const dir = path.join(driveDir, "proposals", "p-tampered");
  mkdirSync(dir, { recursive: true });
  const src = path.join(driveDir, "proposals", other.p.id, "test-second_recovery-from-the-datasheet_v1.tnproposal");
  const dst = path.join(dir, "test-second_recovery-from-the-datasheet_v1.tnproposal");
  copyFileSync(src, dst);
  const t = new SQL.Database(readFileSync(dst));
  t.run("UPDATE proposal_change SET \"after\" = '\"9\"'");
  writeFileSync(dst, t.export());
  const e = (await R.queueOf(drive, SQL)).find((x) => x.id === "p-tampered");
  ok(e && e.latest === null && e.problems.some((p) => /changed after it was stamped/.test(p)), `named: ${JSON.stringify(e && e.problems)}`);
});

console.log(`review: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
