// datain.test.mjs -- bringing data in (docs/OPERATING_2_0.md section 7) and the eight ease-of-use points (section 8): S8.13 in
// docs/S8_INVENTORY.md, in Chromium, from file://, on a copy of the example group's drive, driven with its test keys:
//   section 7   a formula typed as written becomes the method (inputs found, units asked, the equation drawn, the units checked); a worked
//               example pasted and a CSV of one's own results dropped become test vectors in SI, marked with their source; a source file
//               and a script kept beside the node; a number with its unit and a range typed into a stated node; a similar node offered; a
//               customer's case CSV checked by line and key and written to the drive's cases/
//   section 8   1 it opens on My work, on the one next step; 2 a node names its next step; 3 checks and test vectors in plain words, no
//               rule code; 4 the node worked out live in today's design as it is typed; 5 every import one change Undo takes back, a
//               refusal changes nothing; 6 no developer step number on a screen; 7 examples in the fields, Help on the screen's guide;
//               8 a browser that cannot open folders, and a design opened on its own, are told so with what to do
// What the page wrote goes to EXPECT.out/<scenario>/ for tests/test_pages.py (class DataInBrowser) to hold to the repository's own
// tools (tndb check, the interpreter run on the page's method and vectors, tools/design_build.py); this file judges what the screens say.
//
//   node tests/browser/datain.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { drive, assigned, out, design, keys: {owner, engineer}, node, declared, csv, badCsv, results, pdf, script, exe }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { appDrive } from "./app_drive.mjs";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0, lastPage = null;
const opened = [];                                    // every page a test opened: closed when it ends, so a failure holds nothing for the next
async function test(name, fn) {
  if (process.env.DATAIN_ONLY && !name.includes(process.env.DATAIN_ONLY)) return;
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 600 s")), 600000))]); passed++; console.log(`PASS ${E.installed ? "[installed] " : ""}${name}`); }
  catch (e) {
    failed++; console.log(`FAIL ${E.installed ? "[installed] " : ""}${name}: ${e.stack || e}`);
    if (process.env.DATAIN_DEBUG) console.log("page errors:", JSON.stringify(errors.slice(0, 5)));
    if (process.env.DATAIN_DEBUG && lastPage) console.log("refused:", await lastPage.evaluate(() => document.querySelector('[data-testid="refused"]')?.innerText || "-").catch(() => "?"), "| status:", await lastPage.evaluate(() => document.querySelector('[data-testid="status"]')?.innerText || "-").catch(() => "?"));
    if (process.env.DATAIN_DEBUG && lastPage) console.log((await lastPage.evaluate(() => document.querySelector('[data-testid="workspace"]')?.innerText || document.body.innerText).catch(() => "")).slice(0, 2500));
  }
  finally { for (const p of opened.splice(0)) await p.close().catch(() => {}); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const newContext = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
  ctx.setDefaultTimeout(Number(process.env.DATAIN_TIMEOUT || 90000));
  await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork", "system", "system-edit", "node-edit", "data-in"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });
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

// S8.15: E.installed runs these tests in the installed app, on folders holding the same files (tests/browser/app_drive.mjs)
const A = E.installed ? appDrive(E) : null;
async function openPage(context, files, who) {
  const page = await context.newPage();
  lastPage = page;
  opened.push(page);
  page.on("pageerror", (e) => errors.push(e.message + " " + (e.stack || "").split("\n").slice(1, 4).join(" | ")));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url()) && !(A && r.url().startsWith(E.app.url))) outside.push(r.url()); });
  if (A) {
    await A.open(page, A.put(files));
    if (who) await unlock(page, who);
    return page;
  }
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
const dumpOf = (page) => (A ? A.dump(A.dir(page)) : page.evaluate(() => window.__dump()));
const has = (page, rel) => (A ? A.has(A.dir(page), rel) : page.evaluate((r) => window.__has(r), rel));
async function save(page, scenario) {
  const files = await dumpOf(page);
  const dir = path.join(E.out, scenario);
  for (const [rel, b64] of Object.entries(files)) { const p = path.join(dir, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, Buffer.from(b64, "base64")); }
}
const goSystem = async (page) => { await page.click('[data-tab="System"]'); await page.waitForSelector('[data-testid="sys-group"]'); };
const goNode = async (page, id) => { await page.evaluate((id) => { window.location.hash = `#node=${encodeURIComponent(id)}`; }, id); await page.waitForSelector('[data-testid="node-edit"]'); };

const BASE = walk(E.drive);
const ASSIGNED = walk(E.assigned);
const ENG = E.keys.engineer;
const STEP = /\bS8\.\d+[a-z]?\b/;                                    // the plan's steps for the application: never on a screen people read (a design's own revision names, S7.19, are its record)
const CODE = /\b[A-Z]\d\d\b/;                                         // a rule code: never in a check's words
const nextStep = (page) => txt(page, '[data-testid="node-next-step"]');
const settle = (page) => page.waitForFunction(() => !document.querySelector('[data-testid="node-edit-refused"]'));
async function openNode(page, id) {
  await goNode(page, id);
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
}
const vectors = (page) => page.$$eval('[data-testid="node-tryit"] li', (li) => li.map((x) => x.textContent.replace(/\s+/g, " ").trim()));
const done = async (page, before) => { await page.waitForFunction((b) => { const d = document.querySelector('[data-testid="di-done"]'); return d && d.textContent !== b; }, before || ""); };
const doneText = async (page) => (await page.$('[data-testid="di-done"]')) ? txt(page, '[data-testid="di-done"]') : "";

// ------------------------------------------------------------------ 8.1, 8.2: My work first, one next step
await test("8.1 it opens on My work, and once the key is open, on the one next step, named, with the node a click away", async () => {
  const page = await openPage(ctxA, ASSIGNED);
  ok(await page.getAttribute('[data-tab="My work"]', "aria-selected") === "true", "My work is the workspace it opens on");
  await unlock(page, ENG);
  await page.waitForSelector('[data-testid="mywork-next"]');
  const t = await txt(page, '[data-testid="mywork-next"]');
  ok(/Your next step:/.test(t) && new RegExp(`${E.node}|${E.declared}`).test(t), t);
  ok(!STEP.test(await txt(page, '[data-testid="mywork"]')), "no developer step number in My work");
  await page.click('[data-testid="mywork-next-open"]');
  await page.waitForSelector('[data-testid="node-edit"]');
  ok(/#node=/.test(page.url()), page.url());
  await page.close();
});

// ------------------------------------------------------------------ section 7 on a computed node, with 8.2 to 8.5 and 8.7
await test("7 a formula, a worked example, a CSV of results, a source and a script; 8.2 to 8.5 and 8.7 on the node being written", async () => {
  const page = await openPage(ctxA, ASSIGNED, ENG);
  await openNode(page, E.node);
  // 8.2 and 8.3: one next step, named; each check in plain words, its rule code kept out of sight for the tools
  const bad = Number(/(\d+) check/.exec(await txt(page, '[data-testid="node-problems"]'))[1]);
  ok(await nextStep(page) === `Fix ${bad} check${bad === 1 ? "" : "s"}`, await nextStep(page));
  const lis = await page.$$eval('[data-testid="node-problems"] li', (li) => li.map((x) => [x.textContent.replace(/\s+/g, " ").trim(), x.getAttribute("data-check")]));
  ok(lis.length && lis.every(([t, c]) => !CODE.test(t) && /^[A-Z]\d\d \w+$/.test(c)), JSON.stringify(lis.slice(0, 4)));
  // 8.7: the fields show an example of what goes in them
  await page.click('[data-testid="node-steps"] [data-tab="Theory and equations"]');
  ok(((await page.getAttribute('[data-testid="f-relation.expression"]', "placeholder")) || "").length > 0, "the relation's example");
  ok((await page.getAttribute('[data-testid="di-formula"]', "placeholder")) === "y = a * x^2 + b", "the formula's example");
  // 8.7: Help opens on the guide for this screen
  await page.click('[data-testid="help"]');
  await page.waitForSelector('[data-testid="manual-page"]');
  ok(/^Bringing data in/.test(await txt(page, '[data-testid="manual-page"]')), (await txt(page, '[data-testid="manual-page"]')).slice(0, 80));
  await page.keyboard.press("Escape");
  // 8.4: the node worked out in today's design, before anything is typed
  await page.waitForSelector('[data-testid="node-live-answer"]');
  ok(/^Its answer in today's design: /.test(await txt(page, '[data-testid="node-live-answer"]')), "the live answer");
  // 7, row 1: the formula as written. Its inputs found and drawn, each unit asked; units that do not agree are named
  await page.fill('[data-testid="di-formula"]', "T = 0.5 * rho * v^2 * Cd * A * d");
  await page.waitForSelector('[data-testid="di-formula-inputs"]');
  ok(/it reads rho, v, Cd, A, d/.test(await txt(page, '[data-testid="di-formula-inputs"]')), await txt(page, '[data-testid="di-formula-inputs"]'));
  ok(await page.$eval('[data-testid="di-formula-drawn"]', (x) => [...x.querySelectorAll("sup")].map((s) => s.textContent).join(",")) === "2", "v squared, drawn");
  ok(await page.isDisabled('[data-testid="di-formula-apply"]'), "not before each unit is given");
  for (const [n, u] of [["rho", "kg/m^3"], ["v", "m/s"], ["Cd", "1"], ["A", "m^2"], ["d", "m"]]) await page.fill(`[data-testid="di-unit-${n}"]`, u);
  if (await page.$('[data-testid="di-unit-answer"]')) await page.fill('[data-testid="di-unit-answer"]', "N");
  await page.waitForSelector('[data-testid="di-formula-refused"]');
  ok(/do not agree/.test(await txt(page, '[data-testid="di-formula-refused"]')), await txt(page, '[data-testid="di-formula-refused"]'));
  ok(await page.isDisabled('[data-testid="di-formula-apply"]'), "units that do not agree are not taken");
  // the answer's unit chosen where the node keeps it; the formula typed stays
  await page.click('[data-testid="node-steps"] [data-tab="Inputs and output"]');
  await page.selectOption('[data-testid="f-output.unit"]', "NewtonMetre");
  await settle(page);
  await page.waitForFunction(() => /The method checks/.test(document.querySelector('[data-testid="di-formula-check"]').textContent));
  await page.click('[data-testid="di-formula-apply"]');
  await done(page);
  await page.click('[data-testid="node-steps"] [data-tab="Pseudocode"]');
  const code = await page.inputValue('[data-testid="f-code.pseudocode"]');
  ok(/-> T: real\[N m\]/.test(code) && /T = 0\.5 \* rho \* v\^2 \* Cd \* A \* d/.test(code), code);
  // 8.4: its answer in today's design moved with the method; nothing is written to the design
  // (the example design flies this node as a run model, so the health map gives it no one value, with the new method as before: the
  // live view says so, and that no other node or closure moves; a node that moves another is shown on the regression design in
  // tests/js/data_in.test.mjs)
  await settle(page);
  const liveAfter = await txt(page, '[data-testid="node-live-answer"]');
  ok(/none yet/.test(liveAfter) && /so it has no one value/.test(liveAfter), liveAfter);
  ok(/No other node moves/.test(await txt(page, '[data-testid="node-live-nodes"]')) && /No closure moves/.test(await txt(page, '[data-testid="node-live-closures"]')), "nothing moves");
  // 7, row 3: a worked example pasted, with a units row; each number to SI, tried on the method at once
  await page.fill('[data-testid="di-table-source"]', "wertz1978");
  await page.fill('[data-testid="di-table-where"]', "p. 573, example 17-1");
  await page.fill('[data-testid="di-table"]', "rho\tv\tCd\tA\td\tT\tq\n1e-12\t7600\t2.2\t0.03\t0.05\t9.5304e-8\t1\n");
  await page.waitForSelector('[data-testid="di-table-refused"]');
  ok(/column q is neither an input/.test(await txt(page, '[data-testid="di-table-refused"]')), await txt(page, '[data-testid="di-table-refused"]'));
  ok(await page.isDisabled('[data-testid="di-table-apply"]'), "a table that does not fit is not taken");
  await page.fill('[data-testid="di-table"]', "rho\tv\tCd\tA\td\tT\nkg/m^3\tkm/s\t1\tcm^2\tmm\tuN m\n1e-12\t7.6\t2.2\t300\t50\t0.095304\n");
  await page.waitForFunction(() => /agrees/.test((document.querySelector('[data-testid="di-table-tried"]') || {}).textContent || ""));
  let before = await doneText(page);
  await page.click('[data-testid="di-table-apply"]');
  await done(page, before);
  const v1 = await vectors(page);
  ok(v1.length === 1 && /Test vector v1 expects 9\.5304e-8 N m and the method gives 9\.5304e-8 N m: it agrees/.test(v1[0]), JSON.stringify(v1));
  // 8.5: what was brought in is one change, which Undo takes back and Redo puts back
  await page.click('[data-testid="node-undo"]');
  await page.waitForFunction(() => !document.querySelector('[data-testid="node-tryit"] li'));
  await page.click('[data-testid="node-redo"]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="node-tryit"] li').length === 1);
  // 7, row 4: results from one's own tool, as a CSV file, in the method's own units
  await page.selectOption('[data-testid="di-table-how"]', "results");
  await page.fill('[data-testid="di-table-source"]', "drag_check");
  await page.fill('[data-testid="di-table-where"]', "drag_check.m, the run of 3 December");
  await page.setInputFiles('input[data-testid="di-table-file"]', E.results);
  await page.waitForFunction(() => /2 test vector/.test((document.querySelector('[data-testid="di-table-preview"]') || {}).textContent || ""));
  before = await doneText(page);
  await page.click('[data-testid="di-table-apply"]');
  await done(page, before);
  ok((await vectors(page)).length === 3, JSON.stringify(await vectors(page)));
  // 7, rows 4 and 7: a source beside the node, the script kept as the record; a file it does not keep, refused with nothing changed
  before = await doneText(page);
  await page.setInputFiles('input[data-testid="di-source-file"]', E.pdf);
  await done(page, before);
  ok(/datasheet\.pdf/.test(await txt(page, '[data-testid="di-sources"]')), await txt(page, '[data-testid="di-sources"]'));
  before = await doneText(page);
  await page.setInputFiles('input[data-testid="di-source-file"]', E.script);
  await done(page, before);
  ok(/drag_check\.m/.test(await txt(page, '[data-testid="di-sources"]')), await txt(page, '[data-testid="di-sources"]'));
  const status = await txt(page, '[data-testid="node-status"]');
  await page.setInputFiles('input[data-testid="di-source-file"]', E.exe);
  await page.waitForSelector('[data-testid="di-source-refused"]');
  ok(/run\.exe/.test(await txt(page, '[data-testid="di-source-refused"]')), await txt(page, '[data-testid="di-source-refused"]'));
  ok(await txt(page, '[data-testid="node-status"]') === status, "a refusal changes nothing");
  // 8.2: saved, the next step names what follows
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  ok(/^(Fix \d+ checks?|Sign revision \d+)$/.test(await nextStep(page)), await nextStep(page));
  ok(!STEP.test(await txt(page, '[data-testid="workspace"]')), "no developer step number on the node's page");
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await save(page, "datain_node");
  await page.close();
});

// ------------------------------------------------------------------ section 7 on a stated node: a number with its unit, a range
await test("7 a number with its unit and its source, a unit of another kind refused, a range; a similar node offered", async () => {
  const page = await openPage(ctxA, ASSIGNED, ENG);
  await openNode(page, E.declared);
  await page.click('[data-testid="node-steps"] [data-tab="Inputs and output"]');
  await page.selectOption('[data-testid="f-output.unit"]', "Metre");
  await settle(page);
  await page.fill('[data-testid="di-value"]', "550 s");
  await page.waitForSelector('[data-testid="di-value-refused"]');
  ok(/s is a time, and this node answers in Metre \(m\), a length/.test(await txt(page, '[data-testid="di-value-refused"]')), await txt(page, '[data-testid="di-value-refused"]'));
  ok(await page.isDisabled('[data-testid="di-value-apply"]'), "not taken");
  await page.fill('[data-testid="di-value"]', "550 km; Wertz 1978, p. 41");
  await page.waitForFunction(() => /550000 m, converted from km; its source: Wertz 1978, p\. 41/.test(document.querySelector('[data-testid="di-value-read"]').textContent));
  await page.click('[data-testid="di-value-apply"]');
  await done(page);
  const before = await doneText(page);
  await page.fill('[data-testid="di-value"]', "500 to 600 km");
  await page.waitForFunction(() => /an open value, from 500000 m to 600000 m/.test(document.querySelector('[data-testid="di-value-read"]').textContent));
  await page.click('[data-testid="di-value-apply"]');
  await page.waitForFunction(() => /a range typed/.test((document.querySelector('[data-testid="di-done"]') || {}).textContent || ""));
  ok(before !== await doneText(page), "the range is its own change");
  const sim = await page.$$eval('[data-testid="di-similar"] option', (o) => o.map((x) => x.value));
  ok(sim.includes("fdir_safe_mode") && !sim.includes(E.declared), JSON.stringify(sim));
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await save(page, "datain_value");
  await page.close();
});

// ------------------------------------------------------------------ section 7, row 10: a customer's case CSV
await test("7 a customer's case CSV: refused by line and key when it is not the format, written to cases/ when it is, never twice", async () => {
  const page = await openPage(ctxA, BASE, ENG);
  await page.click('[data-tab="System"]');
  await page.waitForSelector('[data-testid="case-in-text"]');
  await page.setInputFiles('input[data-testid="case-in-file"]', E.badCsv);
  await page.waitForSelector('[data-testid="case-in-problems"]');
  const p = await txt(page, '[data-testid="case-in-problems"]');
  ok(/line 7: req\.ape: the unit is Radian, the format's is Degree/.test(p), p);
  ok(await page.isDisabled('[data-testid="case-in-apply"]'), "not taken");
  await page.setInputFiles('input[data-testid="case-in-file"]', E.csv);
  await page.waitForSelector('[data-testid="case-in-ok"]');
  ok(/ais_customer: the fixed format, every line/.test(await txt(page, '[data-testid="case-in-ok"]')), await txt(page, '[data-testid="case-in-ok"]'));
  await page.click('[data-testid="case-in-apply"]');
  await page.waitForSelector('[data-testid="case-in-done"]');
  ok(await has(page, "cases/ais_customer.tncase"), "written to the drive's cases");
  await page.setInputFiles('input[data-testid="case-in-file"]', E.csv);
  await page.waitForSelector('[data-testid="case-in-problems"]');
  ok(/ais_customer is already a case on the drive/.test(await txt(page, '[data-testid="case-in-problems"]')), await txt(page, '[data-testid="case-in-problems"]'));
  await save(page, "datain_case");
  await page.close();
});

// ------------------------------------------------------------------ section 7, row 2: a lookup table, a catalogue part's figures
await test("7 a lookup table from a datasheet: a catalogue part's figures, each in SI with its source; a figure without its unit and a part given twice refused by name", async () => {
  const page = await openPage(ctxA, ASSIGNED, ENG);
  await openNode(page, E.node);
  await page.waitForSelector('[data-testid="di-lookups"]');
  ok(/holds no lookup table yet/.test(await txt(page, '[data-testid="di-lookups"]')), await txt(page, '[data-testid="di-lookups"]'));
  await page.fill('[data-testid="di-lookup-name"]', E.lookup.name);
  await page.fill('[data-testid="di-lookup-source"]', E.lookup.source);
  await page.fill('[data-testid="di-lookup-where"]', E.lookup.where);
  for (const [bad, why] of E.lookup.refused) {
    await page.fill('[data-testid="di-lookup"]', bad);
    await page.waitForFunction((w) => (document.querySelector('[data-testid="di-lookup-refused"]') || {}).textContent?.includes(w), why);
    ok(await page.isDisabled('[data-testid="di-lookup-apply"]'), `refused, not taken: ${why}`);
  }
  await page.fill('[data-testid="di-lookup"]', E.lookup.text);
  await page.waitForSelector('[data-testid="di-lookup-rows"]');
  const prev = await txt(page, '[data-testid="di-lookup-preview"]');
  ok(/A lookup table of 2 row\(s\), by part/.test(prev) && /h in kg m\^2 s\^-1 \(given in mN m s\)/.test(prev) && /0\.00177/.test(prev), prev);
  const status = await txt(page, '[data-testid="node-status"]');
  await page.click('[data-testid="di-lookup-apply"]');
  await done(page);
  ok(/a lookup table brought in: /.test(await doneText(page)), await doneText(page));
  ok(await txt(page, '[data-testid="node-status"]') !== status, "one change, kept until saved");
  await page.waitForFunction((n) => (document.querySelector('[data-testid="di-lookups"]') || {}).textContent?.includes(n), E.lookup.name);
  ok(new RegExp(`${E.lookup.parts.join(", ")}`).test(await txt(page, '[data-testid="di-lookups"]')), await txt(page, '[data-testid="di-lookups"]'));
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await save(page, "datain_lookup");
  await page.close();
});

// ------------------------------------------------------------------ 8.4 live: the node's bindings changed, and a closure that moves
await test("8.4 live: an input bound to another node, said in words, and the closure it decides moves from pass to fail, before anything is saved", async () => {
  const page = await openPage(ctxA, walk(E.closure.drive), ENG);
  await openNode(page, E.closure.node);
  await page.selectOption('[data-testid="node-live-case"]', E.closure.case);
  await page.waitForSelector('[data-testid="node-live-answer"]');
  ok(/No closure moves/.test(await txt(page, '[data-testid="node-live-closures"]')), "nothing typed, nothing moves");
  await page.click('[data-testid="node-steps"] [data-tab="Inputs and output"]');
  await page.fill('[data-testid="f-inputs"]', E.closure.inputs);
  await page.locator('[data-testid="f-inputs"]').blur();
  await page.waitForSelector('[data-testid="node-live-inputs"]');
  const said = await txt(page, '[data-testid="node-live-inputs"]');
  ok(said.includes(E.closure.said), said);
  await page.waitForFunction((k) => (document.querySelector('[data-testid="node-live-closures"]') || {}).textContent?.includes(k), E.closure.kpi);
  const cl = await txt(page, '[data-testid="node-live-closures"]');
  ok(new RegExp(`${E.closure.kpi}.*pass \\(whole\\).*fail \\(fails\\)`).test(cl), cl);
  ok(/Its answer in today's design: 400/.test(await txt(page, '[data-testid="node-live-answer"]')), await txt(page, '[data-testid="node-live-answer"]'));
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await save(page, "datain_live");
  await page.close();
});

// ------------------------------------------------------------------ 8.6 one vocabulary, 8.8 where people are
await test("8.6 no workspace shows a developer's step number", async () => {
  const page = await openPage(ctxA, ASSIGNED, ENG);
  for (const w of ["My work", "Node", "System", "Programme", "Explore"]) {
    await page.click(`[data-tab="${w}"]`);
    await page.waitForTimeout(500);
    const t = await txt(page, '[data-testid="workspace"]');
    ok(!STEP.test(t), `${w}: ${(STEP.exec(t) || [""])[0]} in ${t.slice(Math.max(0, t.search(STEP) - 80), t.search(STEP) + 40)}`);
  }
  await page.close();
});

if (!A) await test("8.8 a browser that cannot open folders, and a design opened on its own, say so with what to do", async () => {   // the page's alone: installed, the app opens the drive by its path
  const ctx = await newContext();
  await ctx.addInitScript(() => { delete window.showDirectoryPicker; });
  const page = await ctx.newPage();
  opened.push(page);
  page.on("pageerror", (e) => errors.push(e.message + " " + (e.stack || "").split("\n").slice(1, 4).join(" | ")));
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  ok(/This browser cannot open folders\. Open a design\.tndb instead, or use Chrome or Edge to open a drive folder\./.test(await txt(page, "main")), (await txt(page, "main")).slice(0, 300));
  await page.setInputFiles('input[data-testid="open-file"]', E.design);
  await page.waitForSelector('[data-testid="design-header"]');
  await page.evaluate((id) => { window.location.hash = `#node=${encodeURIComponent(id)}`; }, E.node);
  await page.waitForSelector('[data-testid="node-edit"]');
  ok(/can be read, not written/.test(await txt(page, '[data-testid="node-edit"]')), await txt(page, '[data-testid="node-edit"]'));
  await page.close(); await ctx.close();
});

await ctxA.close();
await browser.close();
const bad = outside.filter(Boolean);
if (errors.length || bad.length) { failed++; console.log(`FAIL page errors / outside requests: ${JSON.stringify([...errors, ...bad].slice(0, 5))}`); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
