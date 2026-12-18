// explore.test.mjs -- Explore, Released and compare (docs/OPERATING_2_0.md section 4, the Explore workspace: "today's design or any
// released one: ... compare"; S8.15b in docs/S8_INVENTORY.md), in Chromium, from file:// or (E.installed) in the page the installed app
// serves with the drive opened by its path (tests/browser/app_drive.mjs). The drive is the example group's with two released designs made
// from the converted design: design/archive/design-2026.12.1.tnrel (the converted design as it is) and design/design-2026.12.2.tnrel (the
// same with two case rows and a stated node changed), the latter also as design/design.tnrel.
// (a) the drive's released designs are listed (version, folder, signature verdict), and the one in design/archive/ opens in Explore as
//     the open design: its kind, where it was opened from, its fingerprint and its node count, read here with sqlite;
// (b) the open (archived) design and design/design-2026.12.2.tnrel side by side: the rows that differ table by table are `tndb compare`'s
//     counts; the nodes whose content differs, the stated value on each side, the case rows that differ, and the closures whose
//     answer, verdict or why differ (with the ADCS's verdict on each) are those read with sqlite and given by tools/health.py on each design
//     (with the same evidence), never by the page's code;
// (c) the same design on both sides is refused by name, and a file that is not a design file is refused by name and opens nothing.
//
//   node tests/browser/explore.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { drive, installed, app: {url, root} | null, evidence, released: [{version, file, folder}], archive: {file, fingerprint, nodes},
//                right, case, tables: [[table, a, b]], nodes: [ids], value: {id, a, b}, cases: [[case, key, a, b]], closures: [{id, a, b}], adcs: {a, b},
//                notDesign }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { appDrive, walk } from "./app_drive.mjs";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 600 s")), 600000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const norm = (s) => String(s).replace(/\s+/g, " ").trim();
const errors = [], outside = [];
const RANGE = { whole: "closes for the whole range", part: "closes for part of the range", fails: "fails for all of it", blocked: "blocked" };
const words = (c) => `${c.answer} · ${RANGE[c.verdict] || c.verdict}`;
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
ctx.setDefaultTimeout(120000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "run", "variation", "compare", "mywork-key", "mywork"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });
const rowsOf = (page, id) => page.$$eval(`[data-testid="${id}"] tbody tr`, (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/\s+/g, " ").trim())));

// the drive as a picked folder offers it (read-only here: nothing is written)
const putDrive = (page, files) => page.evaluate((files) => {
  const err = (n) => { const e = new Error(`${n}: not found`); e.name = "NotFoundError"; return e; };
  const dir = (nm) => ({ kind: "directory", name: nm, kids: new Map(),
    async *entries() { for (const [k, v] of [...this.kids.entries()]) yield [k, v]; },
    async getDirectoryHandle(n) { const k = this.kids.get(n); if (!k || k.kind !== "directory") throw err(n); return k; },
    async getFileHandle(n) { const k = this.kids.get(n); if (!k || k.kind !== "file") throw err(n); return k; },
    async removeEntry() { throw new Error("read-only in this test"); } });
  const file = (nm, bytes) => ({ kind: "file", name: nm, bytes,
    async getFile() { const f = this; return { name: nm, size: f.bytes.length, lastModified: 1, async arrayBuffer() { return f.bytes.slice().buffer; }, async text() { return new TextDecoder().decode(f.bytes); } }; },
    async createWritable() { throw new Error("read-only in this test"); } });
  const top = dir("the-drive");
  for (const [rel, b64] of Object.entries(files)) {
    let d = top;
    const parts = rel.split("/");
    for (const p of parts.slice(0, -1)) { if (!d.kids.has(p)) d.kids.set(p, dir(p)); d = d.kids.get(p); }
    d.kids.set(parts.at(-1), file(parts.at(-1), Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  }
  window.__drive = top;
}, files);

const A = E.installed ? appDrive(E) : null;
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(e.message));
page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url()) && !(A && r.url().startsWith(E.app.url))) outside.push(r.url()); });
if (A) {
  await A.open(page, A.put(walk(E.drive)));
} else {
  await page.goto(pathToFileURL(pagePath).href);
  await page.evaluate(() => window.tnShell.ready);
  await putDrive(page, walk(E.drive));
  await page.evaluate(() => window.tnShell.openDrive(window.__drive));
  await page.waitForSelector('[data-testid="design-header"]');
}
async function released() {
  await page.click('[data-tab="Explore"]');
  await page.waitForSelector('[data-testid="see"]');
  await page.click('[data-tab="Released and compare"]');
  await page.waitForSelector('[data-testid="released"]');
}

await test("(a) the drive's released designs are listed, and one of design/archive/ opens in Explore as the open design", async () => {
  await released();
  await page.waitForSelector('[data-testid="rel-designs"] tbody tr');
  const rows = await rowsOf(page, "rel-designs");
  ok(rows.length === E.released.length, `${rows.length} released designs listed, the drive holds ${E.released.length}: ${JSON.stringify(rows)}`);
  for (const r of E.released) {
    const row = rows.find((x) => x[1] === r.file);
    ok(row && row[0] === r.version, `${r.file} listed with its version ${r.version}: ${JSON.stringify(row)}`);
    ok(row[2].startsWith(r.folder === "design/archive" ? "archive" : "released"), `${r.file}: where, ${row[2]}`);
    ok(/not signed/.test(row[4]), `${r.file}: its signature verdict said (these test copies are not signed): ${row[4]}`);
  }
  const i = rows.findIndex((x) => x[1] === E.archive.file);
  await page.click(`[data-testid="rel-designs"] tbody tr:nth-child(${i + 1}) [data-testid="rel-open"]`);
  await page.waitForFunction((f) => (document.querySelector('[data-testid="design-opened-from"]') || {}).textContent === f, E.archive.file);
  ok(norm(await page.textContent('[data-testid="design-kind"]')) === "released", "the open design is a released one");
  ok(norm(await page.textContent('[data-testid="fingerprint"]')) === E.archive.fingerprint, "its fingerprint, read with sqlite");
  ok(norm(await page.textContent('[data-testid="count-nodes"]')) === String(E.archive.nodes), "its nodes, counted with sqlite");
  // Explore shows it, as it shows today's design
  await page.waitForSelector('[data-testid="see"]');
  ok(norm(await page.textContent('[data-testid="see"] > p')).includes(`${E.archive.nodes} nodes`), "Explore shows the released design");
});

await test("(b) two designs side by side: the tables, values, case rows, closures and verdicts that differ are tndb compare's, sqlite's and health.py's", async () => {
  await released();
  if (E.evidence) await page.setInputFiles('input[data-testid="cmp-evidence-file"]', E.evidence);
  else await page.waitForFunction(() => !!(window.tnShell.app.see && window.tnShell.app.see.evidence.bundle), null, { timeout: 60000 });
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="cmp-a"] option').length >= n, E.released.length + 1);
  await page.selectOption('[data-testid="cmp-a"]', "(the open design)");
  await page.selectOption('[data-testid="cmp-b"]', E.right);
  await page.selectOption('[data-testid="cmp-case"]', E.case);
  await page.click('[data-testid="cmp-go"]');
  await page.waitForSelector('[data-testid="cmp-summary"]', { timeout: 300000 });
  const tables = (await rowsOf(page, "cmp-tables")).map((r) => [r[0], Number(r[1]), Number(r[2])]);
  ok(JSON.stringify(tables) === JSON.stringify(E.tables), `the rows that differ, table by table: ${JSON.stringify(tables)}; tndb compare: ${JSON.stringify(E.tables)}`);
  const nodes = await rowsOf(page, "cmp-nodes");
  ok(JSON.stringify(nodes.map((r) => r[0]).sort()) === JSON.stringify(E.nodes), `the nodes that differ: ${nodes.map((r) => r[0])}; sqlite: ${E.nodes}`);
  const v = nodes.find((r) => r[0] === E.value.id);
  ok(v && v[1] === "changed" && v[3] === E.value.a && v[4] === E.value.b, `${E.value.id}'s stated value, ${E.value.a} -> ${E.value.b}: ${JSON.stringify(v)}`);
  const cases = (await rowsOf(page, "cmp-cases")).map((r) => [r[0], r[1], r[3], r[4]]);
  ok(JSON.stringify(cases) === JSON.stringify(E.cases), `the case rows that differ: ${JSON.stringify(cases)}; sqlite: ${JSON.stringify(E.cases)}`);
  const cl = await rowsOf(page, "cmp-closures");
  ok(cl.length === E.closures.length, `${cl.length} closures differ; health.py: ${E.closures.length} (${E.closures.map((c) => c.id)})`);
  for (const c of E.closures) {
    const r = cl.find((x) => x[0] === c.id);
    ok(r, `${c.id} differs, as health.py says`);
    ok(r[2] === words(c.a) && r[3] === words(c.b), `${c.id}: ${r[2]} -> ${r[3]}; health.py ${words(c.a)} -> ${words(c.b)}`);
  }
  const adcs = norm(await page.textContent('[data-testid="cmp-adcs"]'));
  ok(adcs.includes(`${E.adcs.a} on the left`) && adcs.includes(`${E.adcs.b} on the right`), `the ADCS on each side: ${adcs}; health.py ${E.adcs.a}, ${E.adcs.b}`);
  const facts = new Map((await rowsOf(page, "cmp-facts")).map((r) => [r[0], r]));
  ok(facts.get("version")[1] === "2026.12.1" && facts.get("version")[2] === "2026.12.2", `the versions side by side: ${facts.get("version")}`);
});

await test("(c) the same design twice, and a file that is not a design, are refused by name", async () => {
  await released();
  await page.selectOption('[data-testid="cmp-a"]', E.right);
  await page.selectOption('[data-testid="cmp-b"]', E.right);
  await page.click('[data-testid="cmp-go"]');
  ok(/Left and right are the same design/.test(norm(await page.textContent('[data-testid="cmp-out"]'))), "the same design twice is refused");
  await page.setInputFiles('input[data-testid="rel-open-file"]', E.notDesign);
  await page.waitForSelector('[data-testid="rel-refused"] .tn-banner');
  const t =norm(await page.textContent('[data-testid="rel-refused"]'));
  ok(/Not opened/.test(t) && /not a design file/.test(t), `refused by name: ${t}`);
  ok(norm(await page.textContent('[data-testid="design-opened-from"]')) === E.archive.file, "the open design is still the one opened");
});

await test("nothing was fetched from outside, and no script failed", async () => {
  ok(outside.length === 0, `requests: ${outside.join(", ")}`);
  ok(errors.length === 0, `page errors: ${errors.join("; ")}`);
});

await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
