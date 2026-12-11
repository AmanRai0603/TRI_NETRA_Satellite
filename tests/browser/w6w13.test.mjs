// w6w13.test.mjs -- the integration stage's workflows on the 2.0 drive (S8.12 in docs/S8_INVENTORY.md; docs/OPERATING_2_0.md section 11), in
// Chromium, from file://, on copies of the example group's drive prepared by tests/test_pages.py (IntegrateBrowser), driven with test keys:
//   W7   a release that moves another group's value: that group's subsystem engineer sees it in My work and answers fine or object, because…,
//        signed (integration/<g>-<v>.<answering>.tnanswer); on an objection the system engineer decides one of three, signed
//        (integration/<g>-<v>.systems.tnanswer)
//   W16  a group's latest release is refused: the releases table marks it red and names the release today's design keeps
//   W6   the red marks, each traced to its cause and its owner, each understood or raised as an issue
//   W11  an issue raised from a red mark (issues/<n>-<g>.tnissue, signed by who raised it), assigned by the group's subsystem engineer in My
//        work, resolved by the release whose notes name it, closed when today's design holds that release and the mark is no longer red
// What the page wrote is taken out of the page's folder into EXPECT.out/<scenario>/ for tests/test_pages.py to hold to the repository's own
// checks (tndb check, tndb verify-signature, tools/release.py, tools/design_build.py); this file judges only what the screens say.
//
//   node tests/browser/w6w13.test.mjs PAGE.html EXPECT.json
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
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
  if (process.env.W6W13_ONLY && !name.includes(process.env.W6W13_ONLY)) return;
  if ((E.mode === "app") !== name.startsWith("the installed app")) return;   // the page's tests, or the installed app's: one run each
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 600 s")), 600000))]); passed++; console.log(`PASS ${E.installed ? "[installed] " : ""}${name}`); }
  catch (e) {
    failed++; console.log(`FAIL ${E.installed ? "[installed] " : ""}${name}: ${e.stack || e}`);
    if (process.env.W6W13_DEBUG && lastPage) console.log("TAB:", await lastPage.evaluate(() => document.querySelector('[aria-selected="true"]')?.textContent).catch(() => "?"), "ERRORS:", JSON.stringify(errors));
    if (process.env.W6W13_DEBUG && lastPage) console.log((await lastPage.evaluate(() => document.querySelector('[data-testid="workspace"]')?.innerText || document.body.innerText).catch(() => "")).slice(-2500));
  }
  finally { for (const p of opened.splice(0)) await p.close().catch(() => {}); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const newContext = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
  ctx.setDefaultTimeout(Number(process.env.W6W13_TIMEOUT || 90000));
  await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork", "system", "node-edit", "contract", "seal", "integrate"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });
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


const [OWNER, ENG, SECOND, SYSTEMS] = [E.keys.owner, E.keys.engineer, E.keys.second, E.keys.systems];
let STATE = {};                                       // the drive as the last scenario left it (base64 files), for the next to open
const kept = async (page) => { STATE = await dumpOf(page); };
const goSystemAny = async (page) => { await page.click('[data-tab="System"]'); await page.waitForSelector('[data-testid="releases"]'); };   // a key that sets no frame has no group to pick
const goMyWork = async (page) => { await page.click('[data-tab="My work"]'); await page.waitForSelector('[data-testid="mywork-next"]'); };
const waitText = (page, sel, re) => page.waitForFunction(([sel, src]) => new RegExp(src).test(document.querySelector(sel)?.textContent || ""), [sel, re.source]);
const NOTES = async (page, issues = "") => {
  await page.fill('[data-testid="seal-believed"]', E.notes.believed);
  await page.fill('[data-testid="seal-tested"]', E.notes.tested);
  await page.fill('[data-testid="seal-known"]', E.notes.known);
  if (issues) await page.fill('[data-testid="seal-issues"]', issues);
};

// ------------------------------------------------------------------ W7: values that move are answered
await test("W7: the owner seals fdir 0.2; the value it moves is named with the group that reads it", async () => {
  const page = await openPage(ctxA, walk(E.drive), OWNER);
  await goSystem(page);
  await page.waitForSelector('[data-testid="seal-impact"]');
  await NOTES(page);
  const t = await txt(page, '[data-testid="seal-impact"]');
  ok(new RegExp(`${E.moved.node}\\.${E.moved.output} moves`).test(t) && /the subsystem engineers of fsw see it in their My work/.test(t), t);
  await page.waitForFunction(() => !document.querySelector('[data-testid="seal-apply"]').disabled);
  await page.click('[data-testid="seal-apply"]');
  await page.waitForSelector('[data-testid="seal-done"]');
  ok(/fdir 0\.2 is sealed/.test(await txt(page, '[data-testid="seal-done"]')), await txt(page, '[data-testid="seal-done"]'));
  await kept(page);
});

await test("W7: fsw's subsystem engineer sees the release in My work and answers object, because…, signed; a reason is asked for first", async () => {
  // someone it does not ask sees nothing to answer
  const eng = await openPage(ctxA, STATE, ENG);
  await goMyWork(eng);
  await eng.waitForSelector('[data-testid="mywork-previews"]');
  await waitText(eng, '[data-testid="mywork-previews"]', /No release waits for your answer/);
  const page = await openPage(ctxA, STATE, SECOND);
  await goMyWork(page);
  await page.waitForSelector('[data-testid="answer-table"]');
  const t = await txt(page, '[data-testid="answer-table"]');
  ok(/fdir 0\.2/.test(t) && new RegExp(`${E.moved.node}\\.${E.moved.output}`).test(t) && new RegExp(E.moved.reader).test(t) && /not answered/.test(t), t);
  await page.selectOption('[data-testid="answer-verdict"]', "object");
  await waitText(page, '[data-testid="answer-impact"]', /Say why/);
  ok(await page.isDisabled('[data-testid="answer-apply"]'), "an objection says why");
  await page.fill('[data-testid="answer-because"]', E.answer.because);
  await waitText(page, '[data-testid="answer-impact"]', /integration\/fdir-0\.2\.fsw\.tnanswer/);
  await page.click('[data-testid="answer-apply"]');
  await page.waitForSelector('[data-testid="answer-done"]');
  ok(/integration\/fdir-0\.2\.fsw\.tnanswer/.test(await txt(page, '[data-testid="answer-done"]')), await txt(page, '[data-testid="answer-done"]'));
  await waitText(page, '[data-testid="answer-table"]', /object/);
  ok(/Test Second/.test(await txt(page, '[data-testid="answer-table"]')), "who answered is shown");
  ok(!(await page.$('[data-testid="answer-apply"]')), "an answer is given once");
  await kept(page);
  await save(page, "w7_answered");
});

await test("W7: the system engineer decides on the objection: release anyway, kept in the record and raised to the programme manager", async () => {
  // the group's own subsystem engineer does not decide it
  const owner = await openPage(ctxA, STATE, OWNER);
  await goSystem(owner);
  await owner.waitForSelector('[data-testid="answers"]');
  await waitText(owner, '[data-testid="answers"]', /only the system engineer/);
  ok(!(await owner.$('[data-testid="decide-apply"]')), "the owner cannot decide");
  const page = await openPage(ctxA, STATE, SYSTEMS);
  await goSystem(page);
  await page.waitForSelector('[data-testid="answers-table"]');
  const t = await txt(page, '[data-testid="answers-table"]');
  ok(/fdir 0\.2/.test(t) && /fsw/.test(t) && /object/.test(t) && t.includes(E.answer.because) && /signature holds/.test(t), t);
  await page.selectOption('[data-testid="decide-verdict"]', "release anyway");
  await waitText(page, '[data-testid="decide-impact"]', /Say why/);
  ok(await page.isDisabled('[data-testid="decide-apply"]'), "a decision says why");
  await page.fill('[data-testid="decide-because"]', E.decision.because);
  await waitText(page, '[data-testid="decide-impact"]', /raised to the programme manager/);
  await page.click('[data-testid="decide-apply"]');
  await page.waitForSelector('[data-testid="decide-done"]');
  ok(/integration\/fdir-0\.2\.systems\.tnanswer/.test(await txt(page, '[data-testid="decide-done"]')), await txt(page, '[data-testid="decide-done"]'));
  await waitText(page, '[data-testid="answers-table"]', /release anyway/);
  await save(page, "w7_decided");
});

// ------------------------------------------------------------------ W16, W6, W11 on the drive whose latest fdir release is refused
await test("W16: a group's latest release is refused: the releases table marks it red, and names the release today's design keeps", async () => {
  const page = await openPage(ctxA, walk(E.broken), ENG);
  await goSystemAny(page);
  await page.waitForSelector('[data-testid="release-table"] tbody tr');
  const rows = await page.$$eval('[data-testid="release-table"] tbody tr', (rs) => rs.map((r) => ({ t: r.textContent.replace(/\s+/g, " "), red: !!r.querySelector('[data-testid="today-refused"]') })));
  const bad = rows.find((r) => /fdir/.test(r.t) && /0\.2/.test(r.t));
  const good = rows.find((r) => /fdir/.test(r.t) && /0\.1/.test(r.t));
  ok(bad && /refused/.test(bad.t) && /today's design keeps fdir 0\.1/.test(bad.t) && bad.red, `the refused release: ${JSON.stringify(bad)}`);
  ok(good && /in today's design/.test(good.t), `the kept release: ${JSON.stringify(good)}`);
  ok(await page.$eval('[data-testid="today-refused"]', (e) => getComputedStyle(e).color !== getComputedStyle(document.body).color), "marked in red, not in the body's colour");
});

await test("W6 and W11: the red mark is traced to its cause and its owner, and raised as an issue, signed", async () => {
  const page = await openPage(ctxA, walk(E.broken), ENG);
  await goSystemAny(page);
  await page.waitForSelector('[data-testid="redmark-table"]');
  let t = await txt(page, '[data-testid="redmark-table"]');
  ok(/fdir-0\.2\.tnrel/.test(t) && /the file is named for another/.test(t) && /Test Owner/.test(t) && /no issue yet/.test(t), t);
  await page.click('[data-testid="redmark-raise-0"]');
  await page.waitForSelector('[data-testid="issue-title"]');
  ok(/fdir-0\.2\.tnrel/.test(await page.inputValue('[data-testid="issue-evidence"]')), "the evidence comes with the mark");
  await page.fill('[data-testid="issue-title"]', "");
  await waitText(page, '[data-testid="issue-impact"]', /Give the issue a title/);
  ok(await page.isDisabled('[data-testid="issue-apply"]'), "a title is asked for");
  await page.fill('[data-testid="issue-title"]', E.issue.title);
  await page.fill('[data-testid="issue-body"]', E.issue.body);
  await waitText(page, '[data-testid="issue-impact"]', /issues\/1-fdir\.tnissue/);
  ok(/Test Owner/.test(await txt(page, '[data-testid="issue-impact"]')), "it says whom it is addressed to");
  await page.click('[data-testid="issue-apply"]');
  await page.waitForSelector('[data-testid="issue-done"]');
  ok(/issues\/1-fdir\.tnissue/.test(await txt(page, '[data-testid="issue-done"]')), await txt(page, '[data-testid="issue-done"]'));
  await waitText(page, '[data-testid="redmark-table"]', /1-fdir/);
  t = await txt(page, '[data-testid="issue-table"]');
  ok(/1-fdir/.test(t) && t.includes(E.issue.title) && /open/.test(t) && /not assigned/.test(t) && /Test Engineer/.test(t), t);
  await kept(page);
  await save(page, "w11_raised");
});

await test("W11: the owner assigns the issue in My work; the next seal names it, and the issue is resolved by that release", async () => {
  const eng = await openPage(ctxA, STATE, ENG);
  await goMyWork(eng);
  await eng.waitForSelector('[data-testid="mywork-issues"] table');
  ok(!(await eng.$('[data-testid="issue-assign"]')), "only the group's subsystem engineer assigns");
  const page = await openPage(ctxA, STATE, OWNER);
  await goMyWork(page);
  await page.waitForSelector('[data-testid="mywork-issues"] table');
  ok(/1-fdir/.test(await txt(page, '[data-testid="mywork-issues"]')), await txt(page, '[data-testid="mywork-issues"]'));
  await page.selectOption('[data-testid="issue-assign-who"]', "Test Engineer");
  await page.click('[data-testid="issue-assign"]');
  await waitText(page, '[data-testid="mywork-issues"]', /assigned to Test Engineer/);
  await goSystem(page);
  await page.waitForSelector('[data-testid="seal-impact"]');
  ok(/0\.3/.test(await page.inputValue('[data-testid="seal-version"]')), "the next version after the refused one");
  await NOTES(page, "1-fdir");
  await page.waitForFunction(() => !document.querySelector('[data-testid="seal-apply"]').disabled);
  await page.click('[data-testid="seal-apply"]');
  await page.waitForSelector('[data-testid="seal-done"]');
  if (A) {
    // installed, the seal rebuilds today's design with fdir 0.3 at once: the issue it resolves is closed by it
    ok(/rebuilt today's design/.test(await txt(page, '[data-testid="seal-done"]')), await txt(page, '[data-testid="seal-done"]'));
    await waitText(page, '[data-testid="issue-table"]', /closed by fdir 0\.3/);
  } else {
    await waitText(page, '[data-testid="issue-table"]', /resolved by fdir 0\.3/);
    ok(/closes when today's design holds fdir 0\.3/.test(await txt(page, '[data-testid="issue-table"]')), await txt(page, '[data-testid="issue-table"]'));
  }
  await save(page, "w11_resolved");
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
  // the build is done when the app says so, not when a header shows: a design an earlier page built is shown from the start, and the build's
  // own redraw, landing later, would take the page back to its first workspace under whatever the test does next
  await page.waitForFunction(() => window.tnShell.mode === "app" && !window.tnShell.app.building && document.querySelector('[data-testid="design-header"]'));
  if (who) await unlock(page, who);
  return page;
}

await test("the installed app: an issue raised from the red mark, the group sealed with it, today's design rebuilt; the issue closes and the value it moves is answered", async () => {
  const eng = await openApp(ctxA, ENG);
  await goSystemAny(eng);
  await eng.waitForSelector('[data-testid="redmark-table"]');
  await eng.click('[data-testid="redmark-raise-0"]');
  await eng.fill('[data-testid="issue-title"]', E.issue.title);
  await eng.fill('[data-testid="issue-body"]', E.issue.body);
  await waitText(eng, '[data-testid="issue-impact"]', /issues\/1-fdir\.tnissue/);
  await eng.click('[data-testid="issue-apply"]');
  await eng.waitForSelector('[data-testid="issue-done"]');
  const owner = await openApp(ctxA, OWNER);
  await goSystem(owner);
  await owner.waitForSelector('[data-testid="seal-impact"]');
  await NOTES(owner, "1-fdir");
  await owner.waitForFunction(() => !document.querySelector('[data-testid="seal-apply"]').disabled);
  await owner.click('[data-testid="seal-apply"]');
  await owner.waitForSelector('[data-testid="seal-done"]');
  ok(/rebuilt today's design/.test(await txt(owner, '[data-testid="seal-done"]')), await txt(owner, '[data-testid="seal-done"]'));
  await owner.waitForFunction(() => /fdir 0\.3/.test(document.querySelector('[data-testid="design-header"]')?.textContent || ""));
  await goSystem(owner);
  await owner.waitForSelector('[data-testid="issue-table"]');
  await waitText(owner, '[data-testid="issue-table"]', /closed by fdir 0\.3/);
  await waitText(owner, '[data-testid="release-table"]', /in today's design/);
  // fsw's subsystem engineer answers the value 0.3 moves, through the app's routes
  const second = await openApp(ctxA, SECOND);
  await goMyWork(second);
  await second.waitForSelector('[data-testid="answer-table"]');
  await second.selectOption('[data-testid="answer-verdict"]', "fine");
  await waitText(second, '[data-testid="answer-impact"]', /integration\/fdir-0\.3\.fsw\.tnanswer/);
  await second.click('[data-testid="answer-apply"]');
  await second.waitForSelector('[data-testid="answer-done"]');
});

await ctxA.close();
await browser.close();
const bad = outside.filter(Boolean);
if (errors.length || bad.length) { failed++; console.log(`FAIL page errors / outside requests: ${JSON.stringify([...errors, ...bad].slice(0, 5))}`); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
