// w8w13.test.mjs -- the release stage's workflows on the 2.0 drive (S8.12b in docs/S8_INVENTORY.md; docs/OPERATING_2_0.md section 11), in
// Chromium, on copies of the example group's drive and of its integration variant prepared by tests/test_pages.py (ReleaseBrowser), driven
// with test keys. Three phases, one a run (EXPECT.phase):
//   page      W2   node files issued into a group by its subsystem engineer (an id taken, a person not registered: refused by name)
//             W13  a breakdown asked in the node file; the node broken down into children that reproduce its cases, and into children
//                  that do not (said by name); a new group mounted on the node instead
//             W8   the integration checks on today's design, each with its lines; a release refused whole by name (a base that no longer
//                  fits), and the page saying the flight images need the installed application
//   app       W8   the design released by the system engineer in the installed app: design/design-<v>.tnrel signed, design.tnrel, the
//                  flight image built and sealed into design/flight/, NOTES.md and readable/
//             W12  the group's base updated to the release;  W10  a programme decision made on it, signed and sealed
//   released  (the page, on the drive the app released)  W9 each level's review;  W10 the decision taken back;  My work's valve and
//                  decisions due;  W12 the base updated (on that drive with fdir's group file as it was before the app updated it)
// S8.15: with EXPECT.installed the phases page and released run in the installed app (tests/browser/app_drive.mjs): each drive the page
// would open is a folder the app opens by its path and writes through its routes; the W8 test then says the app may release.
// What the page wrote is taken out into EXPECT.out/<scenario>/ (the app writes the drive itself) for tests/test_pages.py to hold to the
// repository's own checks; this file judges only what the screens say.
//
//   node tests/browser/w8w13.test.mjs PAGE.html EXPECT.json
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
  if (process.env.W8W13_ONLY && !name.includes(process.env.W8W13_ONLY)) return;
  if (!name.startsWith(`${E.phase}: `)) return;                    // one phase a run: the page, the installed app, the page on the released drive
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 600 s")), 600000))]); passed++; console.log(`PASS ${E.installed ? "[installed] " : ""}${name}`); }
  catch (e) {
    failed++; console.log(`FAIL ${E.installed ? "[installed] " : ""}${name}: ${e.stack || e}`);
    if (process.env.W8W13_DEBUG && lastPage) console.log("TAB:", await lastPage.evaluate(() => document.querySelector('[aria-selected="true"]')?.textContent).catch(() => "?"), "ERRORS:", JSON.stringify(errors));
    if (process.env.W8W13_DEBUG && lastPage) console.log((await lastPage.evaluate(() => document.querySelector('[data-testid="workspace"]')?.innerText || document.body.innerText).catch(() => "")).slice(-2500));
  }
  finally { for (const p of opened.splice(0)) await p.close().catch(() => {}); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const newContext = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
  ctx.setDefaultTimeout(Number(process.env.W8W13_TIMEOUT || 90000));
  await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork", "system", "node-edit", "contract", "seal", "integrate", "release", "programme"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });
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

// S8.15: E.installed runs the page's tests in the installed app, on folders holding the same files (tests/browser/app_drive.mjs)
const A = E.installed ? appDrive(E) : null;
async function openPage(context, files, who) {
  const page = await context.newPage();
  lastPage = page;
  opened.push(page);
  page.on("pageerror", (e) => errors.push(e.message));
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
async function save(page, scenario) {
  const files = await dumpOf(page);
  const dir = path.join(E.out, scenario);
  for (const [rel, b64] of Object.entries(files)) { const p = path.join(dir, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, Buffer.from(b64, "base64")); }
}
const goSystem = async (page) => { await page.click('[data-tab="System"]'); await page.waitForSelector('[data-testid="sys-group"]'); };
const goNode = async (page, id) => { await page.evaluate((id) => { window.location.hash = `#node=${encodeURIComponent(id)}`; }, id); await page.waitForSelector('[data-testid="node-edit"]'); };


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
  // the build is done when the app says so, not when a header shows: a design an earlier page built is shown from the start, and the build's
  // own redraw, landing later, would take the page back to its first workspace under whatever the test does next
  await page.waitForFunction(() => window.tnShell.mode === "app" && !window.tnShell.app.building && document.querySelector('[data-testid="design-header"]'));
  if (who) await unlock(page, who);
  return page;
}


const [OWNER, ENG, SYSTEMS, PM] = [E.keys.owner, E.keys.engineer, E.keys.systems, E.keys.pm];
let STATE = {};                                       // the drive as a scenario left it (base64 files), for the next to open
const kept = async (page) => { STATE = await dumpOf(page); return STATE; };
const goSystemAny = async (page) => { await page.click('[data-tab="System"]'); await page.waitForSelector('[data-testid="releases"]'); };
const goMyWork = async (page) => { await page.click('[data-tab="My work"]'); await page.waitForSelector('[data-testid="mywork-next"]'); };
const goProgramme = async (page) => { await page.click('[data-tab="Programme"]'); await page.waitForSelector('[data-testid="programme"]'); };
const waitText = (page, sel, re) => page.waitForFunction(([sel, src, flags]) => new RegExp(src, flags).test((document.querySelector(sel)?.textContent || "").replace(/\s+/g, " ")), [sel, re.source, re.flags]);
const P = E.parent;
const V = () => (E.release.version || "").replace(/\./g, "\\.");

// ------------------------------------------------------------------ the page: W2, W13, W8's checks
await test("page: W2: the owner issues nodes into fdir; an id taken and a person not registered are refused by name", async () => {
  const page = await openPage(ctxA, walk(E.w13), OWNER);
  await goSystem(page);
  await page.waitForSelector('[data-testid="issue-sheet"]');
  await page.fill('[data-testid="issue-sheet"]', E.issue.refused);
  await waitText(page, '[data-testid="issue-nodes-impact"]', /fdir_safe_mode is taken/);
  const t = await txt(page, '[data-testid="issue-nodes-impact"]');
  ok(/Nobody Here is not registered in fdir/.test(t), t);
  ok(await page.isDisabled('[data-testid="issue-nodes-apply"]'), "refused: nothing can be written");
  await page.fill('[data-testid="issue-sheet"]', E.issue.sheet);
  await waitText(page, '[data-testid="issue-nodes-impact"]', /Writes 2 node file\(s\)/);
  await page.click('[data-testid="issue-nodes-apply"]');
  await page.waitForSelector('[data-testid="issue-nodes-done"]');
  ok(/fdir_watchdog/.test(await txt(page, '[data-testid="issue-nodes-done"]')), await txt(page, '[data-testid="issue-nodes-done"]'));
  await waitText(page, '[data-testid="assign-node"]', /fdir_watchdog/);
  await save(page, "w2_issued");
});

let ASKED = {};
await test("page: W13: the node engineer asks for the node to be broken down; the subsystem engineer sees the request", async () => {
  const eng = await openPage(ctxA, walk(E.w13), ENG);
  await goNode(eng, P);
  await eng.click('[data-testid="node-edit-open"]');
  await eng.waitForSelector('[data-testid="breakdown-ask-body"]');
  await eng.fill('[data-testid="breakdown-ask-body"]', E.breakdown.ask);
  await eng.click('[data-testid="breakdown-ask"]');
  await eng.waitForSelector('[data-testid="breakdown-asked"]');
  await eng.click('[data-testid="node-close"]');
  await eng.waitForSelector('[data-testid="node-edit-open"]');
  ASKED = await kept(eng);
  const page = await openPage(ctxA, ASKED, OWNER);
  await goSystem(page);
  await waitText(page, '[data-testid="breakdown-requests"]', new RegExp(`${P}.*${E.breakdown.ask.slice(0, 20)}`));
});

await test("page: W13: broken down into children that reproduce the node's cases", async () => {
  const page = await openPage(ctxA, ASKED, OWNER);
  await goSystem(page);
  await page.waitForSelector('[data-testid="breakdown-sheet"]');
  await page.selectOption('[data-testid="breakdown-node"]', P);
  await page.fill('[data-testid="breakdown-sheet"]', E.breakdown.good);
  await waitText(page, '[data-testid="breakdown-impact"]', /becomes its children/);
  await page.click('[data-testid="breakdown-apply"]');
  await page.waitForSelector('[data-testid="breakdown-done"]');
  await waitText(page, '[data-testid="breakdown-table"]', new RegExp(`${P}.*reproduces`));
  ok(!/does not reproduce/.test(await txt(page, '[data-testid="breakdown-table"]')), await txt(page, '[data-testid="breakdown-table"]'));
  await save(page, "w13_reproduces");
});

await test("page: W13: broken down into children that do not reproduce them: named, case by case; or a new group mounted on the node", async () => {
  const page = await openPage(ctxA, ASKED, OWNER);
  await goSystem(page);
  await page.waitForSelector('[data-testid="breakdown-sheet"]');
  await page.selectOption('[data-testid="breakdown-node"]', P);
  await page.fill('[data-testid="breakdown-sheet"]', E.breakdown.bad);
  await waitText(page, '[data-testid="breakdown-impact"]', /becomes its children/);
  await page.click('[data-testid="breakdown-apply"]');
  await page.waitForSelector('[data-testid="breakdown-done"]');
  await waitText(page, '[data-testid="breakdown-table"]', /does not reproduce/);
  const t = await txt(page, '[data-testid="breakdown-table"]');
  ok(t.includes(`case v1: ${P} expects ${E.breakdown.expect1} and its children give ${E.breakdown.got1}`), t);
  await save(page, "w13_not");
  // the other answer to the request: a new group mounted on the node
  const p2 = await openPage(ctxA, ASKED, OWNER);
  await goSystem(p2);
  await p2.waitForSelector('[data-testid="breakdown-mount-0"]');
  await p2.click('[data-testid="breakdown-mount-0"]');
  await p2.waitForFunction((p) => (document.querySelector('[data-testid="start-mounts"] textarea, textarea[data-testid="start-mounts"]')?.value || "").startsWith(`${p} |`), P);
  await p2.fill('[data-testid="start-id"]', E.mounted.id);
  await p2.fill('[data-testid="start-label"]', E.mounted.label);
  await p2.fill('[data-testid="start-mounts"]', `${P} | ${E.mounted.via} | 1`);
  await waitText(p2, '[data-testid="start-impact"]', /Writes groups\//);
  await p2.click('[data-testid="start-apply"]');
  await p2.waitForSelector('[data-testid="system-done"]');
  await waitText(p2, '[data-testid="breakdown-requests"]', new RegExp(`mounted: ${E.mounted.id}`));
  await save(p2, "w13_mounted");
});

await test("page: W8: the integration checks on today's design, each with its lines; the flight images need the installed application", async () => {
  const page = await openPage(ctxA, walk(E.variant), SYSTEMS);
  await goSystemAny(page);
  await page.waitForSelector('[data-testid="release-checks"] table');
  const t = await txt(page, '[data-testid="release-checks"]');
  for (const c of E.checks) ok(t.includes(c), `${c}: ${t}`);
  ok(!/\brefused\b/.test(t), `on the prepared drive every check passes: ${t}`);
  ok(/^2026\.\d+\.1$/.test(await page.inputValue('[data-testid="release-version"]')), "the version is proposed");
  await page.fill('[data-testid="release-changed"]', E.release.changed);
  await page.fill('[data-testid="release-fails"]', E.release.fails);
  if (A) {                                            // installed: the system engineer may release here (the release itself is the app phase's test)
    await waitText(page, '[data-testid="release-impact"]', /Writes design\/design-/);
    ok(!/flight build of the installed application/.test(await txt(page, '[data-testid="release-impact"]')), "the installed app does not send you to itself");
  } else {
    await waitText(page, '[data-testid="release-impact"]', /flight images are built and checked by the flight build of the installed application/);
    ok(await page.isDisabled('[data-testid="release-apply"]'), "a page does not release");
  }
  // someone who is not a design reviewer sees the checks and cannot release
  const eng = await openPage(ctxA, walk(E.variant), ENG);
  await goSystemAny(eng);
  await waitText(eng, '[data-testid="release-impact"]', /not a design reviewer on the programme file's reviewers list/);
});

await test("page: W8: a base that no longer fits refuses the release whole, by name", async () => {
  const page = await openPage(ctxA, walk(E.variantBad), SYSTEMS);
  await goSystemAny(page);
  await page.waitForSelector('[data-testid="release-checks"] table');
  await waitText(page, '[data-testid="release-checks"]', /fdir is based on 2026\.11\.9, which is no released design of this drive/);
  await waitText(page, '[data-testid="release-impact"]', /Refused whole: the base still fitting/);
});

// ------------------------------------------------------------------ the installed app: W8 released, W12, W10
await test("app: W8: the system engineer releases the design with its flight image; everyone sees it", async () => {
  const page = await openApp(ctxA, SYSTEMS);
  await goSystemAny(page);
  await page.waitForSelector('[data-testid="release-checks"] table');
  await page.fill('[data-testid="release-version"]', E.release.version);
  await page.fill('[data-testid="release-changed"]', E.release.changed);
  await page.fill('[data-testid="release-fails"]', E.release.fails);
  await waitText(page, '[data-testid="release-impact"]', /Writes design\/design-/);
  await page.click('[data-testid="release-apply"]');
  await page.waitForSelector('[data-testid="release-done"]', { timeout: 900000 });
  ok(new RegExp(`design/design-${V()}\\.tnrel`).test(await txt(page, '[data-testid="release-done"]')), await txt(page, '[data-testid="release-done"]'));
  await waitText(page, '[data-testid="released-table"]', new RegExp(`${V()}.*signature holds: Test Systems`));
});

await test("app: W12: the subsystem engineer sees what moved under fdir and updates its base", async () => {
  const page = await openApp(ctxA, OWNER);
  await goSystem(page);
  await waitText(page, '[data-testid="base-changes"]', new RegExp(`to ${V()}`));
  await page.click('[data-testid="base-apply"]');
  await page.waitForSelector('[data-testid="base-done"]');
  await waitText(page, '[data-testid="base-changes"]', /based on the design released last/);
});

await test("app: W10: the programme manager decides on the released design: signed and sealed in the programme's branch", async () => {
  const page = await openApp(ctxA, PM);
  await goMyWork(page);
  await waitText(page, '[data-testid="mywork-decisions"]', new RegExp(`Decide on design ${V()}`));
  await goProgramme(page);
  await page.waitForSelector('[data-testid="decide-kind"]');
  await page.selectOption('[data-testid="decide-kind"]', "gate");
  await page.fill('[data-testid="decide-what"]', E.decision.what);
  await waitText(page, '[data-testid="decide-impact"]', /Say why/);
  ok(await page.isDisabled('[data-testid="decide-apply"]'), "a decision says why");
  await page.fill('[data-testid="decide-because"]', E.decision.because);
  await waitText(page, '[data-testid="decide-impact"]', /seals programme 0\.2/);
  await page.click('[data-testid="decide-apply"]');
  await page.waitForSelector('[data-testid="decide-done"]');
  ok(/decision_1/.test(await txt(page, '[data-testid="decide-done"]')), await txt(page, '[data-testid="decide-done"]'));
  await waitText(page, '[data-testid="decision-table"]', /decision_1.*in force/);
});

// ------------------------------------------------------------------ the page, on the drive the app released: W9, W10 taken back, My work
await test("released: W9: each level reviews the release: the node engineer, the subsystem engineer, the system engineer", async () => {
  const eng = await openPage(ctxA, walk(E.released), ENG);
  await goMyWork(eng);
  // the drive was given its node engineer after fdir 0.1 was sealed (node.author), so the review says, truly, that the node changed since
  await waitText(eng, '[data-testid="review-table"]', new RegExp(`${E.reviewNode}.*has changed since design ${V()}: what is released is fdir 0\\.1`));
  const owner = await openPage(ctxA, walk(E.released), OWNER);
  await goMyWork(owner);
  await waitText(owner, '[data-testid="review-table"]', new RegExp(`subsystem engineer.*design ${V()} holds fdir`));
  const se = await openPage(ctxA, walk(E.released), SYSTEMS);
  await goMyWork(se);
  await waitText(se, '[data-testid="review-table"]', /system engineer.*integration line\(s\) passed, 0 refused; 1 flight image\(s\); signature holds/);
  // the programme's decision is sealed after the release: it waits at the system engineer's valve
  await waitText(se, '[data-testid="mywork-valve"]', /programme 0\.2 is sealed and not in a released design yet/);
  await goSystemAny(se);
  await waitText(se, '[data-testid="released-table"]', new RegExp(`${V()}.*signature holds`));
});

await test("released: W12: the subsystem engineer sees what moved under fdir since its base and updates it", async () => {
  // E.rebase: the released drive with fdir's group file as it was before the app phase updated its base
  const page = await openPage(ctxA, walk(E.rebase), OWNER);
  await goSystem(page);
  await waitText(page, '[data-testid="base-changes"]', new RegExp(`to ${V()}`));
  await page.click('[data-testid="base-apply"]');
  await page.waitForSelector('[data-testid="base-done"]');
  await waitText(page, '[data-testid="base-changes"]', /based on the design released last/);
  await save(page, "w12_rebased");
});

await test("released: W10: the programme manager takes the decision back: a later decision that names it, signed and sealed", async () => {
  const page = await openPage(ctxA, walk(E.released), PM);
  await goProgramme(page);
  await waitText(page, '[data-testid="decision-table"]', /decision_1.*in force/);
  await page.selectOption('[data-testid="decide-kind"]', "take back");
  await page.selectOption('[data-testid="decide-withdraws"]', "decision_1");
  await page.fill('[data-testid="decide-because"]', E.decision.back);
  await waitText(page, '[data-testid="decide-impact"]', /seals programme 0\.3/);
  await page.click('[data-testid="decide-apply"]');
  await page.waitForSelector('[data-testid="decide-done"]');
  await waitText(page, '[data-testid="decision-table"]', /decision_1.*taken back by decision_2/);
  await save(page, "w10_taken_back");
});

await ctxA.close();
await browser.close();
const bad = outside.filter(Boolean);
if (errors.length || bad.length) { failed++; console.log(`FAIL page errors / outside requests: ${JSON.stringify([...errors, ...bad].slice(0, 5))}`); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
