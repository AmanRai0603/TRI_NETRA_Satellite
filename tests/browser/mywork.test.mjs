// mywork.test.mjs -- Who you are, roles and My work (S8.10 in docs/S8_INVENTORY.md; docs/OPERATING_2_0.md section 4), in Chromium,
// from file://, on the example group's drive: each test key opens in the page with its README passphrase (a wrong one is
// refused by name), its fingerprint is the one registered in the group file, the roles the page names are the registry's
// (and the group frame's, the member list's and the stage owners'), My work lists the nodes that person owns that are behind
// or unsigned, each with its link and its one next step, and a key registered nowhere is told so by name. The sections that
// need data from later steps (requests, issues, previews, releases at your valve, decisions due) say by name which step brings
// them and list nothing. Every expected value is read here with sqlite by tests/test_pages.py (and from tools/health.py), never
// from the page's code.
//
//   node tests/browser/mywork.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { drive, designOnly, people: [{name, key, passphrase, fingerprint, roles: {group: [role]}, behind: [{id, group, health}],
//                unsigned: [{id, group}], notMine: [id]}], stranger: {name, key, passphrase, fingerprint}, later: [name] }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 180 s")), 180000))]); passed++; console.log(`PASS ${E.app ? "[installed] " : ""}${name}`); }
  catch (e) { failed++; console.log(`FAIL ${E.app ? "[installed] " : ""}${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
// S8.15: with EXPECT.app ({url}) the same tests run in the page the installed app serves, the drive opened by its path (the app builds
// today's design from it and serves its group files); nothing here writes the drive
const url = E.app ? E.app.url : pathToFileURL(pagePath).href;
const local = (u) => /^(data:|blob:|file:)/.test(u) || (E.app && u.startsWith(E.app.url));
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
ctx.setDefaultTimeout(30000);
// The first-time tours are marked seen once, from a page of their own, before any page of a test opens. Not from an init script:
// Chromium's localStorage, written or read at document start of each new page, at times leaves that page or the next a view that never
// sees another page's later write (a key remembered in one window not offered in the next), which these tests rely on.
{
  const warm = await ctx.newPage();
  await warm.goto(url);
  await warm.evaluate(() => { for (const k of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); });
  await warm.close();
}

function walk(dir, base = dir, out = {}) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, base, out); else out[path.relative(base, p).split(path.sep).join("/")] = readFileSync(p).toString("base64");
  }
  return out;
}
// the drive as a picked folder offers it (name, entries(), getDirectoryHandle, getFileHandle(...).getFile()), as shell.test.mjs does
const putDrive = (page, name, files) => page.evaluate(([name, files]) => {
  const dir = (nm) => ({ kind: "directory", name: nm, kids: new Map(),
    async *entries() { yield* this.kids.entries(); },
    async getDirectoryHandle(n) { const k = this.kids.get(n); if (!k || k.kind !== "directory") { const e = new Error(n); e.name = "NotFoundError"; throw e; } return k; },
    async getFileHandle(n) { const k = this.kids.get(n); if (!k || k.kind !== "file") { const e = new Error(n); e.name = "NotFoundError"; throw e; } return k; } });
  const root = dir(name);
  for (const [rel, b64] of Object.entries(files)) {
    let d = root;
    const parts = rel.split("/");
    for (const p of parts.slice(0, -1)) { if (!d.kids.has(p)) d.kids.set(p, dir(p)); d = d.kids.get(p); }
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    d.kids.set(parts.at(-1), { kind: "file", name: parts.at(-1), async getFile() { return { name: parts.at(-1), size: bytes.length, lastModified: Date.now(), async arrayBuffer() { return bytes.slice().buffer; } }; } });
  }
  window.__drive = root;
}, [name, files]);

const DRIVE_FILES = walk(E.drive);
async function attach(page) {
  if (E.app) {                                        // installed: the drive by its path, today's design built by the app
    await page.fill('[data-testid="drive-path"]', E.drive);
    await page.click('[data-testid="build-design"]');
    await page.waitForFunction(() => window.tnShell.mode === "app" && !window.tnShell.app.building && document.querySelector('[data-testid="design-header"]'));
    return;
  }
  await putDrive(page, "the-drive", DRIVE_FILES);
  await page.evaluate(() => window.tnShell.openDrive(window.__drive));
}
async function openPage(withDrive = true) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!local(r.url())) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  if (withDrive) {
    await attach(page);
  } else {
    await page.setInputFiles('input[data-testid="open-file"]', E.designOnly);
  }
  await page.waitForSelector('[data-testid="design-header"]');
  return page;
}
async function unlock(page, keyPath, passphrase, remember = false) {
  await page.click('[data-tab="My work"]');
  await page.setInputFiles('input[data-testid="open-key"]', keyPath);
  await page.fill('[data-testid="key-passphrase"]', passphrase);
  if (remember) await page.check('[data-testid="key-remember"] input');
  await page.click('[data-testid="key-unlock"]');
}
const rowsOf = (page, testid) => page.$$eval(`[data-testid="${testid}"] tbody tr`, (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/ /g, " ").replace(/\s+/g, " ").trim())));
const readable = (fp) => fp.slice(0, 32).match(/.{1,4}/g).join(" ");
const word = (s) => s.replace(/^[^A-Za-z]+/, "");
const VERB = { fails: "Fix", refused: "Correct", blocked: "Unblock", open: "Decide", unproven: "Sign" };

await test("before a key is open, My work asks for it by name and lists nothing", async () => {
  const page = await openPage();
  const t = await page.textContent('[data-testid="workspace"]');
  ok(/Open your key/.test(t), t.slice(0, 300));
  ok(await page.$('input[data-testid="open-key"]') && await page.$('[data-testid="key-passphrase"]'), "the key file and the passphrase are asked here");
  ok(!(await page.$('[data-testid="mywork-behind"]')), "no list without a key");
  ok(await page.getAttribute('[data-testid="key-passphrase"]', "type") === "password", "the passphrase is not shown");
  await page.close();
});

for (const P of E.people) {
  await test(`${P.name}: the key opens with its passphrase, its fingerprint is the registered one, the roles are the registry's`, async () => {
    const page = await openPage();
    await unlock(page, P.key, P.passphrase);
    await page.waitForSelector('[data-testid="who"]');
    ok((await page.textContent('[data-testid="who-name"]')).trim() === P.name, "the name");
    ok((await page.textContent('[data-testid="who-fingerprint"]')).trim() === readable(P.fingerprint), `fingerprint ${await page.textContent('[data-testid="who-fingerprint"]')} vs ${readable(P.fingerprint)}`);
    ok(await page.getAttribute('[data-tab="My work"]', "aria-selected") === "true", "the application opens on My work");
    const roles = await rowsOf(page, "who-roles");
    const got = {};
    for (const [g, r] of roles) (got[g] = got[g] || []).push(r);
    for (const g of Object.keys(got)) got[g].sort();
    const want = Object.fromEntries(Object.entries(P.roles).map(([g, r]) => [g, [...r].sort()]));
    ok(JSON.stringify(got) === JSON.stringify(want), `roles ${JSON.stringify(got)} vs the registry's ${JSON.stringify(want)}`);
    ok(!(await page.$('[data-testid="who-unregistered"]')), "a registered key is not told it is unregistered");
    ok(!(await page.evaluate(() => JSON.stringify(localStorage)).then((s) => s.includes("sealed_private"))), "nothing of the key is kept unless asked");
    await page.close();
  });

  await test(`${P.name}: My work lists the nodes that person owns that are behind or unsigned, as the tools say`, async () => {
    const page = await openPage();
    await unlock(page, P.key, P.passphrase);
    await page.waitForSelector('[data-testid="mywork-behind"]');
    const behind = await rowsOf(page, "mywork-behind");
    const gotB = behind.map((r) => [r[0], r[1], word(r[2])]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const wantB = P.behind.map((n) => [n.id, n.group, n.health]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    ok(JSON.stringify(gotB) === JSON.stringify(wantB), `behind ${JSON.stringify(gotB)} vs ${JSON.stringify(wantB)}`);
    for (const r of behind) {
      const cls = word(r[2]);
      ok(r[4].startsWith(VERB[cls]) && r[4].includes(r[0]), `the one next step of ${r[0]}: ${r[4]}`);
    }
    const unsigned = await rowsOf(page, "mywork-unsigned");
    const gotU = unsigned.map((r) => [r[0], r[1]]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const wantU = P.unsigned.map((n) => [n.id, n.group]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    ok(JSON.stringify(gotU) === JSON.stringify(wantU), `unsigned ${JSON.stringify(gotU)} vs ${JSON.stringify(wantU)}`);
    for (const r of unsigned) ok(r[2].startsWith("Sign") && r[2].includes(r[0]), `the next step: ${r[2]}`);
    const all = await page.textContent('[data-testid="workspace"]');
    for (const id of P.notMine) ok(!behind.some((r) => r[0] === id) && !unsigned.some((r) => r[0] === id), `${id} is not ${P.name}'s`);
    ok(all.length > 0, "text");
    if (behind.length) {
      const id = behind[0][0];
      await page.click(`[data-testid="mywork-behind"] tbody tr:first-child button`);
      await page.waitForFunction((id) => window.location.hash === `#node=${encodeURIComponent(id)}`, id);
      ok((await page.textContent('[data-testid="workspace"]')).length > 0, "the node's page opens");
    }
    await page.close();
  });
}

await test("the requests, the valve and the decisions due are read from the drive: each says by name what it found, and none is invented", async () => {
  const page = await openPage();
  const P = E.people[0];
  await unlock(page, P.key, P.passphrase);
  await page.waitForSelector('[data-testid="mywork-behind"]');
  for (const [id, label, says] of E.later) {
    await page.waitForFunction((id) => !/Reading the drive/.test(document.querySelector(`[data-testid="mywork-${id}"]`)?.textContent || "Reading the drive"), id);
    const t = await page.textContent(`[data-testid="mywork-${id}"]`);
    ok(t.includes(label) && new RegExp(says).test(t) && !/\bS8\.\d/.test(t), `${id}: ${t}`);
    ok(!(await page.$(`[data-testid="mywork-${id}"] table`)), `${id} lists nothing`);
  }
  await page.close();
});

await test("a wrong passphrase is refused by name and the key stays closed", async () => {
  const page = await openPage();
  const P = E.people[0];
  await unlock(page, P.key, "not the passphrase at all");
  await page.waitForSelector('[data-testid="key-refused"]');
  const t = await page.textContent('[data-testid="key-refused"]');
  ok(t.includes(P.name) && /passphrase/.test(t), t);
  ok(!(await page.$('[data-testid="who"]')), "nothing is opened");
  ok(!(await page.$('[data-testid="mywork-behind"]')), "nothing is listed");
  await page.fill('[data-testid="key-passphrase"]', P.passphrase);
  await page.click('[data-testid="key-unlock"]');
  await page.waitForSelector('[data-testid="who"]');
  await page.close();
});

await test("a file that is not a key is refused by its name", async () => {
  const page = await openPage();
  await page.click('[data-tab="My work"]');
  await page.setInputFiles('input[data-testid="open-key"]', { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("this is not a key file") });
  await page.waitForSelector('[data-testid="key-refused"]');
  ok((await page.textContent('[data-testid="key-refused"]')).includes("notes.txt"), "names the file");
  await page.close();
});

await test("a key registered nowhere is told so by name, and has no work", async () => {
  const S = E.stranger;
  const page = await openPage();
  await unlock(page, S.key, S.passphrase);
  await page.waitForSelector('[data-testid="who"]');
  const t = await page.textContent('[data-testid="who-unregistered"]');
  ok(t.includes(S.name) && /registered nowhere/.test(t), t);
  ok((await page.textContent('[data-testid="who-fingerprint"]')).trim() === readable(S.fingerprint), "its fingerprint is still shown");
  ok((await rowsOf(page, "who-roles")).length === 0, "it has no role");
  ok((await rowsOf(page, "mywork-behind")).length === 0 && (await rowsOf(page, "mywork-unsigned")).length === 0, "and no work");
  await page.close();
});

await test("with only a design opened, the roles say they need the drive's group files and nothing is guessed", async () => {
  const page = await openPage(false);
  const P = E.people[1];
  await unlock(page, P.key, P.passphrase);
  await page.waitForSelector('[data-testid="who"]');
  const t = await page.textContent('[data-testid="who"]');
  ok(/drive/.test(t) && /group files/.test(t), t);
  ok(!(await page.$('[data-testid="who-unregistered"]')), "it does not claim the key is unregistered when it cannot look");
  await page.close();
});

await test("the key is kept in memory only; remembered, only its sealed file is stored, and the passphrase is asked again", async () => {
  const P = E.people[1];
  const page = await openPage();
  await unlock(page, P.key, P.passphrase, true);
  await page.waitForSelector('[data-testid="who"]');
  const stored = await page.evaluate(() => localStorage.getItem("trinetra.key.sealed"));
  const file = JSON.parse(readFileSync(P.key, "utf8"));
  const kept = JSON.parse(stored);
  ok(JSON.stringify(kept) === JSON.stringify(file), "what is stored is the sealed file as it was given");
  ok(!stored.includes(P.passphrase), "the passphrase is never stored");
  const page2 = await ctx.newPage();
  await page2.goto(url);
  await page2.evaluate(() => window.tnShell.ready);
  await attach(page2);
  await page2.click('[data-tab="My work"]');
  ok((await page2.textContent('[data-testid="key-remembered"]')).includes(P.name), "the remembered key is offered by name");
  ok(!(await page2.$('[data-testid="who"]')), "but it is not open: the passphrase is asked");
  await page2.fill('[data-testid="key-passphrase"]', P.passphrase);
  await page2.click('[data-testid="key-use-remembered"]');
  await page2.waitForSelector('[data-testid="who"]');
  await page2.click('[data-testid="key-close"]');
  ok(!(await page2.$('[data-testid="who"]')), "closing the key forgets it from memory");
  await page2.click('[data-testid="key-forget"]');
  ok((await page2.evaluate(() => localStorage.getItem("trinetra.key.sealed"))) === null, "forgetting removes the sealed file");
  await page2.close();
  await page.close();
});

await test("a key remembered or forgotten in another window of this browser is seen here without reloading", async () => {
  const P = E.people[1];
  const here = await openPage();                          // open before the key is remembered elsewhere
  await here.click('[data-tab="My work"]');
  await here.waitForSelector('[data-testid="key-passphrase"]');
  ok(!(await here.$('[data-testid="key-remembered"]')), "nothing is remembered yet");
  const there = await openPage();
  await unlock(there, P.key, P.passphrase, true);
  await there.waitForSelector('[data-testid="who"]');
  await here.waitForSelector('[data-testid="key-remembered"]');
  ok((await here.textContent('[data-testid="key-remembered"]')).includes(P.name), "offered by name");
  await there.click('[data-testid="key-close"]');
  await there.click('[data-testid="key-forget"]');
  await here.waitForSelector('[data-testid="key-remembered"]', { state: "detached" });
  ok(!(await here.$('[data-testid="who"]')), "and no key is opened here by it");
  await there.close();
  await here.close();
});

await test("nothing failed and nothing was fetched from outside", async () => {
  ok(!errors.length, errors.join("; "));
  ok(!outside.length, outside.join(", "));
});

await browser.close();
console.log(`mywork: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
