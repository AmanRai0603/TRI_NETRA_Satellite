// reviewers.test.mjs -- the reviewers list on the Review screen (D7; design/js/reviewers.js), in Chromium, from file://, on a copy of the
// example group's drive, driven with its test keys: a key on neither the registry nor the list sees why it may not add; the programme
// manager (Test Owner) picks Test Engineer's key file, reads its fingerprint and adds them as a design reviewer; Test Engineer, opening
// the drive again, sees the row hold and may add a reviewer in turn. What the page wrote is taken out into EXPECT.out/<step>/ for
// tests/test_reviewers_screen.py to hold to the library (tndb add-reviewer accepts a row signed by the reviewer the page added).
//
//   node tests/browser/reviewers.test.mjs PAGE.html EXPECT.json
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
const opened = [];
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 600 s")), 600000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) {
    failed++; console.log(`FAIL ${name}: ${e.stack || e}`);
    const last = opened.at(-1);
    if (last) console.log((await last.evaluate(() => document.querySelector('[data-testid="screen"]')?.innerText || document.body.innerText).catch(() => "")).slice(0, 3000));
  }
  finally { for (const p of opened.splice(0)) await p.close().catch(() => {}); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const ctxA = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
ctxA.setDefaultTimeout(90000);
await ctxA.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork", "system", "node-edit", "contract", "seal"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); for (const k of ["home", "learn", "connections", "cases_scenarios", "visualise", "matlab", "edit", "review"]) localStorage.setItem(`trinetra.tour.screen-${k}`, "seen"); } catch (e) { /* none */ } });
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

async function openPage(files, who) {
  const page = await ctxA.newPage();
  opened.push(page);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  await putDrive(page, "the-drive", files);
  await page.evaluate(() => window.tnShell.openDrive(window.__drive));
  await page.waitForSelector('[data-testid="design-header"]');
  await page.click('[data-tab="My work"]');
  await page.setInputFiles('input[data-testid="open-key"]', who.key);
  await page.fill('[data-testid="key-passphrase"]', who.passphrase);
  await page.click('[data-testid="key-unlock"]');
  await page.waitForSelector('[data-testid="who"]');
  return page;
}
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, " ").trim();
const show = async (page, id) => { await page.click(`[data-testid="rail-${id}"]`); await page.waitForSelector(`[data-testid="screen"][data-screen="${id}"]`); };
async function keep(page, step) {
  const files = await page.evaluate(() => window.__dump());
  const dir = path.join(E.out, step);
  for (const [rel, b64] of Object.entries(files)) { const p = path.join(dir, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, Buffer.from(b64, "base64")); }
  return files;
}

const [OWNER, ENG] = [E.keys.owner, E.keys.engineer];
let STATE = walk(E.drive);

await test("a key on neither the registry nor the list sees the list and why it may not add", async () => {
  const page = await openPage(STATE, ENG);
  await show(page, "review");
  await page.waitForSelector('[data-testid="reviewers-list"]');
  ok(await page.$('[data-testid="reviewer-design-Test Owner"]'), "Test Owner is on the list");
  ok(/holds/.test(await txt(page, '[data-testid="reviewers-list"]')), "the row holds");
  ok(/neither the programme manager's nor a reviewer's/.test(await txt(page, '[data-testid="reviewers-add-why"]')), "why not");
  ok(!(await page.$('[data-testid="reviewers-add-button"]')), "no add button");
});

await test("the programme manager adds Test Engineer as a design reviewer from their key file", async () => {
  const page = await openPage(STATE, OWNER);
  await show(page, "review");
  await page.waitForSelector('[data-testid="reviewers-add-button"]');
  ok(await page.$eval('[data-testid="reviewers-add-button"]', (b) => b.disabled), "nothing to add before a key file is picked");
  await page.setInputFiles('input[data-testid="reviewers-key"]', ENG.key);
  await page.waitForSelector('[data-testid="reviewers-person"]');
  const who = await txt(page, '[data-testid="reviewers-person"]');
  ok(who.includes("Test Engineer") && who.includes(E.engineerFingerprint), `the name and the fingerprint to read back: ${who}`);
  await page.selectOption('[data-testid="reviewers-kind"]', "design");
  await page.click('[data-testid="reviewers-add-button"]');
  await page.waitForSelector('[data-testid="reviewer-design-Test Engineer"]');
  ok(/is on the list as a design reviewer, signed by Test Owner/.test(await txt(page, '[data-testid="reviewers-msg"]')), "added");
  STATE = await keep(page, "added");
});

await test("Test Engineer opens the drive again: their row holds and they may add a reviewer", async () => {
  const page = await openPage(STATE, ENG);
  await show(page, "review");
  await page.waitForSelector('[data-testid="reviewers-add-button"]');
  ok(/You add as Test Engineer \(design reviewer\)/.test(await txt(page, '[data-testid="reviewers-add"]')), "as a design reviewer");
  const rows = await txt(page, '[data-testid="reviewers-list"]');
  ok(!/does not hold/.test(rows), rows);
});

await test("nothing failed and nothing was fetched from outside", async () => {
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  ok(!outside.length, `fetched from outside: ${outside.join(" ")}`);
});

console.log(`reviewers: ${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed ? 1 : 0);
