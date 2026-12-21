// reviewers.test.mjs -- the reviewers list on the Review screen (design/js/reviewers.js; D7) on a copy of the example drive, under
// Node: the programme manager adds a design reviewer from their key file; that reviewer adds a code reviewer; a key on neither the
// registry nor the list is refused; a person already listed for a kind is refused; a key file whose fingerprint is not its key's is
// refused; nothing else on the drive is written, and every row written holds.
//
//   node tests/js/reviewers.test.mjs DRIVE_DIR
// DRIVE_DIR: a copy of tests/fixtures/example_group (tests/test_reviewers_screen.py prepares it, and checks the list afterwards
// with the library: tndb verify-seal reads the same list).
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { createRequire } from "node:module";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { NodeFolder, MemoryJournal } from "./node_folder.mjs";

const require = createRequire(import.meta.url);
const ROOT = new URL("../../", import.meta.url).pathname;
const SQL = await require(ROOT + "design/vendor/sqljs/sql-wasm.js")({ wasmBinary: readFileSync(ROOT + "design/vendor/sqljs/sql-wasm.wasm") });
const V = await import(ROOT + "design/js/reviewers.js");
const K = await import(ROOT + "design/js/tnkeys.js");
const { Drive, reviewersOf, reviewerCheck } = await import(ROOT + "design/js/drive_edit.js");

const [driveDir] = process.argv.slice(2);
const drive = new Drive({ SQL, root: new NodeFolder(driveDir), journal: new MemoryJournal(), session: "reviewers-test", profile: "test", locks: null });
let passed = 0, failed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log(`PASS ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); } }
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`); };
const refused = async (fn, re, m) => { let why = null; try { await fn(); } catch (e) { why = e.message; } ok(why && re.test(why), `${m}: ${why}`); };

const keyText = (file) => readFileSync(path.join(driveDir, "keys", `${file}.tnkey`), "utf8");
async function person(file, passphrase) {
  const k = JSON.parse(keyText(file));
  return { name: k.name, public_key: k.public_key, fingerprint: k.fingerprint, key: await K.unlock(k, passphrase) };
}
const owner = await person("test_owner", "test-only owner passphrase");        // the programme manager the programme file registers
const engineer = await person("test_engineer", "test-only engineer passphrase");
const second = await person("test_second", "test-only second passphrase");
const half = { engineer: await V.publicHalf(keyText("test_engineer")), second: await V.publicHalf(keyText("test_second")) };

// every file of the drive and its hash, to see exactly what a step writes
function snapshot(dir, out = new Map(), rel = "") {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n), r = rel ? `${rel}/${n}` : n;
    if (statSync(p).isDirectory()) snapshot(p, out, r); else out.set(r, createHash("sha256").update(readFileSync(p)).digest("hex"));
  }
  return out;
}
const changed = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort();
const PROGRAMME = "groups/programme/programme.group.tndb";
const list = async () => (await reviewersOf(await drive.groups())).verdicts;

await test("the key file's public half is read, and a wrong fingerprint is refused", async () => {
  const p = await V.publicHalf(keyText("test_engineer"));
  eq(Object.keys(p).sort(), ["fingerprint", "name", "public_key"], "only the public half");
  eq(p.name, "Test Engineer", "the name");
  const bad = { ...JSON.parse(keyText("test_engineer")), fingerprint: "00".repeat(32) };
  await refused(() => V.publicHalf(JSON.stringify(bad)), /fingerprint it states is not its public key's/, "a wrong fingerprint");
  await refused(() => V.publicHalf("not json"), /not a key file/, "not JSON");
});

await test("who may add: the programme manager, by key; a key on neither the registry nor the list may not", async () => {
  const a = await V.adderOf(await drive.groups(), owner);
  ok(a.ok && a.name === "Test Owner" && a.as === "programme manager", JSON.stringify(a));
  const b = await V.adderOf(await drive.groups(), engineer);
  ok(!b.ok && /neither the programme manager's nor a reviewer's/.test(b.why), JSON.stringify(b));
  const c = await V.adderOf(await drive.groups(), null);
  ok(!c.ok && /Open your key/.test(c.why), JSON.stringify(c));
});

await test("a key that may not add is refused, and nothing is written", async () => {
  const before = snapshot(driveDir);
  await refused(() => V.addReviewer(drive, second, half.second, "design", "2026-12-20T10:00:00Z"), /neither the programme manager's nor a reviewer's/, "a non-reviewer adds");
  eq(changed(before, snapshot(driveDir)), [], "nothing written");
});

await test("the programme manager adds Test Engineer as a design reviewer: only the programme file changes, and the row holds", async () => {
  const before = snapshot(driveDir);
  const row = await V.addReviewer(drive, owner, half.engineer, "design", "2026-12-20T10:01:00Z");
  eq([row.name, row.kind, row.added_by], ["Test Engineer", "design", "Test Owner"], "the row");
  eq(changed(before, snapshot(driveDir)), [PROGRAMME], "only the programme file");
  const v = (await list()).find((x) => x.reviewer.name === "Test Engineer");
  ok(v && v.problem === null, `the row holds: ${v && v.problem}`);
  ok(reviewerCheck(await reviewersOf(await drive.groups()), engineer).ok, "Test Engineer now seals");
});

await test("a reviewer adds another: Test Engineer adds Test Second as a code reviewer, who does not seal", async () => {
  const a = await V.adderOf(await drive.groups(), engineer);
  ok(a.ok && a.as === "design reviewer", JSON.stringify(a));
  await V.addReviewer(drive, engineer, half.second, "code", "2026-12-20T10:02:00Z");
  const v = (await list()).find((x) => x.reviewer.name === "Test Second");
  ok(v && v.problem === null && v.reviewer.kind === "code" && v.reviewer.added_by === "Test Engineer", JSON.stringify(v));
  const c = reviewerCheck(await reviewersOf(await drive.groups()), second);
  ok(!c.ok, "a code reviewer does not seal a group");
  ok((await V.adderOf(await drive.groups(), second)).ok, "a code reviewer may add a reviewer");
});

await test("a person already listed for a kind is refused, and nothing is written", async () => {
  const before = snapshot(driveDir);
  await refused(() => V.addReviewer(drive, owner, half.engineer, "design", "2026-12-20T10:03:00Z"), /already on the list as a design reviewer/, "twice");
  await refused(() => V.addReviewer(drive, owner, half.engineer, "manager", "2026-12-20T10:03:00Z"), /reviews design or code/, "a kind that is not one");
  eq(changed(before, snapshot(driveDir)), [], "nothing written");
});

await test("the list: every row holds, none was changed or taken off", async () => {
  const v = await list();
  eq(v.map((x) => [x.reviewer.name, x.reviewer.kind, x.problem]), [["Test Owner", "design", null], ["Test Engineer", "design", null], ["Test Second", "code", null]], "the list");
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
