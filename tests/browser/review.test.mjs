// review.test.mjs -- the Edit and Review screens together (docs/PLAN_3_0.md D3, D4), in Chromium, from file://, on a copy of the example
// group's drive with fdir's nodes signed by Test Engineer, driven with the example group's test keys:
//   the engineer drafts a proposal on gq_3 and shares it with Test Owner (the drive's first design reviewer); a second person shares
//   another on gq_3; the reviewer sees both in the queue, flagged as overlapping, and asks the engineer for changes; the engineer
//   continues it as version 2 from the Edit screen and shares it; the reviewer accepts it, which signs the files it changes and seals fdir.
// What the page wrote is taken out into EXPECT.out/<step>/ for tests/test_review_screen.py to hold to the repository's own checks (the
// exact files written, tndb verify-seal, tools/release.py); this file judges what the screens say.
//
//   node tests/browser/review.test.mjs PAGE.html EXPECT.json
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
async function propose(page, { value, note, title }) {
  await show(page, "edit");
  await page.waitForSelector('[data-testid="edit-path"]');
  await page.selectOption('[data-testid="edit-node"]', "gq_3");
  await page.waitForSelector('[data-testid="edit-before"]');
  await page.fill('[data-testid="edit-after"]', value);
  await page.fill('[data-testid="edit-note"]', note);
  if (title) await page.fill('[data-testid="edit-title"]', title);
  if (await page.$('select[data-testid="edit-reviewer"]')) await page.selectOption('[data-testid="edit-reviewer"]', "Test Owner");
  await page.waitForFunction(() => !document.querySelector('[data-testid="edit-share"]').disabled);
  await page.click('[data-testid="edit-share"]');
  await page.waitForSelector('[data-testid="edit-done"]');
  return txt(page, '[data-testid="edit-done"]');
}
async function openProposal(page, title) {
  await show(page, "review");
  await page.waitForSelector('[data-testid="review-queue"]');
  const rows = await page.$$eval('[data-testid^="review-row-"]', (xs) => xs.map((x) => [x.getAttribute("data-testid").slice("review-row-".length), x.textContent]));
  const hit = rows.find(([, t]) => t.includes(title));
  ok(hit, `${title} is in the queue: ${JSON.stringify(rows)}`);
  await page.click(`[data-testid="review-row-${hit[0]}"]`);
  await page.waitForSelector('[data-testid="review-detail"]');
  return hit[0];
}

const [OWNER, ENG, SECOND] = [E.keys.owner, E.keys.engineer, E.keys.second];
let STATE = walk(E.drive), ID = null;

await test("the engineer drafts a proposal on gq_3 and shares it with the design reviewer", async () => {
  const page = await openPage(STATE, ENG);
  const done = await propose(page, { value: "120", note: "the recovery time measured on the rig", title: "Recovery on the rig" });
  ok(/Version 1 is shared with Test Owner/.test(done), done);
  STATE = await keep(page, "shared");
});

await test("a second person shares another proposal on gq_3", async () => {
  const page = await openPage(STATE, SECOND);
  const done = await propose(page, { value: "130", note: "the datasheet's figure", title: "Recovery from the datasheet" });
  ok(/Version 1 is shared/.test(done), done);
  STATE = await keep(page, "second");
});

await test("the reviewer sees both, flagged as overlapping on gq_3, and asks the engineer for changes", async () => {
  const page = await openPage(STATE, OWNER);
  ID = await openProposal(page, "Recovery on the rig");
  const over = await txt(page, '[data-testid="review-overlaps"]');
  ok(/1 pair/.test(over) && over.includes(ID) && /gq_3/.test(over), over);
  ok(await page.$(`[data-testid="review-overlap-${ID}"]`), "its row names the overlap");
  const diff = await txt(page, '[data-testid="review-diff"]');
  ok(/gq_3\.value\.number/.test(diff) && /"120"/.test(diff) && /applies/.test(diff), diff);
  const n2 = await txt(page, '[data-testid="review-n2"]');
  ok(/The impact on the N2/.test(n2) && /it changes gq_3/.test(n2) && await page.$('[data-testid="review-n2-groups"]'), `the impact on the N2 is drawn: ${n2.slice(0, 300)}`);
  await page.fill('[data-testid="review-note"]', "Cite the rig run's log.");
  await page.click('[data-testid="review-needs-change"]');
  await page.waitForSelector('[data-testid="review-done"]');
  ok(/asked for version 2/.test(await txt(page, '[data-testid="review-done"]')), "the note is written");
  STATE = await keep(page, "changes_asked");
});

await test("the engineer continues it as version 2 from the Edit screen and shares it", async () => {
  const page = await openPage(STATE, ENG);
  await show(page, "edit");
  await page.waitForSelector('[data-testid="edit-continue"]');
  await page.selectOption('[data-testid="edit-continue"]', ID);
  await page.waitForFunction(() => /Version 2 of/.test(document.querySelector('[data-testid="screen-edit"]').textContent));
  const done = await propose(page, { value: "118", note: "the rig run's log, run 42", title: "" });
  ok(/Version 2 is shared with Test Owner/.test(done), done);
  STATE = await keep(page, "version2");
});

await test("the reviewer accepts version 2: the files are signed, fdir is sealed 0.2, and the proposal is accepted", async () => {
  const page = await openPage(STATE, OWNER);
  await openProposal(page, "Recovery on the rig");
  const detail = await txt(page, '[data-testid="review-detail"]');
  ok(/version 2/.test(detail) && /Cite the rig run/.test(detail), `the note so far is shown: ${detail.slice(0, 400)}`);
  await page.click('[data-testid="review-accept"]');
  await page.waitForSelector('[data-testid="review-done"]', { timeout: 300000 });
  const done = await txt(page, '[data-testid="review-done"]');
  ok(/is accepted: fdir-0\.2/.test(done), done);
  await page.waitForSelector('[data-testid="review-queue"]');
  ok(/accepted/.test(await txt(page, '[data-testid="review-queue"]')), "the queue shows it accepted");
  ok(!(await page.$('[data-testid="review-overlaps"]')), "no open pair overlaps any more");
  await keep(page, "accepted");
});

await test("nothing failed and nothing was fetched from outside", async () => {
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  ok(!outside.length, `fetched from outside: ${outside.join(" ")}`);
});

console.log(`review: ${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed ? 1 : 0);
