// w4w5.test.mjs -- W4 and W5 on the 2.0 drive (S8.11b in docs/S8_INVENTORY.md; docs/OPERATING_2_0.md section 11), in Chromium, from file://,
// on a copy of the example group's drive, driven with its test keys (their passphrases are in the example group's README):
//   W5  the subsystem engineer's seal is refused by name while a node is unsigned or waits for its checker; a node that changed after its
//       signature is behind, and a node that has not acknowledged a contract change stops it too
//   W4  a contract changes: the owner proposes it, the readers are named before anything is written, the files (the group's, the node's and
//       each reader's) are written together or not at all, and each reader's page shows the change until it is acknowledged
//   W5  then the group is sealed: releases/<group>-<version>.tnrel signed with the owner's key; a second person sees who sealed it, when, which
//       version, and that the signature holds; today's design is rebuilt in the installed app, and the page says by name that it cannot
// What the page wrote is taken out of the page's folder into EXPECT.out/<scenario>/ for tests/test_pages.py to hold to the repository's own
// checks (tndb check, tools/release.py, tndb verify-signature, tools/design_build.py); this file judges only what the screens say.
//
//   node tests/browser/w4w5.test.mjs PAGE.html EXPECT.json
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0, lastPage = null;
const opened = [];                                    // every page a test opened: closed when it ends, so a failure holds nothing for the next
async function test(name, fn) {
  if (process.env.W4W5_ONLY && !name.includes(process.env.W4W5_ONLY)) return;
  if ((E.mode === "app") !== name.startsWith("the installed app")) return;   // the page's tests, or the installed app's: one run each
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 600 s")), 600000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) {
    failed++; console.log(`FAIL ${name}: ${e.stack || e}`);
    if (process.env.W4W5_DEBUG && lastPage) console.log("SEAL:", await lastPage.evaluate(() => (document.querySelector('[data-testid="seal-box"]')?.innerText || "-") + (document.querySelector('[data-testid="seal-refused"]')?.innerText || "")).catch(() => "?"));
    if (process.env.W4W5_DEBUG && lastPage) console.log((await lastPage.evaluate(() => document.querySelector('[data-testid="workspace"]')?.innerText || document.body.innerText).catch(() => "")).slice(-2500));
  }
  finally { for (const p of opened.splice(0)) await p.close().catch(() => {}); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const newContext = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
  ctx.setDefaultTimeout(Number(process.env.W4W5_TIMEOUT || 90000));
  await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork", "system", "node-edit", "contract", "seal"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });
  return ctx;
};
const ctxA = await newContext();

function walk(dir, base = dir, out = {}) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, base, out); else out[path.relative(base, p).split(path.sep).join("/")] = readFileSync(p).toString("base64");
  }
  return out;
}

// The drive as a picked folder offers it, writable: folders, files with their bytes, a writable that swaps whole files in on close,
// and a way to make a write fail (window.__drive.failOn = a file name), as a full disk would. The page keeps nothing of it.
const putDrive = (page, name, files) => page.evaluate(([name, files]) => {
  const root = { failOn: null };
  const err = (n, kind) => { const e = new Error(`${n}: not found`); e.name = kind || "NotFoundError"; return e; };
  const dir = (nm) => ({ kind: "directory", name: nm, kids: new Map(),
    async *entries() { for (const [k, v] of [...this.kids.entries()]) yield [k, v]; },
    async getDirectoryHandle(n, { create = false } = {}) {
      let k = this.kids.get(n);
      if (!k && create) { k = dir(n); this.kids.set(n, k); }
      if (!k || k.kind !== "directory") throw err(n);
      return k;
    },
    async getFileHandle(n, { create = false } = {}) {
      let k = this.kids.get(n);
      if (!k && create) { k = file(n, new Uint8Array(0)); this.kids.set(n, k); }
      if (!k || k.kind !== "file") throw err(n);
      return k;
    },
    async removeEntry(n) { this.kids.delete(n); } });
  const file = (nm, bytes) => ({ kind: "file", name: nm, bytes, mtime: Date.now(),
    async getFile() { const f = this; return { name: nm, size: f.bytes.length, lastModified: f.mtime, async arrayBuffer() { return f.bytes.slice().buffer; }, async text() { return new TextDecoder().decode(f.bytes); } }; },
    async createWritable() {
      const parts = [], f = this;
      return {
        async write(d) { parts.push(typeof d === "string" ? new TextEncoder().encode(d) : new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d)); },
        async close() {
          if (window.__drive.failOn && nm === window.__drive.failOn) throw new Error(`the disk is full (test): ${nm}`);
          const len = parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(len);
          let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
          f.bytes = out; f.mtime = Math.max(Date.now(), f.mtime + 1);
        },
        async abort() { parts.length = 0; },
      };
    } });
  const top = dir(name);
  Object.assign(top, root);
  for (const [rel, b64] of Object.entries(files)) {
    let d = top;
    const parts = rel.split("/");
    for (const p of parts.slice(0, -1)) { if (!d.kids.has(p)) d.kids.set(p, dir(p)); d = d.kids.get(p); }
    d.kids.set(parts.at(-1), file(parts.at(-1), Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  }
  window.__drive = top;
  const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  window.__dump = () => { const out = {}; const walkIt = (d, p) => { for (const [k, v] of d.kids) { if (v.kind === "directory") walkIt(v, p + k + "/"); else out[p + k] = b64(v.bytes); } }; walkIt(top, ""); return out; };
  window.__sha = async (rel) => {
    let d = top; const parts = rel.split("/");
    for (const p of parts.slice(0, -1)) { d = d.kids.get(p); if (!d) return null; }
    const f = d.kids.get(parts.at(-1));
    if (!f) return null;
    return [...new Uint8Array(await crypto.subtle.digest("SHA-256", f.bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
  };
  window.__has = (rel) => { let d = top; for (const p of rel.split("/")) { d = d && d.kids && d.kids.get(p); if (!d) return false; } return true; };
}, [name, files]);

async function openPage(context, files, who) {
  const page = await context.newPage();
  lastPage = page;
  opened.push(page);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  await putDrive(page, "the-drive", files);
  await page.evaluate(() => window.tnShell.openDrive(window.__drive));
  await page.waitForSelector('[data-testid="design-header"]');
  if (who) await unlock(page, who);
  return page;
}
async function unlock(page, who) {
  await page.click('[data-tab="My work"]');
  await page.setInputFiles('input[data-testid="open-key"]', who.key);
  await page.fill('[data-testid="key-passphrase"]', who.passphrase);
  await page.click('[data-testid="key-unlock"]');
  await page.waitForSelector('[data-testid="who"]');
}
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, " ").trim();
async function save(page, scenario) {
  const files = await page.evaluate(() => window.__dump());
  const dir = path.join(E.out, scenario);
  for (const [rel, b64] of Object.entries(files)) { const p = path.join(dir, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, Buffer.from(b64, "base64")); }
}
const goSystem = async (page) => { await page.click('[data-tab="System"]'); await page.waitForSelector('[data-testid="sys-group"]'); };
const goNode = async (page, id) => { await page.evaluate((id) => { window.location.hash = `#node=${encodeURIComponent(id)}`; }, id); await page.waitForSelector('[data-testid="node-edit"]'); };

const READY = walk(E.drive);
const [OWNER, ENG, SECOND] = [E.keys.owner, E.keys.engineer, E.keys.second];
const G = "groups/fdir";
let STATE = {};                                       // the drive as the last scenario left it (base64 files), for the next to open

const FILLS = [
  ["Explanation", "f-explain.where_it_breaks", "fill", "When a sensor reads outside its range for one sample only: one sample does not make it unhealthy."],
  ["Theory and equations", "f-relation.expression", "fill", "mag_ok = stale_n"],
  ["Theory and equations", "f-relation.source", "fill", "adcs_ref_c1"],
  ["Theory and equations", "f-relation.why", "fill", "A sensor is unhealthy when its field leaves the band that physics allows for it."],
  ["Inputs and output", "f-inputs", "fill", "stale_n | fdir_rotor_health | Ratio"],
  ["Inputs and output", "f-output.quantity", "select", "Ratio"],
  ["Inputs and output", "f-output.unit", "select", "One"],
  ["Belief record", "f-belief.area", "select", "model"],
  ["Belief record", "f-belief.believed", "fill", "A band of 0.25 to 4 times the expected field separates a healthy sensor from a failed one."],
  ["Belief record", "f-belief.tested", "fill", "A campaign in which one magnetometer stops answering."],
  ["Belief record", "f-belief.now_know", "fill", "The band holds for the example's sensors."],
  ["Belief record", "f-belief.plan_change", "fill", "Nothing changes in the plan."],
  ["Belief record", "f-belief.status", "select", "untested"],
];
async function fillField(page, [tab, id, how, value]) {
  await page.click(`[data-testid="node-steps"] [data-tab="${tab}"]`);
  if (how === "select") await page.selectOption(`[data-testid="${id}"]`, value); else { await page.fill(`[data-testid="${id}"]`, value); await page.press(`[data-testid="${id}"]`, "Tab"); }
  await page.waitForFunction(() => !document.querySelector('[data-testid="node-edit-refused"]'));
}
const sealText = (page) => txt(page, '[data-testid="seal-impact"]');
const kept = async (page) => { STATE = await page.evaluate(() => window.__dump()); };

// ------------------------------------------------------------------ W5: refused by name
await test("W5: the seal is refused by name while a node is unsigned and the checker has not signed; nothing is written", async () => {
  const page = await openPage(ctxA, READY, OWNER);
  await goSystem(page);
  await page.waitForSelector('[data-testid="seal-impact"]');
  const t = await sealText(page);
  ok(/Stops it/.test(t) && /fdir_sensor_health is not signed/.test(t), t);
  ok(/fdir asks for a checker/.test(t) && /fdir_rotor_health/.test(t), `the checker is named: ${t}`);
  ok(await page.isDisabled('[data-testid="seal-apply"]'), "nothing to seal yet");
  ok(/0\.2/.test(await page.inputValue('[data-testid="seal-version"]')), "the application proposes the version");
  const rel = await txt(page, '[data-testid="release-table"]');
  ok(/fdir/.test(rel) && /0\.1/.test(rel) && /conversion/.test(rel), `the release it has: ${rel}`);
  ok(!(await page.evaluate(() => window.__has("groups/fdir/releases/fdir-0.2.tnrel"))), "nothing was written by looking");
  // the owner does not want a checker in this group: the frame says so (W1), and the checker's line goes
  await page.uncheck('[data-testid="sys-checker"] input');
  await page.click('[data-testid="sys-apply"]');
  await page.waitForSelector('[data-testid="system-done"]');
  await page.waitForFunction(() => { const e = document.querySelector('[data-testid="seal-impact"]'); return e && !/asks for a checker/.test(e.textContent); });
  ok(/fdir_sensor_health is not signed/.test(await sealText(page)), "still refused: unsigned");
  await kept(page);
  await page.close();
});

await test("W3: the node engineer writes and signs fdir_sensor_health", async () => {
  const page = await openPage(ctxA, STATE, ENG);
  await goNode(page, E.node);
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
  await page.click('[data-testid="node-steps"] [data-tab="Pseudocode"]');
  const method = await page.inputValue('[data-testid="f-code.pseudocode"]');
  await page.fill('[data-testid="f-code.pseudocode"]', method + "\n## A note by the node engineer: the band is a ratio, not a unit.");
  await page.press('[data-testid="f-code.pseudocode"]', "Tab");
  for (const f of FILLS) await fillField(page, f);
  await page.waitForFunction(() => /every check passes/.test(document.querySelector('[data-testid="node-problems"]').textContent));
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  await page.fill('[data-testid="node-sign-statement"]', E.statement);
  await page.click('[data-testid="node-sign"]');
  await page.waitForFunction(() => /holds/.test(document.querySelector('[data-testid="node-signature-table"]')?.textContent || ""));
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await kept(page);
  await page.close();
});

// ------------------------------------------------------------------ W4: a contract changes
await test("W4: the owner proposes a contract change: the readers are named first, the files are written together or not at all", async () => {
  const page = await openPage(ctxA, STATE, OWNER);
  await goSystem(page);
  await page.waitForSelector('[data-testid="contract-impact"]');
  await page.selectOption('[data-testid="contract-node"]', E.node);
  await page.selectOption('[data-testid="contract-output"]', E.contract.output);
  ok(/Nothing is changed/.test(await txt(page, '[data-testid="contract-impact"]')) && await page.isDisabled('[data-testid="contract-apply"]'), "nothing changed, nothing to write");
  await page.fill('[data-testid="contract-lower"]', E.contract.lower);
  await page.fill('[data-testid="contract-upper"]', E.contract.upper);
  let t = await txt(page, '[data-testid="contract-impact"]');
  ok(/what changed and why/i.test(t) && /Stops it/.test(t) && await page.isDisabled('[data-testid="contract-apply"]'), `the reason is asked for: ${t}`);
  await page.fill('[data-testid="contract-why"]', E.contract.why);
  ok(/Say why the lowest value is what it is/.test(await txt(page, '[data-testid="contract-impact"]')) && await page.isDisabled('[data-testid="contract-apply"]'), "a bound needs its reason");
  await page.fill('[data-testid="contract-reason-lower"]', "A ratio is not below nothing.");
  await page.fill('[data-testid="contract-reason-upper"]', "A ratio of one is the whole band.");
  t = await txt(page, '[data-testid="contract-impact"]');
  ok(/rises from version 1 to 2/.test(t), t);
  ok(new RegExp(`${E.reader} \\(fdir, Test Engineer\\) reads ${E.node}\\.${E.contract.output}: it is asked to acknowledge`).test(t), `the reader is named: ${t}`);
  ok(/signature\(s\)/.test(t) && /no longer hold/.test(t), `the owner's own signature: ${t}`);
  ok(/3 file\(s\)/.test(t) && !/Stops it/.test(t), t);
  const files = [`${G}/fdir.group.tndb`, `${G}/nodes/${E.node}.node.tndb`, `${G}/nodes/${E.reader}.node.tndb`];
  const before = await page.evaluate((fs) => Promise.all(fs.map((f) => window.__sha(f))), files);
  // the reader's file cannot be written: the two written first are put back
  await page.evaluate((n) => { window.__drive.failOn = n; }, `${E.reader}.node.tndb`);
  await page.click('[data-testid="contract-apply"]');
  await page.waitForSelector('[data-testid="contract-refused"]');
  const why = await txt(page, '[data-testid="contract-refused"]');
  ok(/disk is full/.test(why) && /None of the 3 file\(s\) was changed/.test(why), why);
  ok(JSON.stringify(await page.evaluate((fs) => Promise.all(fs.map((f) => window.__sha(f))), files)) === JSON.stringify(before), "no file changed");
  ok(!(await page.evaluate((fs) => fs.some((f) => window.__has(f + ".editing")), files)), "nothing left held");
  await page.evaluate(() => { window.__drive.failOn = null; });
  await page.click('[data-testid="contract-apply"]');
  await page.waitForSelector('[data-testid="system-done"]');
  ok(new RegExp(`contract of ${E.node}\\.${E.contract.output} is at version 2`).test(await txt(page, '[data-testid="system-done"]')), await txt(page, '[data-testid="system-done"]'));
  await save(page, "w4");
  await kept(page);
  await page.close();
});

await test("W5: the seal is refused while a signature does not hold and a reader has not acknowledged the contract", async () => {
  const page = await openPage(ctxA, STATE, OWNER);
  await goSystem(page);
  await page.waitForSelector('[data-testid="seal-impact"]');
  const t = await sealText(page);
  ok(new RegExp(`${E.node} is behind: Test Engineer signed revision \\d+ and the node has changed since`).test(t), t);
  ok(new RegExp(`${E.reader} has not acknowledged the contract of ${E.node}\\.${E.contract.output}`).test(t), t);
  ok(await page.isDisabled('[data-testid="seal-apply"]'), "refused");
  await page.close();
});

await test("W4: the reader's page shows the change until the reader acknowledges it; then the owner's node is signed again", async () => {
  const page = await openPage(ctxA, STATE, ENG);
  await goNode(page, E.reader);
  await page.waitForSelector('[data-testid="node-contract-waiting"]');
  ok(new RegExp(`${E.node}\\.${E.contract.output}`).test(await txt(page, '[data-testid="node-contract-waiting"]')), "the page says what changed before it is opened");
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-contracts"]');
  const t = await txt(page, '[data-testid="node-contracts"]');
  ok(t.includes(E.contract.why) && /version 2/.test(t) && /Test Owner/.test(t), t);
  await page.click('[data-testid="contract-ack"]');
  await page.waitForFunction(() => !document.querySelector('[data-testid="contract-ack"]'));
  ok(/acknowledged/i.test(await txt(page, '[data-testid="node-contracts"]')), "it says so");
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  ok(!(await page.$('[data-testid="node-contract-waiting"]')), "nothing waits now");
  // the owner's node changed with its contract: its engineer signs it again
  await goNode(page, E.node);
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
  await page.waitForFunction(() => /changed since/.test(document.querySelector('[data-testid="node-signature-table"]').textContent));
  await page.waitForFunction(() => !document.querySelector('[data-testid="node-sign"]').disabled, null, { timeout: 15000 })
    .catch(async () => { throw new Error(`the node cannot be signed again: ${await txt(page, '[data-testid="node-problems"]')} | ${await txt(page, '[data-testid="node-contracts"]')} | ${await txt(page, '[data-testid="node-status"]')}`); });
  await page.fill('[data-testid="node-sign-statement"]', "signed again after the contract changed");
  await page.click('[data-testid="node-sign"]');
  await page.waitForFunction(() => /signed again after the contract changed/.test(document.querySelector('[data-testid="node-signature-table"]').textContent));
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await kept(page);
  await page.close();
});

// ------------------------------------------------------------------ W5: sealed
await test("W5: the owner seals the group; the release is written, signed, and the page says it cannot rebuild today's design", async () => {
  const page = await openPage(ctxA, STATE, OWNER);
  await goSystem(page);
  await page.waitForSelector('[data-testid="seal-impact"]');
  ok(await page.isDisabled('[data-testid="seal-apply"]'), "no notes yet");
  ok(/what was believed/i.test(await sealText(page)), "the notes are asked for by name");
  await page.fill('[data-testid="seal-believed"]', E.notes.believed);
  await page.fill('[data-testid="seal-tested"]', E.notes.tested);
  await page.fill('[data-testid="seal-known"]', E.notes.known);
  const t = await sealText(page);
  ok(/groups\/fdir\/releases\/fdir-0\.2\.tnrel/.test(t) && /6 nodes/.test(t), t);
  ok(new RegExp(`${E.node}\\.${E.contract.output} moves`).test(t), `the values it moves are named: ${t}`);
  await page.fill('[data-testid="seal-version"]', "0.1");
  ok(/fdir 0\.1 already exists/.test(await sealText(page)) && await page.isDisabled('[data-testid="seal-apply"]'), "a release is never replaced");
  await page.fill('[data-testid="seal-version"]', "0.2");
  ok(!(await page.isDisabled('[data-testid="seal-apply"]')), await sealText(page));
  await page.click('[data-testid="seal-apply"]');
  await page.waitForSelector('[data-testid="seal-done"]');
  const done = await txt(page, '[data-testid="seal-done"]');
  ok(/fdir 0\.2 is sealed/.test(done) && /needs the installed app/.test(done), done);
  ok(await page.evaluate(() => window.__has("groups/fdir/releases/fdir-0.2.tnrel")), "the release file");
  const rel = await txt(page, '[data-testid="release-table"]');
  ok(/0\.2/.test(rel) && /Test Owner/.test(rel) && /signature holds/.test(rel), rel);
  await save(page, "w5_sealed");
  await kept(page);
  await page.close();
});

await test("W5: a second person opening the drive sees the seal: who, when, which version, and that the signature holds", async () => {
  const page = await openPage(ctxA, STATE, SECOND);
  await page.click('[data-tab="System"]');
  await page.waitForSelector('[data-testid="release-table"]');
  const rel = await txt(page, '[data-testid="release-table"]');
  ok(/fdir/.test(rel) && /0\.2/.test(rel) && /Test Owner/.test(rel) && /signature holds/.test(rel), rel);
  ok(/20\d\d-\d\d-\d\d \d\d:\d\d/.test(rel), `when: ${rel}`);
  ok(rel.includes(E.notes.known), `what is now known: ${rel}`);
  ok(!(await page.$('[data-testid="seal-apply"]')), "a node engineer seals nothing");
  await page.close();
});

// ------------------------------------------------------------------ the installed app
async function openApp(context, who) {
  const page = await context.newPage();
  lastPage = page;
  opened.push(page);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url()) && !r.url().startsWith(E.app.url)) outside.push(r.url()); });
  await page.goto(E.app.url);
  await page.evaluate(() => window.tnShell.ready);
  await page.fill('[data-testid="drive-path"]', E.app.drive);
  await page.click('[data-testid="build-design"]');
  // the app may already hold a design: its header shows before the build ends, and the build's render resets the tabs
  await page.waitForFunction(() => window.tnShell.mode === "app" && !window.tnShell.app.building && document.querySelector('[data-testid="design-header"]'));
  if (who) await unlock(page, who);
  return page;
}

await test("the installed app: the group is sealed through the app's routes, today's design is rebuilt with it, and a contract change is written and refused at the seal", async () => {
  const owner = await openApp(ctxA, OWNER);
  await goSystem(owner);
  await owner.waitForSelector('[data-testid="seal-impact"]');
  await owner.fill('[data-testid="seal-believed"]', E.notes.believed);
  await owner.fill('[data-testid="seal-tested"]', E.notes.tested);
  await owner.fill('[data-testid="seal-known"]', E.notes.known);
  await owner.waitForFunction(() => !document.querySelector('[data-testid="seal-apply"]').disabled);
  await owner.click('[data-testid="seal-apply"]');
  await owner.waitForSelector('[data-testid="seal-done"]');
  const done = await txt(owner, '[data-testid="seal-done"]');
  ok(/fdir 0\.2 is sealed/.test(done) && /rebuilt today's design/.test(done), done);
  await owner.waitForFunction(() => /fdir 0\.2/.test(document.querySelector('[data-testid="design-header"]')?.textContent || ""));
  // a contract changes: through the routes the files are written, and the seal is refused by name
  await goSystem(owner);
  await owner.selectOption('[data-testid="contract-node"]', E.node);
  await owner.selectOption('[data-testid="contract-output"]', E.contract.output);
  await owner.fill('[data-testid="contract-lower"]', E.contract.lower);
  await owner.fill('[data-testid="contract-upper"]', E.contract.upper);
  await owner.fill('[data-testid="contract-reason-lower"]', "A ratio is not below nothing.");
  await owner.fill('[data-testid="contract-reason-upper"]', "A ratio of one is the whole band.");
  await owner.fill('[data-testid="contract-why"]', E.contract.why);
  await owner.click('[data-testid="contract-apply"]');
  await owner.waitForFunction(() => /is at version 2/.test(document.querySelector('[data-testid="system-done"]')?.textContent || ""));
  await owner.waitForFunction(() => /has not acknowledged the contract/.test(document.querySelector('[data-testid="seal-impact"]')?.textContent || ""));
  ok(await owner.isDisabled('[data-testid="seal-apply"]'), "refused after the change");
  // the reader's engineer sees it in another session, and acknowledges it
  const eng = await openApp(ctxA, ENG);
  await goNode(eng, E.reader);
  await eng.waitForSelector('[data-testid="node-contract-waiting"]');
  await eng.click('[data-testid="node-edit-open"]');
  await eng.waitForSelector('[data-testid="contract-ack"]');
  await eng.click('[data-testid="contract-ack"]');
  await eng.waitForFunction(() => !document.querySelector('[data-testid="contract-ack"]'));
  await eng.click('[data-testid="node-close"]');
  await eng.waitForSelector('[data-testid="node-edit-open"]');
});

await test("the installed app: W5 a second person opening the drive in the app sees the seal: who, when, which version, and that the signature holds", async () => {
  // S8.15: after the seal above, on the same drive, through the app
  const page = await openApp(ctxA, SECOND);
  await page.click('[data-tab="System"]');
  await page.waitForSelector('[data-testid="release-table"]');
  const rel = await txt(page, '[data-testid="release-table"]');
  ok(/fdir/.test(rel) && /0\.2/.test(rel) && /Test Owner/.test(rel) && /signature holds/.test(rel), rel);
  ok(/20\d\d-\d\d-\d\d \d\d:\d\d/.test(rel), `when: ${rel}`);
  ok(rel.includes(E.notes.known), `what is now known: ${rel}`);
  ok(!(await page.$('[data-testid="seal-apply"]')), "a node engineer seals nothing");
});

await ctxA.close();
await browser.close();
const bad = outside.filter(Boolean);
if (errors.length || bad.length) { failed++; console.log(`FAIL page errors / outside requests: ${JSON.stringify([...errors, ...bad].slice(0, 5))}`); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
