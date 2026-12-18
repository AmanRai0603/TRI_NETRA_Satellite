// w1w3.test.mjs -- W1, W2 and W3 on the 2.0 drive (S8.11a in docs/S8_INVENTORY.md; docs/OPERATING_2_0.md section 11), in Chromium, from file://,
// on a copy of the example group's drive, driven with its test keys (their passphrases are in the example group's README):
//   W1  the owner sets a group's frame and mounts: the impact is shown first, a mount on no block is stopped by name, taking away a mount
//       that nodes sit under is stopped, and what is written is the group file with one revision
//   W2  the owner starts a group (a new folder and group file in the drive's layout) and gives a node to an engineer: the group file and
//       the node file are written together, or neither (a second file that cannot be written leaves the first as it was)
//   W3  the node engineer writes a node: checks as they type, undo and redo, a revision saved in place, work kept through a closed page,
//       the day's work signed with their key and the signature holding; a second writer is stopped by the name of the one who holds it
// Everything the page wrote is taken out of the page's folder into EXPECT.out/<scenario>/ for tests/test_pages.py to hold to the repository's
// own checks (tndb check, the drive check, tools/design_build.py, tndb verify-signature); this file judges only what the screens say.
//
//   node tests/browser/w1w3.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { drive, assigned, out, keys: {owner, engineer, second: {name, key, passphrase}}, node, others: {node2}, blocks: {on, otherGroup}, baseline: {...} }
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
  if (process.env.W1W3_ONLY && !name.includes(process.env.W1W3_ONLY)) return;
  if ((E.mode === "app") !== name.startsWith("the installed app")) return;   // the page's tests, or the installed app's: one run each
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 600 s")), 600000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) {
    failed++; console.log(`FAIL ${name}: ${e.stack || e}`);
    if (process.env.W1W3_DEBUG) console.log("page errors:", JSON.stringify(errors.slice(0, 5)));
    if (process.env.W1W3_DEBUG && lastPage) console.log("refused:", await lastPage.evaluate(() => document.querySelector('[data-testid="refused"]')?.innerText || "-").catch(() => "?"), "| status:", await lastPage.evaluate(() => document.querySelector('[data-testid="status"]')?.innerText || "-").catch(() => "?"));
    if (process.env.W1W3_DEBUG && lastPage) console.log((await lastPage.evaluate(() => document.querySelector('[data-testid="workspace"]')?.innerText || document.body.innerText).catch(() => "")).slice(0, 2500));
  }
  finally { for (const p of opened.splice(0)) await p.close().catch(() => {}); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const newContext = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
  ctx.setDefaultTimeout(Number(process.env.W1W3_TIMEOUT || 90000));
  await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork", "system", "system-edit", "node-edit"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });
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

const BASE = walk(E.drive);
const ASSIGNED = walk(E.assigned);
const [OWNER, ENG, SECOND] = [E.keys.owner, E.keys.engineer, E.keys.second];

// ------------------------------------------------------------------ W1
await test("W1: before a key is open, System says what it needs; a node engineer is refused by name", async () => {
  const page = await openPage(ctxA, BASE);
  await page.click('[data-tab="System"]');
  ok(/Open your key first/.test(await txt(page, '[data-testid="system-edit"]')), "asks for the key");
  await unlock(page, ENG);
  await page.click('[data-tab="System"]');
  await page.waitForSelector('[data-testid="system-notowner"]');
  const t = await txt(page, '[data-testid="system-notowner"]');
  ok(/Test Engineer is registered in fdir as node engineer/.test(t) && /Test Owner/.test(t), t);
  ok(!(await page.$('[data-testid="sys-apply"]')), "a node engineer sets no frame");
  await page.close();
});

await test("W1: the owner sets a frame and mounts: the impact first, what stops it named, one revision written", async () => {
  const page = await openPage(ctxA, BASE, OWNER);
  await goSystem(page);
  const before = await page.evaluate(() => window.__sha("groups/fdir/fdir.group.tndb"));
  const still = await page.inputValue('[data-testid="sys-mounts"]');
  ok(/^gq \|/.test(still), `the mount it has is shown: ${still}`);
  // nothing changed yet: stopped, by name
  ok(/Nothing is changed/.test(await txt(page, '[data-testid="sys-impact"]')) && await page.isDisabled('[data-testid="sys-apply"]'), "nothing changed, nothing to write");
  // a mount on no block of the design
  await page.fill('[data-testid="sys-mounts"]', `${still}\nno_such_block | something | 1`);
  let t = await txt(page, '[data-testid="sys-impact"]');
  ok(/no_such_block is no block of today's design/.test(t) && /Stops it/.test(t) && await page.isDisabled('[data-testid="sys-apply"]'), t);
  // a mount on its own block
  await page.fill('[data-testid="sys-mounts"]', `${still}\n${E.blocks.own} | itself | 1`);
  ok(/block of fdir itself/.test(await txt(page, '[data-testid="sys-impact"]')) && await page.isDisabled('[data-testid="sys-apply"]'), "its own block");
  // taking away the mount nodes sit under
  await page.fill('[data-testid="sys-mounts"]', "");
  t = await txt(page, '[data-testid="sys-impact"]');
  ok(/node\(s\) of fdir still sit under gq/.test(t) && await page.isDisabled('[data-testid="sys-apply"]'), t);
  // a deputy nobody registered
  await page.fill('[data-testid="sys-mounts"]', still);
  // the real change: a deputy, no checker, a mount on a block of another group
  await page.selectOption('[data-testid="sys-deputy"]', E.frame.deputy);
  await page.uncheck('[data-testid="sys-checker"] input');
  await page.fill('[data-testid="sys-base"]', E.frame.base);
  await page.fill('[data-testid="sys-mounts"]', `${still}\n${E.blocks.on} | ${E.blocks.via} | ${E.blocks.version}`);
  t = await txt(page, '[data-testid="sys-impact"]');
  ok(t.includes(`deputy: none to ${E.frame.deputy}`), t);
  ok(t.includes("no longer need a checker's signature"), t);
  ok(t.includes(`based on: none to ${E.frame.base}`), t);
  ok(t.includes(`Mounts on ${E.blocks.on}`) && t.includes(`a block of ${E.blocks.otherGroup}`) && t.includes(`starts at version ${E.blocks.version}`), t);
  ok(t.includes("groups/fdir/fdir.group.tndb (one new revision)") && !/Stops it/.test(t), t);
  ok(await page.evaluate(() => window.__sha("groups/fdir/fdir.group.tndb")) === before, "nothing is written by looking");
  ok(!(await page.isDisabled('[data-testid="sys-apply"]')), "now it may be written");
  await page.click('[data-testid="sys-apply"]');
  await page.waitForSelector('[data-testid="system-done"]');
  ok(/fdir's frame is set/.test(await txt(page, '[data-testid="system-done"]')), "said");
  ok(await page.evaluate(() => window.__sha("groups/fdir/fdir.group.tndb")) !== before, "the group file is written");
  ok(!(await page.evaluate(() => window.__has("groups/fdir/fdir.group.tndb.editing"))), "and let go");
  await save(page, "w1");
  await page.close();
});

// ------------------------------------------------------------------ W2
await test("W2: the owner starts a group: refused by name until it is right, then its folder and file are written", async () => {
  const page = await openPage(ctxA, BASE, OWNER);
  await goSystem(page);
  const s = (id, v) => page.fill(`[data-testid="${id}"]`, v);
  await s("start-id", "fdir");
  ok(/fdir is taken/.test(await txt(page, '[data-testid="start-impact"]')), "a name in use");
  await s("start-id", "Power Bus");
  ok(/lower-case letters, digits and _/.test(await txt(page, '[data-testid="start-impact"]')), "a name that is not one");
  await s("start-id", E.start.id);
  await s("start-label", E.start.label);
  await s("start-team", E.start.team);
  ok(/needs its mount|starts with its mount/.test(await txt(page, '[data-testid="start-impact"]')) && await page.isDisabled('[data-testid="start-apply"]'), "its mount comes first");
  await s("start-mounts", `nowhere | x | 1`);
  ok(/nowhere is no block of today's design/.test(await txt(page, '[data-testid="start-impact"]')), "a mount on no block");
  await s("start-mounts", `${E.blocks.on} | ${E.start.via} | 1`);
  await page.selectOption('[data-testid="start-parent"]', E.start.parent);
  const t = await txt(page, '[data-testid="start-impact"]');
  ok(t.includes("Test Owner becomes power's subsystem engineer") && t.includes(`groups/${E.start.id}/${E.start.id}.group.tndb`) && !/Stops it/.test(t), t);
  ok(!(await page.evaluate((id) => window.__has(`groups/${id}`), E.start.id)), "nothing written by looking");
  await page.click('[data-testid="start-apply"]');
  await page.waitForSelector('[data-testid="system-done"]');
  ok(/power is started/.test(await txt(page, '[data-testid="system-done"]')), "said");
  ok(await page.evaluate((id) => window.__has(`groups/${id}/${id}.group.tndb`) && window.__has(`groups/${id}/nodes`) && window.__has(`groups/${id}/releases`), E.start.id), "its folder and file");
  // it is a group of the drive now: the page can choose it
  const opts = await page.$$eval('[data-testid="sys-group"] option', (o) => o.map((x) => x.value));
  ok(opts.includes(E.start.id), `the group list: ${opts}`);
  await save(page, "w2_start");
  // a second start of the same name is refused
  await s("start-id", E.start.id);
  ok(/power is taken/.test(await txt(page, '[data-testid="start-impact"]')), "twice");
  await page.close();
});

await test("W2: a node given to an engineer writes the group file and the node file together, or neither", async () => {
  const page = await openPage(ctxA, BASE, OWNER);
  await goSystem(page);
  const gf = "groups/fdir/fdir.group.tndb", nf = `groups/fdir/nodes/${E.node}.node.tndb`;
  await page.selectOption('[data-testid="assign-node"]', E.node);
  await page.selectOption('[data-testid="assign-engineer"]', ENG.name);
  ok(/has no engineer yet; from now only Test Engineer writes it/.test(await txt(page, '[data-testid="assign-impact"]')), await txt(page, '[data-testid="assign-impact"]'));
  const [g0, n0] = await page.evaluate(([a, b]) => Promise.all([window.__sha(a), window.__sha(b)]), [gf, nf]);
  // the node file cannot be written: the group file, written first, is put back
  await page.evaluate((n) => { window.__drive.failOn = n; }, `${E.node}.node.tndb`);
  await page.click('[data-testid="assign-apply"]');
  await page.waitForSelector('[data-testid="assign-refused"]');
  const why = await txt(page, '[data-testid="assign-refused"]');
  ok(/disk is full/.test(why) && /None of the 2 file\(s\) was changed/.test(why), why);
  const [g1, n1] = await page.evaluate(([a, b]) => Promise.all([window.__sha(a), window.__sha(b)]), [gf, nf]);
  ok(g1 === g0 && n1 === n0, "neither file changed");
  ok(!(await page.evaluate((n) => window.__has(n), `${gf}.editing`)) && !(await page.evaluate((n) => window.__has(n), `${nf}.editing`)), "nothing left held");
  await page.evaluate(() => { window.__drive.failOn = null; });
  await page.click('[data-testid="assign-apply"]');
  await page.waitForSelector('[data-testid="system-done"]');
  ok(/fdir_sensor_health is Test Engineer's/.test(await txt(page, '[data-testid="system-done"]')), "said");
  await save(page, "w2_assign");
  await page.close();
});

// ------------------------------------------------------------------ W3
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
const badCount = async (page) => { const t = await page.textContent('[data-testid="node-problems"]'); const m = /(\d+) check\(s\) to fix/.exec(t); return m ? Number(m[1]) : 0; };
async function fillField(page, [tab, id, how, value]) {
  await page.click(`[data-testid="node-steps"] [data-tab="${tab}"]`);
  if (how === "select") await page.selectOption(`[data-testid="${id}"]`, value); else { await page.fill(`[data-testid="${id}"]`, value); await page.press(`[data-testid="${id}"]`, "Tab"); }
  await page.waitForFunction(() => !document.querySelector('[data-testid="node-edit-refused"]'));
}

await test("W3: the node engineer writes the node: checks as they type, undo and redo, a revision in place", async () => {
  const page = await openPage(ctxA, ASSIGNED, ENG);
  await goNode(page, E.node);
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
  ok(await page.evaluate((id) => window.__has(`groups/fdir/nodes/${id}.node.tndb.editing`), E.node), "it is held for this person: a marker beside it");
  // the checks the page makes are the ones the repository's checker makes
  const codes = await page.$$eval('[data-testid="node-problems"] li', (li) => li.map((x) => x.getAttribute("data-check")));
  ok(await badCount(page) === E.baseline.toFix, `${await badCount(page)} to fix, the checker says ${E.baseline.toFix}`);
  ok(JSON.stringify(codes) === JSON.stringify(E.baseline.codes), `${JSON.stringify(codes)} vs ${JSON.stringify(E.baseline.codes)}`);
  ok(await page.isDisabled('[data-testid="node-save"]') && await page.isDisabled('[data-testid="node-sign"]'), "nothing to save, and nothing to sign yet");
  // the method: its own checker runs as it is typed
  await page.click('[data-testid="node-steps"] [data-tab="Pseudocode"]');
  const method = await page.inputValue('[data-testid="f-code.pseudocode"]');
  ok(/^## Sensor health/.test(method), "the method it has");
  await page.fill('[data-testid="f-code.pseudocode"]', method + "\n## A note by the node engineer: the band is a ratio, not a unit.");
  await page.press('[data-testid="f-code.pseudocode"]', "Tab");
  await page.waitForFunction(() => !document.querySelector('[data-testid="node-save"]').disabled);
  // each field, and the count falls
  let last = await badCount(page);
  for (const f of FILLS) {
    await fillField(page, f);
    const now = await badCount(page);
    ok(now <= last, `${f[1]}: ${last} then ${now}: ${(await txt(page, '[data-testid="node-problems"]')).slice(0, 400)}`);
    last = now;
  }
  await page.waitForFunction(() => /every check passes/.test(document.querySelector('[data-testid="node-problems"]').textContent), null, { timeout: 5000 }).catch(() => {});
  ok(await badCount(page) === 0, `every check should pass now: ${(await txt(page, '[data-testid="node-problems"]')).slice(0, 600)}`);
  ok(/every check passes/.test(await txt(page, '[data-testid="node-problems"]')), "said");
  // undo and redo
  await page.click('[data-testid="node-steps"] [data-tab="Belief record"]');
  await page.click('[data-testid="node-undo"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="f-belief.status"]').value === "");
  ok(await badCount(page) === 1, "the check comes back with the change undone");
  await page.click('[data-testid="node-redo"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="f-belief.status"]').value === "untested");
  ok(await badCount(page) === 0, "and goes again");
  // not saved: not signable
  ok(await page.isDisabled('[data-testid="node-sign"]'), "a signature stands behind a saved revision");
  const before = await page.evaluate((id) => window.__sha(`groups/fdir/nodes/${id}.node.tndb`), E.node);
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  ok(await page.evaluate((id) => window.__sha(`groups/fdir/nodes/${id}.node.tndb`), E.node) !== before, "written in place");
  const revs = await txt(page, '[data-testid="node-revision-table"]');
  ok(/Test Engineer/.test(revs), revs);
  await page.click('[data-testid="node-close"]');                  // let go: the marker goes with it
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await save(page, "w3_saved");
  await page.close();
});

await test("W3: unsaved work survives a closed page, and is offered back", async () => {
  const page = await openPage(ctxA, ASSIGNED, ENG);
  await goNode(page, E.node);
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
  await fillField(page, FILLS[0]);
  await page.waitForTimeout(300);
  await page.close();                                    // the tab goes; nothing was saved
  const again = await openPage(ctxA, ASSIGNED, ENG);
  await goNode(again, E.node);
  await again.click('[data-testid="node-edit-open"]');
  await again.waitForSelector('[data-testid="node-recovery"]');
  ok(/Unsaved work from before/.test(await txt(again, '[data-testid="node-recovery"]')), "offered");
  await again.click('[data-testid="node-recovery-restore"]');
  await again.click('[data-testid="node-steps"] [data-tab="Explanation"]');
  await again.waitForFunction((v) => document.querySelector('[data-testid="f-explain.where_it_breaks"]').value === v, FILLS[0][3]);
  await again.close();
});

await test("W3: the node engineer signs the day's work; the signature holds, and stops holding when the node changes", async () => {
  const page = await openPage(ctxA, ASSIGNED, ENG);
  await goNode(page, E.node);
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
  await page.click('[data-testid="node-steps"] [data-tab="Pseudocode"]');
  const method = await page.inputValue('[data-testid="f-code.pseudocode"]');
  await page.fill('[data-testid="f-code.pseudocode"]', method + "\n## A note by the node engineer: the band is a ratio, not a unit.");
  await page.press('[data-testid="f-code.pseudocode"]', "Tab");
  for (const f of FILLS) await fillField(page, f);
  await page.waitForFunction(() => /every check passes/.test(document.querySelector('[data-testid="node-problems"]').textContent));
  ok(await page.isDisabled('[data-testid="node-sign"]'), "not saved: not signable");
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  ok(!(await page.isDisabled('[data-testid="node-sign"]')), "saved, checks pass: signable");
  await page.fill('[data-testid="node-sign-statement"]', E.statement);
  await page.click('[data-testid="node-sign"]');
  // the table is there before the signature is: wait for the signature's row or a refusal, never for the table alone
  await page.waitForFunction((st) => document.querySelector('[data-testid="node-signature-table"]')?.textContent.includes(st) || document.querySelector('[data-testid="node-edit-refused"]'), E.statement);
  ok(!(await page.$('[data-testid="node-edit-refused"]')), `not signed: ${await page.textContent('[data-testid="node-edit-refused"]').catch(() => "")}`);
  const sig = await txt(page, '[data-testid="node-signature-table"]');
  ok(/Test Engineer/.test(sig) && /node engineer/.test(sig) && sig.includes(E.statement) && /holds/.test(sig), sig);
  // a change stops the signature holding; undoing it brings it back
  await page.click('[data-testid="node-steps"] [data-tab="Explanation"]');
  await page.fill('[data-testid="f-explain.where_it_breaks"]', "Changed after the signature.");
  await page.press('[data-testid="f-explain.where_it_breaks"]', "Tab");
  await page.waitForFunction(() => /changed since/.test(document.querySelector('[data-testid="node-signature-table"]').textContent));
  await page.click('[data-testid="node-undo"]');
  await page.waitForFunction(() => /holds/.test(document.querySelector('[data-testid="node-signature-table"]').textContent) && !/changed since/.test(document.querySelector('[data-testid="node-signature-table"]').textContent));
  await page.click('[data-testid="node-close"]');                  // let go: the marker goes with it
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await save(page, "w3_signed");
  await page.close();
});

await test("W3: someone who is not the node's engineer is refused by name, and cannot sign", async () => {
  const page = await openPage(ctxA, ASSIGNED, SECOND);
  await goNode(page, E.node);
  await page.waitForSelector('[data-testid="node-notyours"]');
  const t = await txt(page, '[data-testid="node-notyours"]');
  ok(/written by Test Engineer/.test(t) && /Test Second is registered in fdir but is not its node engineer/.test(t), t);
  ok(!(await page.$('[data-testid="node-edit-open"]')), "no way in");
  await page.close();
});

// ------------------------------------------------------------------ a second writer
await test("a second writer is stopped by the name of the one who holds the node, and sees who", async () => {
  const a = await openPage(ctxA, ASSIGNED, ENG);
  await goNode(a, E.node);
  await a.click('[data-testid="node-edit-open"]');
  await a.waitForSelector('[data-testid="node-save"]');
  // the same browser, another tab: the lock stops it
  const tab = await openPage(ctxA, ASSIGNED, ENG);
  await goNode(tab, E.node);
  await tab.click('[data-testid="node-edit-open"]');
  await tab.waitForSelector('[data-testid="node-held"]');
  ok(/another tab of this browser/.test(await txt(tab, '[data-testid="node-held"]')), await txt(tab, '[data-testid="node-held"]'));
  await tab.close();
  // another computer: Drive brings the marker; the same person, the same key, another session
  const files = await a.evaluate(() => window.__dump());
  const ctxB = await newContext();
  const b = await openPage(ctxB, files, ENG);
  await goNode(b, E.node);
  await b.click('[data-testid="node-edit-open"]');
  await b.waitForSelector('[data-testid="node-held"]');
  const t = await txt(b, '[data-testid="node-held"]');
  ok(/Test Engineer has fdir_sensor_health open for editing since/.test(t) && /last seen/.test(t) && /One person writes a node at a time/.test(t), t);
  ok(!(await b.$('[data-testid="node-save"]')), "no editor for the second writer");
  const same = await b.evaluate(async (id) => (await window.__sha(`groups/fdir/nodes/${id}.node.tndb`)), E.node);
  const orig = await a.evaluate(async (id) => (await window.__sha(`groups/fdir/nodes/${id}.node.tndb`)), E.node);
  ok(same === orig, "the node file is as it was");
  // the first lets go: the marker goes, and a computer that sees that can write
  await a.click('[data-testid="node-close"]');
  await a.waitForSelector('[data-testid="node-edit-open"]');
  ok(!(await a.evaluate((id) => window.__has(`groups/fdir/nodes/${id}.node.tndb.editing`), E.node)), "the marker is gone when it is let go");
  const after = await a.evaluate(() => window.__dump());
  const c = await openPage(ctxB, after, ENG);
  await goNode(c, E.node);
  await c.click('[data-testid="node-edit-open"]');
  await c.waitForSelector('[data-testid="node-save"]');
  await c.click('[data-testid="node-close"]');
  await b.close(); await c.close(); await a.close(); await ctxB.close();
});

// ------------------------------------------------------------------ the installed app: the same writes through its routes
async function openApp(context, who, drive = E.app.drive) {
  const page = await context.newPage();
  lastPage = page;
  opened.push(page);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url()) && !r.url().startsWith(E.app.url)) outside.push(r.url()); });
  await page.goto(E.app.url);
  await page.evaluate(() => window.tnShell.ready);
  await page.fill('[data-testid="drive-path"]', drive);
  await page.click('[data-testid="build-design"]');
  // the app may already hold a design: its header shows before the build ends, and the build's render resets the tabs
  await page.waitForFunction(() => window.tnShell.mode === "app" && !window.tnShell.app.building && document.querySelector('[data-testid="design-header"]'));
  if (who) await unlock(page, who);
  return page;
}

await test("the installed app: the same screens write the drive through the app's routes, and a second writer is stopped there too", async () => {
  const owner = await openApp(ctxA, OWNER);
  await goSystem(owner);
  const s = (id, v) => owner.fill(`[data-testid="${id}"]`, v);
  await s("start-id", E.start.id);
  await s("start-label", E.start.label);
  await s("start-team", E.start.team);
  await s("start-mounts", `${E.blocks.on} | ${E.start.via} | 1`);
  await owner.selectOption('[data-testid="start-parent"]', E.start.parent);
  await owner.click('[data-testid="start-apply"]');
  await owner.waitForSelector('[data-testid="system-done"]');
  ok(/power is started/.test(await txt(owner, '[data-testid="system-done"]')), "a group started through the routes");
  await owner.selectOption('[data-testid="assign-node"]', E.node);
  await owner.selectOption('[data-testid="assign-engineer"]', ENG.name);
  await owner.click('[data-testid="assign-apply"]');
  await owner.waitForFunction(() => /fdir_sensor_health is Test Engineer/.test(document.querySelector('[data-testid="system-done"]')?.textContent || ""));
  ok(/fdir_sensor_health is Test Engineer's/.test(await txt(owner, '[data-testid="system-done"]')), "a node given through the routes");
  // the node engineer writes it
  const page = await openApp(ctxA, ENG);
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
  // another computer: the marker on the drive stops the second writer by name
  const ctxB = await newContext();
  const b = await openApp(ctxB, ENG);
  await goNode(b, E.node);
  await b.click('[data-testid="node-edit-open"]');
  await b.waitForSelector('[data-testid="node-held"]');
  ok(/Test Engineer has fdir_sensor_health open for editing since/.test(await txt(b, '[data-testid="node-held"]')), await txt(b, '[data-testid="node-held"]'));
  await b.close(); await ctxB.close();
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
});

await test("the installed app: W1 the owner sets the frame and mounts through the app's routes: the impact first, what stops it named, one revision", async () => {
  // S8.15: a drive of its own (E.app.frame), so the group file holds this change alone for tests/test_pages.py to judge
  const page = await openApp(ctxA, OWNER, E.app.frame);
  await goSystem(page);
  const still = await page.inputValue('[data-testid="sys-mounts"]');
  ok(/^gq \|/.test(still), `the mount it has is shown: ${still}`);
  ok(/Nothing is changed/.test(await txt(page, '[data-testid="sys-impact"]')) && await page.isDisabled('[data-testid="sys-apply"]'), "nothing changed, nothing to write");
  await page.fill('[data-testid="sys-mounts"]', `${still}\nno_such_block | something | 1`);
  let t = await txt(page, '[data-testid="sys-impact"]');
  ok(/no_such_block is no block of today's design/.test(t) && /Stops it/.test(t) && await page.isDisabled('[data-testid="sys-apply"]'), t);
  await page.selectOption('[data-testid="sys-deputy"]', E.frame.deputy);
  await page.uncheck('[data-testid="sys-checker"] input');
  await page.fill('[data-testid="sys-base"]', E.frame.base);
  await page.fill('[data-testid="sys-mounts"]', `${still}\n${E.blocks.on} | ${E.blocks.via} | ${E.blocks.version}`);
  t = await txt(page, '[data-testid="sys-impact"]');
  ok(t.includes(`Mounts on ${E.blocks.on}`) && t.includes("groups/fdir/fdir.group.tndb (one new revision)") && !/Stops it/.test(t), t);
  await page.click('[data-testid="sys-apply"]');
  await page.waitForSelector('[data-testid="system-done"]');
  ok(/fdir's frame is set/.test(await txt(page, '[data-testid="system-done"]')), "said");
});

await ctxA.close();
await browser.close();
const bad = outside.filter(Boolean);
if (errors.length || bad.length) { failed++; console.log(`FAIL page errors / outside requests: ${JSON.stringify([...errors, ...bad].slice(0, 5))}`); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
