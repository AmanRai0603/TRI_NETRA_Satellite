// edit.test.mjs -- the Edit screen's paths (design/js/edit.js; docs/PLAN_3_0.md D3) on the example group's design: each path
// gives the proposal content written below, by hand, from what the design holds (never from edit.js itself, R03); what
// must stop a version stops it, by name; a version is written stamped with a key, read back whole, chained to version 2,
// and shared to a drive's proposals/ folder with its status.json, nothing written over.
//
//   node tests/js/edit.test.mjs DESIGN.tndb DRIVE_DIR
// DESIGN.tndb: tools/design_build.py of tests/fixtures/example_group; DRIVE_DIR: an empty folder the share is written into.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { NodeFolder } from "./node_folder.mjs";

const require = createRequire(import.meta.url);
const ROOT = new URL("../../", import.meta.url).pathname;
const SQL = await require(ROOT + "design/vendor/sqljs/sql-wasm.js")({ wasmBinary: readFileSync(ROOT + "design/vendor/sqljs/sql-wasm.wasm") });
const E = await import(ROOT + "design/js/edit.js");
const P = await import(ROOT + "design/js/tnproposal.js");
const K = await import(ROOT + "design/js/tnkeys.js");

const [designPath, driveDir] = process.argv.slice(2);
const db = new SQL.Database(readFileSync(designPath));
const facts = E.designFacts(db);
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log(`PASS ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`); };
const blocks = (r) => r.problems.filter((p) => p.level === "block").map((p) => p.text);
const clean = (r, m) => eq(blocks(r), [], `${m}: nothing stops it`);

// the example group's design, as tools/design_build.py makes it (tests/fixtures/example_group/README.md)
await test("the design the paths read: the example group's nodes, groups and case", async () => {
  eq([...facts.nodes.keys()].sort(), ["fdir__carried", "fdir_rotor_health", "fdir_safe_mode", "fdir_sensor_health", "gq_2", "gq_3", "lib_fsw_params_params"], "nodes");
  eq(facts.groups, ["fdir", "fsw"], "groups that hold nodes");
  eq([...facts.cases.keys()], ["ais_3u"], "cases");
});

await test("a value or a model: gq_3's stated value, from nothing to 120", async () => {
  const r = E.changeFor("value", facts, { node: "gq_3", field: "value.number", after: "120", note: "the recovery time measured on the rig" });
  clean(r, "value");
  eq(r.changes, [{ kind: "node_revision", target: "gq_3", field: "value.number", before: "", after: "\"120\"", note: "the recovery time measured on the rig" }], "the change");
  eq(r.impact, [{ aspect: "group", target: "fdir", detail: "sealed again by a design reviewer when the proposal is accepted" }], "the impact");
  ok(blocks(E.changeFor("value", facts, { node: "gq_3", field: "value.number", after: "soon", note: "x" })).some((t) => /not a number/.test(t)), "a value that is no number stops it");
  ok(blocks(E.changeFor("value", facts, { node: "gq_3", field: "value.number", after: "1" })).some((t) => /Say why/.test(t)), "no reason stops it");
  ok(blocks(E.changeFor("value", facts, { node: "no_such", field: "value.number", after: "1", note: "x" })).some((t) => /no node of today's design/.test(t)), "a node not in the design stops it");
});

await test("a new node: gq_3_rig under gq_3 in fdir", async () => {
  const r = E.changeFor("node", facts, { id: "gq_3_rig", group: "fdir", under: "gq_3", label: "Recovery time on the rig", kind: "declared", question: "How long does recovery take on the rig?", note: "the rig gives it now" });
  clean(r, "node");
  eq(r.changes, [{ kind: "node_new", target: "gq_3_rig", field: "", before: "",
    after: JSON.stringify({ id: "gq_3_rig", group: "fdir", label: "Recovery time on the rig", kind: "declared", under: "gq_3", question: "How long does recovery take on the rig?" }), note: "the rig gives it now" }], "the change");
  eq(r.impact, [{ aspect: "group", target: "fdir", detail: "gains gq_3_rig, under gq_3; its subsystem engineer gives it to a node engineer once accepted" }], "the impact");
  ok(blocks(E.changeFor("node", facts, { id: "gq_2", group: "fdir", label: "x", kind: "declared", note: "x" })).some((t) => /gq_2 is taken/.test(t)), "a taken id stops it");
  ok(blocks(E.changeFor("node", facts, { id: "Bad Id", group: "fdir", label: "x", kind: "declared", note: "x" })).some((t) => /lower-case/.test(t)), "a bad id stops it");
  ok(blocks(E.changeFor("node", facts, { id: "gq_9", group: "power", label: "x", kind: "declared", note: "x" })).some((t) => /group it joins/.test(t)), "a group not in the design stops it");
});

await test("an interface or contract: fdir_sensor_health.mag_ok bounded to [0, 1]", async () => {
  const r = E.changeFor("contract", facts, { node: "fdir_sensor_health", output: "mag_ok", unit: "One", lower: "0", upper: "1",
    reasonLower: "A ratio is not below nothing.", reasonUpper: "A ratio of one is the whole band.", note: "the readers need the band" });
  clean(r, "contract");
  eq(r.changes, [{ kind: "contract", target: "fdir_sensor_health", field: "mag_ok",
    before: JSON.stringify({ output: "mag_ok", unit: null, lower: null, upper: null }),
    after: JSON.stringify({ output: "mag_ok", unit: "One", lower: 0, upper: 1, reason_lower: "A ratio is not below nothing.", reason_upper: "A ratio of one is the whole band." }),
    note: "the readers need the band" }], "the change");
  eq(r.impact, [{ aspect: "contract", target: "fdir_sensor_health", detail: "no node reads it today" },
    { aspect: "group", target: "fdir", detail: "sealed again by a design reviewer when the proposal is accepted" }], "the impact");
  ok(blocks(E.changeFor("contract", facts, { node: "fdir_sensor_health", output: "mag_ok", lower: "2", upper: "1", reasonLower: "a", reasonUpper: "b", note: "x" })).some((t) => /above the highest/.test(t)), "bounds the wrong way round stop it");
  ok(blocks(E.changeFor("contract", facts, { node: "fdir_sensor_health", output: "mag_ok", lower: "0", note: "x" })).some((t) => /Say why that lowest/.test(t)), "a bound without its reason stops it");
});

await test("algorithm pseudocode: fdir_sensor_health's fn, checked by the language's checker", async () => {
  const code = "fn health(x: real[1]) -> mag_ok: real[1]\n    mag_ok = 2 * x\nend";
  const r = E.changeFor("pseudocode", facts, { node: "fdir_sensor_health", after: code, note: "a simpler check" });
  clean(r, "pseudocode");
  eq(r.changes.map((c) => [c.kind, c.target, c.field, c.after, c.note]), [["node_revision", "fdir_sensor_health", "code.pseudocode", JSON.stringify(code), "a simpler check"]], "the change");
  ok(r.changes[0].before.length > 2 && JSON.parse(r.changes[0].before).includes("Sensor health after the drivers read"), "the pseudocode before is today's");
  eq(r.impact, [{ aspect: "code", target: "fdir", detail: "the group's generated C, Rust and MATLAB are made again from it (tools/groupcode.py)" },
    { aspect: "group", target: "fdir", detail: "sealed again by a design reviewer when the proposal is accepted" }], "the impact");
  ok(blocks(E.changeFor("pseudocode", facts, { node: "fdir_sensor_health", after: "fn other(x: real[1]) -> y: real[1]\n    y = x\nend", note: "x" })).some((t) => /mag_ok/.test(t)), "a fn without the answer's symbol stops it");
  ok(blocks(E.changeFor("pseudocode", facts, { node: "fdir_sensor_health", after: "fn broken(", note: "x" })).some((t) => /The pseudocode: line/.test(t)), "pseudocode that does not compile stops it");
});

await test("a case line: ais_3u's altitude from 550 to 500 km", async () => {
  const r = E.changeFor("case", facts, { case: "ais_3u", key: "orbit.alt", after: "500", note: "the new launch" });
  clean(r, "case");
  eq(r.changes, [{ kind: "case", target: "ais_3u", field: "orbit.alt", before: "\"550.0\"", after: "\"500\"", note: "the new launch" }], "the change");
  eq(r.impact.map((i) => [i.aspect, i.target]), [["case", "ais_3u"]], "the impact");
  ok(r.impact[0].detail.startsWith("orbit.alt: 550.0 → 500"), r.impact[0].detail);
  ok(blocks(E.changeFor("case", facts, { case: "ais_3u", key: "req.ape", after: "5", note: "x" })).some((t) => /choose "A requirement or budget"/.test(t)), "a requirement is the requirement path's");
  ok(blocks(E.changeFor("case", facts, { case: "ais_3u", key: "orbit.alt", after: "high", note: "x" })).some((t) => /is a number/.test(t)), "a number line given text stops it");
});

await test("a scenario: detumble_low, as JSON", async () => {
  const r = E.changeFor("case", facts, { scenario: "detumble_low", after: "{\"base\": \"detumble_ais\", \"orbit\": {\"alt\": 400}}", note: "a lower orbit" });
  clean(r, "scenario");
  eq(r.changes, [{ kind: "scenario", target: "detumble_low", field: "", before: "", after: JSON.stringify({ base: "detumble_ais", orbit: { alt: 400 } }), note: "a lower orbit" }], "the change");
  ok(blocks(E.changeFor("case", facts, { scenario: "detumble_low", after: "[1]", note: "x" })).some((t) => /JSON object/.test(t)), "a scenario that is no object stops it");
});

await test("Learn text: gq_2's explanation, said simply", async () => {
  const r = E.changeFor("learn", facts, { node: "gq_2", key: "explain.simply", after: "How many faults the hardware fitted rides out." });
  clean(r, "learn");
  eq(r.changes, [{ kind: "learn", target: "gq_2", field: "explain.simply", before: "", after: "\"How many faults the hardware fitted rides out.\"", note: "" }], "the change");
  eq(r.impact, [{ aspect: "learn", target: "gq_2", detail: "the Learn screen shows the new explain.simply" }], "the impact");
  ok(blocks(E.changeFor("learn", facts, { node: "gq_2", key: "belief.area", after: "x" })).some((t) => /Learn text/.test(t)), "a field that is not Learn text stops it");
});

await test("a requirement: ais_3u's APE from 10 to 5 deg, judged by p1k_0's closure", async () => {
  const r = E.changeFor("requirement", facts, { case: "ais_3u", key: "req.ape", after: "5", note: "the customer tightened it" });
  clean(r, "requirement");
  eq(r.changes, [{ kind: "requirement", target: "ais_3u", field: "req.ape", before: "\"10.0\"", after: "\"5\"", note: "the customer tightened it" }], "the change");
  eq(r.impact.map((i) => [i.aspect, i.target]), [["case", "ais_3u"], ["closure", "p1k_0"]], "the impact");
  ok(blocks(E.changeFor("requirement", facts, { case: "ais_3u", key: "orbit.alt", after: "500", note: "x" })).some((t) => /not a requirement or a budget/.test(t)), "a case line is the case path's");
});

await test("a request: something the developers change", async () => {
  const r = E.changeFor("request", facts, { title: "Faster health map", body: "The health map takes 8 s on a 3U case; it should take under 1 s.", area: "the application" });
  clean(r, "request");
  eq(r.changes, [{ kind: "request", target: "the application", field: "", before: "", after: JSON.stringify({ title: "Faster health map", body: "The health map takes 8 s on a 3U case; it should take under 1 s." }), note: "" }], "the change");
  ok(blocks(E.changeFor("request", facts, { title: "x", body: "y", area: "the moon" })).some((t) => /Say where/.test(t)), "an area that is not one stops it");
});

// a key, as the app opens one (tnkeys.unlock), and the base fingerprint of the design
const sealed = await K.seal("Test Owner", crypto.getRandomValues(new Uint8Array(32)), "a long enough passphrase", 1000);
const who = { name: sealed.name, public_key: sealed.public_key, fingerprint: sealed.fingerprint, key: await K.unlock(sealed, "a long enough passphrase") };
const base = await E.baseOf(db);

await test("Save version: every path's change in one version, stamped, read back whole; version 2 names version 1", async () => {
  ok(/^[0-9a-f]{64}$/.test(base), "the base is the design's content hash");
  eq(base, await P.designFingerprint(SQL, db.export()), "the same base tnproposal.js takes of the design's bytes");
  const all = ["value", "node", "contract", "pseudocode", "case", "learn", "requirement", "request"];
  const forms = { value: { node: "gq_3", field: "value.number", after: "120", note: "rig" }, node: { id: "gq_3_rig", group: "fdir", label: "Rig", kind: "declared", note: "rig" },
    contract: { node: "fdir_sensor_health", output: "mag_ok", lower: "0", upper: "1", reasonLower: "a", reasonUpper: "b", note: "band" },
    pseudocode: { node: "fdir_sensor_health", after: "fn health(x: real[1]) -> mag_ok: real[1]\n    mag_ok = 2 * x\nend", note: "simpler" },
    case: { case: "ais_3u", key: "orbit.alt", after: "500", note: "launch" }, learn: { node: "gq_2", key: "explain.simply", after: "Faults ridden out." },
    requirement: { case: "ais_3u", key: "req.ape", after: "5", note: "customer" }, request: { title: "t", body: "b", area: "a tool" } };
  const rs = all.map((k) => E.changeFor(k, facts, forms[k]));
  rs.forEach((r, i) => clean(r, all[i]));
  const at = "2026-12-20T10:00:00.000Z";
  const p = E.draft({ who, base, title: "Recovery on the rig", summary: "Everything at once", reviewer: "Test Owner", changes: rs.flatMap((r) => r.changes), impact: rs.flatMap((r) => r.impact), at });
  eq([p.version, p.previous, p.author, p.base_fingerprint, p.changes.length], [1, "", "Test Owner", base, 8], "version 1");
  const made = await E.writeVersion(SQL, p, who);
  eq(made.name, "test-owner_recovery-on-the-rig_v1.tnproposal", "its file name");
  const back = await P.read(SQL, made.bytes);
  eq(back.proposal, p, "read back whole");
  eq(back.hash, made.hash, "its content hash");
  eq(back.proposal.changes.map((c) => c.kind), ["node_revision", "node_new", "contract", "node_revision", "case", "learn", "requirement", "request"], "every path's kind");
  // version 2, after changes are asked: the same id and title, naming version 1
  const r2 = E.changeFor("value", facts, { node: "gq_3", field: "value.number", after: "118", note: "the second rig run" });
  const p2 = E.draft({ who, base, title: "", reviewer: "Test Owner", changes: r2.changes, impact: r2.impact, at: "2026-12-21T10:00:00.000Z", prev: { proposal: back.proposal, hash: back.hash } });
  const made2 = await E.writeVersion(SQL, p2, who);
  eq([p2.id, p2.title, p2.version, made2.name], [p.id, "Recovery on the rig", 2, "test-owner_recovery-on-the-rig_v2.tnproposal"], "version 2");
  P.follows(back.proposal, back.hash, (await P.read(SQL, made2.bytes)).proposal);
  // what is not a proposal is not written
  let refused = null;
  try { await E.writeVersion(SQL, { ...p, changes: [] }, who); } catch (e) { refused = e.message; }
  ok(/changes nothing/.test(refused || ""), `a version with no change is refused: ${refused}`);
  try { E.draft({ who: null, base, title: "x", changes: [], impact: [], at }); refused = null; } catch (e) { refused = e.message; }
  ok(/Open your key/.test(refused || ""), "no key, no version");
  globalThis.__made = { p, made, p2, made2 };
});

await test("Share for review: proposals/<id>/<file> and status.json on the drive; never written over; version 2 beside it", async () => {
  const { p, made, p2, made2 } = globalThis.__made;
  const drive = { root: new NodeFolder(driveDir), async dir(path, create = false) { let d = this.root; for (const x of path.split("/").filter(Boolean)) d = await d.getDirectoryHandle(x, create ? { create: true } : undefined); return d; } };
  const sh = await E.shareVersion(drive, p, made, "2026-12-20T10:05:00.000Z");
  eq(sh.path, `proposals/${p.id}/test-owner_recovery-on-the-rig_v1.tnproposal`, "where it is shared");
  ok(existsSync(`${driveDir}/${sh.path}`), "the file is on the drive");
  eq((await P.read(SQL, new Uint8Array(readFileSync(`${driveDir}/${sh.path}`)))).proposal, p, "the shared file reads back whole");
  const status = JSON.parse(readFileSync(`${driveDir}/proposals/${p.id}/status.json`, "utf8"));
  eq([status.status, status.version, status.reviewer, status.history.length], ["shared", 1, "Test Owner", 1], "status.json");
  let refused = null;
  try { await E.shareVersion(drive, p, made, "2026-12-20T10:06:00.000Z"); } catch (e) { refused = e.message; }
  ok(/never written over/.test(refused || ""), `sharing the same version again is refused: ${refused}`);
  await E.shareVersion(drive, p2, made2, "2026-12-21T10:05:00.000Z");
  const s2 = JSON.parse(readFileSync(`${driveDir}/proposals/${p.id}/status.json`, "utf8"));
  eq([s2.version, s2.history.map((x) => [x.status, x.version])], [2, [["shared", 1], ["shared", 2]]], "version 2 shared, the history kept");
  ok(existsSync(`${driveDir}/proposals/${p.id}/test-owner_recovery-on-the-rig_v1.tnproposal`), "version 1 is still there");
  try { await E.shareVersion(drive, { ...p2, reviewer: "" }, made2, "x"); refused = null; } catch (e) { refused = e.message; }
  ok(/Name the reviewer/.test(refused || ""), "no reviewer, no share");
});

console.log(`edit: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
