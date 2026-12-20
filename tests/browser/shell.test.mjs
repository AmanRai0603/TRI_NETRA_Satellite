// shell.test.mjs -- the one shell (apps/TRI-NETRA.html, S8.2 in docs/S8_INVENTORY.md) in Chromium:
// (a) from file://, it opens the converted design (a .tndb) and shows the five workspaces and the
// design's header with the group and node counts; (b) it opens the example group's drive folder and
// reads the design built in it, and says by name what a drive with none needs; (c) served by the
// installed app, it builds today's design from the drive through the app's route and shows the same
// header; (d) the Drive pack (tools/drive_pack.py): its application, the page with the engine, opens its 2.0 drive from
// file:// with nothing installed. The counts come from the databases (tests/test_pages.py counts them with sqlite), never
// from the page's code.
//
//   node tests/browser/shell.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path, groups, nodes, fingerprint}, drive: {dir, groups, nodes, fingerprint, bare},
//                app: {url, drive, groups, nodes, fingerprint} | null }
//          or, for the Drive pack alone (PAGE.html is then the pack's apps/TRI-NETRA.html):
//              { pack: {dir, groups, nodes, fingerprint} }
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
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 120 s")), 120000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const WORKSPACES = ["My work", "Node", "System", "Programme", "Explore"];
const FILL = { "My work": "Open your key", Node: "No node chosen", System: "ADCS budget", Programme: "decisions need the drive and your key", Explore: "See" };

const errors = [], outside = [];
async function openPage(url, ctx) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url()) && !r.url().startsWith(url.split("/").slice(0, 3).join("/"))) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  return page;
}
async function header(page) { await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 }); return page.textContent('[data-testid="design-header"]'); }
async function counts(page) {
  return { groups: Number(await page.textContent('[data-testid="count-groups"]')), nodes: Number(await page.textContent('[data-testid="count-nodes"]')),
           fingerprint: await page.textContent('[data-testid="fingerprint"]') };
}
async function workspaces(page) {
  // since 3.0 (C2) each workspace is an entry of the rail, in its group (Design: Node, System; Run: Explore; Change: My work; Manage:
  // Programme), so they are found in the rail's order; tests/browser/rail.test.mjs holds the rail itself
  const got = await page.$$eval('[data-testid="rail"] [data-tab]', (b) => b.map((x) => x.getAttribute("data-tab")));
  ok(JSON.stringify([...got].sort()) === JSON.stringify([...WORKSPACES].sort()) && got.length === WORKSPACES.length, `workspaces: ${got.join(", ")}`);
  for (const w of WORKSPACES) {
    await page.click(`[data-tab="${w}"]`);
    const t = await page.textContent('[data-testid="workspace"]');
    ok(t.includes(FILL[w]) && t.includes(w), `${w}: ${t.slice(0, 200)}`);
  }
}

const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
ctx.setDefaultTimeout(20000);

if (!E.pack) {
await test("(a) from file://, it opens the converted design and shows the five workspaces and the header", async () => {
  const page = await openPage(pathToFileURL(pagePath).href, ctx);
  ok((await page.textContent("body")).includes("Open a design database"), "it starts by offering to open a database");
  await page.setInputFiles('[data-testid="open-file"] input[type=file], input[data-testid="open-file"]', E.regression.path);
  const t = await header(page);
  const c = await counts(page);
  ok(c.groups === E.regression.groups && c.nodes === E.regression.nodes, `${JSON.stringify(c)} vs ${JSON.stringify(E.regression)}`);
  ok(c.fingerprint === E.regression.fingerprint, c.fingerprint);
  ok(t.includes("design.tndb") || t.includes("today"), t);
  await workspaces(page);
  ok(await page.evaluate(() => window.tnShell.mode) === "page", "file:// is the page's way");
  await page.close();
});

await test("(a) a file that is not a design is refused by its name", async () => {
  const page = await openPage(pathToFileURL(pagePath).href, ctx);
  await page.setInputFiles('input[data-testid="open-file"]', { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello, not a database at all, just some text that is long enough to pass for a file but is not SQLite".repeat(3)) });
  await page.waitForSelector('[data-testid="refused"]');
  ok((await page.textContent('[data-testid="refused"]')).includes("notes.txt"), "names the file");
  ok(!(await page.$('[data-testid="design-header"]')), "no header for a refused file");
  await page.close();
});
}

function walk(dir, base = dir, out = {}) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, base, out); else out[path.relative(base, p).split(path.sep).join("/")] = readFileSync(p).toString("base64");
  }
  return out;
}
// From file:// the browser's private folder (OPFS) is not offered, and a picked folder needs a person, so the
// drive is handed over as a folder with the interface a picked one has: name, entries(), getDirectoryHandle,
// getFileHandle(...).getFile() (what the page's adapter uses, and nothing more).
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
    const at = Date.now();
    d.kids.set(parts.at(-1), { kind: "file", name: parts.at(-1), async getFile() { return { name: parts.at(-1), size: bytes.length, lastModified: at, async arrayBuffer() { return bytes.slice().buffer; } }; } });
  }
  window.__drive = root;
}, [name, files]);

if (!E.pack) {
await test("(b) it opens the example group's drive and reads the design built in it", async () => {
  const page = await openPage(pathToFileURL(pagePath).href, ctx);
  await putDrive(page, "drive-built", walk(E.drive.dir));
  await page.evaluate(() => window.tnShell.openDrive(window.__drive));
  await header(page);
  const c = await counts(page);
  ok(c.groups === E.drive.groups && c.nodes === E.drive.nodes && c.fingerprint === E.drive.fingerprint, `${JSON.stringify(c)} vs ${JSON.stringify(E.drive)}`);
  await workspaces(page);
  await page.close();
});

await test("(b) a drive with no built design says by name that the installed app builds it", async () => {
  const page = await openPage(pathToFileURL(pagePath).href, ctx);
  await putDrive(page, "drive-bare", walk(E.drive.bare));
  await page.evaluate(() => window.tnShell.openDrive(window.__drive));
  await page.waitForSelector('[data-testid="refused"]');
  const t = await page.textContent('[data-testid="refused"]');
  ok(t.includes("drive-bare") && t.includes("installed app") && t.includes("design.tndb"), t);
  ok(!(await page.$('[data-testid="design-header"]')), "no header");
  await page.close();
});

await test("(b) a folder that is not a drive is refused by name", async () => {
  const page = await openPage(pathToFileURL(pagePath).href, ctx);
  await putDrive(page, "not-a-drive", { "readme.txt": Buffer.from("x").toString("base64") });
  await page.evaluate(() => window.tnShell.openDrive(window.__drive));
  await page.waitForSelector('[data-testid="refused"]');
  const t = await page.textContent('[data-testid="refused"]');
  ok(t.includes("not-a-drive") && t.includes("groups"), t);
  await page.close();
});

if (E.app) {
  await test("(c) served by the installed app, it builds today's design from the drive and shows the same header", async () => {
    const reqs = [];
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => reqs.push(`${r.method()} ${new URL(r.url()).pathname}`));
    await page.goto(E.app.url);
    await page.evaluate(() => window.tnShell.ready);
    ok(await page.evaluate(() => window.tnShell.mode) === "app", "the page finds the app by /v1/ping");
    ok(!(await page.$('[data-testid="design-header"]')), "the app opened no design yet");
    await page.fill('[data-testid="drive-path"]', E.app.drive);
    await page.click('[data-testid="build-design"]');
    await header(page);
    const c = await counts(page);
    ok(c.groups === E.app.groups && c.nodes === E.app.nodes && c.fingerprint === E.app.fingerprint, `${JSON.stringify(c)} vs ${JSON.stringify(E.app)}`);
    ok(reqs.includes("POST /v1/design/build") && reqs.includes("GET /v1/design/file"), reqs.join(", "));
    await workspaces(page);
    const sig = await page.evaluate(async () => { const r = await fetch("/v1/design/file"); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, new TextDecoder().decode(b.slice(0, 15)), b.length]; });
    ok(sig[0] === 200 && sig[1] === "SQLite format 3" && sig[2] > 100, JSON.stringify(sig));
    await page.close();
  });

  await test("(c) a drive that is not there is refused by name, through the page", async () => {
    const page = await ctx.newPage();
    await page.goto(E.app.url);
    await page.evaluate(() => window.tnShell.ready);
    await page.fill('[data-testid="drive-path"]', "/no/such/drive-xyz");
    await page.click('[data-testid="build-design"]');
    await page.waitForSelector('[data-testid="refused"]');
    ok((await page.textContent('[data-testid="refused"]')).includes("/no/such/drive-xyz"), "names the drive");
    await page.close();
  });
}
}

// every file under dir, with its size: [[relative path, bytes]]
function sizes(dir, base = dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) sizes(p, base, out); else out.push([path.relative(base, p).split(path.sep).join("/"), statSync(p).size]);
  }
  return out;
}
// The Drive pack's drive is large (every group, node and release of the converted design), so the folder handed to the page
// holds the names only, and a file's bytes are read from disk when the page asks for them (through __packRead).
const putLazyDrive = (page, name, rels) => page.evaluate(([name, rels]) => {
  const dir = (nm) => ({ kind: "directory", name: nm, kids: new Map(),
    async *entries() { yield* this.kids.entries(); },
    async getDirectoryHandle(n) { const k = this.kids.get(n); if (!k || k.kind !== "directory") { const e = new Error(n); e.name = "NotFoundError"; throw e; } return k; },
    async getFileHandle(n) { const k = this.kids.get(n); if (!k || k.kind !== "file") { const e = new Error(n); e.name = "NotFoundError"; throw e; } return k; } });
  const root = dir(name);
  const at = Date.now();
  for (const [rel, size] of rels) {
    let d = root;
    const parts = rel.split("/");
    for (const p of parts.slice(0, -1)) { if (!d.kids.has(p)) d.kids.set(p, dir(p)); d = d.kids.get(p); }
    d.kids.set(parts.at(-1), { kind: "file", name: parts.at(-1), async getFile() {
      return { name: parts.at(-1), size, lastModified: at, async arrayBuffer() { const b64 = await window.__packRead(rel); return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer; } };
    } });
  }
  window.__drive = root;
}, [name, rels]);

if (E.pack) {
  await test("(d) the Drive pack's application, from file://, opens the Drive pack's drive with nothing installed", async () => {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
    await page.exposeFunction("__packRead", (rel) => readFileSync(path.join(E.pack.dir, ...rel.split("/"))).toString("base64"));
    await page.goto(pathToFileURL(pagePath).href);
    await page.evaluate(() => window.tnShell.ready);
    ok(await page.evaluate(() => (document.getElementById("tn-engine-wasm")?.textContent || "").length > 1000), "the page carries the engine");
    await putLazyDrive(page, "Trinetra Database", sizes(E.pack.dir));
    await page.evaluate(() => window.tnShell.openDrive(window.__drive));
    const t = await header(page);
    const c = await counts(page);
    ok(c.groups === E.pack.groups && c.nodes === E.pack.nodes && c.fingerprint === E.pack.fingerprint, `${JSON.stringify(c)} vs ${JSON.stringify(E.pack)}`);
    ok(t.includes("design.tndb"), t);
    ok(await page.evaluate(() => window.tnShell.mode) === "page", "from file://, the page's way");
    await workspaces(page);
    await page.close();
  });
}

await test("nothing failed and nothing was fetched from outside", async () => {
  ok(!errors.length, errors.join("; "));
  ok(!outside.length, outside.join(", "));
});

await browser.close();
console.log(`shell: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
