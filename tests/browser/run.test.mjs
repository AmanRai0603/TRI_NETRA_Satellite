// run.test.mjs -- Explore -> Run (S8.5 in docs/S8_INVENTORY.md), in Chromium:
// (a) from file://, the Run view says by name that flying needs the installed app, and offers no flight;
// (b) served by the installed app on the regression design, it flies a SHORT run (detumble_ais, Rust flight software, 60 s)
//     into a temporary store, refuses a bad seed and a bad duration by name, shows progress, lists the run with the metrics
//     the run's manifest holds (read here from disk, never from the page's code), opens one of its figures and its report
//     (and prints it), keeps its export, says "made on this design" and names the flight image it flew;
//     The case's scenario list holds its own scenarios first, then the others whose product fits its class (B1, docs/PLAN_3_0.md D3).
// (c) a run whose manifest names another design says "made on another design <fingerprint>", and one that does not record
//     its flight software build says so by name.
//
//   node tests/browser/run.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path, fingerprint}, app: {url, store}, images: "<flight_images/index.json>" }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, writeFileSync, cpSync, existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 300 s")), 300000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const norm = (s) => s.replace(/\s+/g, " ").trim();
// the words docs/PLAN_3_0.md A5 gives for a metric judged against a proposal (written here, not taken from the page's code)
const PROPOSAL_MARK = "judged against a proposal, not a requirement";
const errors = [], outside = [];

const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => {
  try { for (const k of ["shell-start", "shell-open", "see", "health", "run"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ }
  window.print = () => { window.__printed = true; };      // a print dialog cannot be driven: what matters is that the page asks for one
});

async function openRun(url, designFile) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = url.startsWith("file:") ? "file:" : url.split("/").slice(0, 3).join("/");
  page.on("request", (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(origin)) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  if (designFile) await page.setInputFiles('input[data-testid="open-file"]', designFile);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await page.click('[data-tab="Explore"]');
  await page.waitForSelector('[data-testid="see"]');
  await page.click('[data-tab="Run"]');
  await page.waitForSelector('[data-testid="run"]');
  return page;
}

const runDirs = () => {
  const d = path.join(E.app.store, "app");
  return existsSync(d) ? readdirSync(d).filter((n) => existsSync(path.join(d, n, "manifest.json"))).sort() : [];
};
const manifest = (name) => JSON.parse(readFileSync(path.join(E.app.store, "app", name, "manifest.json"), "utf8"));

await test("(a) from file://, the Run view says flying needs the installed app, by name, and offers no flight", async () => {
  const page = await openRun(pathToFileURL(pagePath).href, E.regression.path);
  const t = norm(await page.textContent('[data-testid="run-needs-app"]'));
  ok(/installed app/i.test(t) && /TRI-NETRA/.test(t), `names the installed app: ${t}`);
  ok(/Rust/.test(t) && /WebAssembly/.test(t), `says when a page could fly (Rust flight software, engine for WebAssembly): ${t}`);
  ok((await page.$('[data-testid="run-go"]')) === null || (await page.isDisabled('[data-testid="run-go"]')), "no flight can be started");
  ok((await page.$$('[data-testid="runs-table"] tbody tr')).length === 0, "no runs are listed from a page");
  await page.close();
});

let flown = null;
await test("(b) the installed app flies a short run into a temporary store, and the Run view shows it", async () => {
  ok(runDirs().length === 0, "the temporary store starts empty");
  const page = await openRun(E.app.url + "/");
  ok((await page.textContent('[data-testid="design-header"]')).includes(E.regression.fingerprint), "the app opened the regression design");
  ok((await page.$('[data-testid="run-needs-app"]')) === null, "the installed app does not say it is needed");
  // the case and scenario lists come from the opened design
  await page.waitForSelector('[data-testid="run-case"] option', { state: "attached" });
  const cases = await page.$$eval('[data-testid="run-case"] option', (o) => o.map((x) => x.value));
  ok(cases.includes("ais_3u"), `cases: ${cases}`);
  await page.selectOption('[data-testid="run-case"]', "ais_3u");
  const scens = await page.$$eval('[data-testid="run-scenario"] option', (o) => o.map((x) => x.value));
  ok(scens.includes("detumble_ais"), `scenarios: ${scens}`);
  // B1 (D3): the case's own scenarios first, then the others whose product fits its class (the lists worked out from the design with sqlite)
  const L = E.lists.ais_3u, same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  ok(scens.length === L.own.length + L.fits.length, `${scens.length} offered; ${L.own.length} own and ${L.fits.length} that fit`);
  ok(same(scens.slice(0, L.own.length), L.own), `the case's own ${L.own.length} come first: ${scens.slice(0, L.own.length)}`);
  ok(same(scens.slice(L.own.length), L.fits), `then the ${L.fits.length} that fit its class: ${scens.slice(L.own.length)}`);
  await page.selectOption('[data-testid="run-scenario"]', "detumble_ais");
  await page.selectOption('[data-testid="run-fsw"]', "rust");
  // refusals, by name, before anything flies
  await page.fill('[data-testid="run-seed"]', "1.5");
  await page.fill('[data-testid="run-duration"]', "60");
  await page.click('[data-testid="run-go"]');
  let t = norm(await page.textContent('[data-testid="run-refused"]'));
  ok(/Seed/.test(t) && /whole number/.test(t), `a bad seed is refused by name: ${t}`);
  await page.fill('[data-testid="run-seed"]', "1");
  await page.fill('[data-testid="run-duration"]', "soon");
  await page.click('[data-testid="run-go"]');
  t = norm(await page.textContent('[data-testid="run-refused"]'));
  ok(/Duration/.test(t) && /seconds/.test(t), `a bad duration is refused by name: ${t}`);
  ok(runDirs().length === 0, "nothing flew");
  // the flight
  await page.fill('[data-testid="run-duration"]', "60");
  await page.click('[data-testid="run-go"]');
  await page.waitForSelector('[data-testid="run-progress"]');
  ok(/detumble_ais/.test(await page.textContent('[data-testid="run-progress"]')), "progress names the scenario being flown");
  await page.waitForSelector('[data-testid="run-result"]', { timeout: 240000 });
  const dirs = runDirs();
  ok(dirs.length === 1, `one run in the temporary store: ${dirs}`);
  flown = dirs[0];
  const m = manifest(flown);
  ok(m.scenario === "detumble_ais" && m.case === "ais_3u", "the manifest says what was flown");
  ok(String(m.fsw.impl).startsWith("rust"), `flown on Rust: ${m.fsw.impl}`);
  ok(m.inputs.design && m.inputs.design.fingerprint === E.regression.fingerprint, "the run's manifest records the opened design");
  ok(m.fsw.build_id && m.fsw.build_id.startsWith("trinetra-fsw-rs/"), `the manifest records the flight software build: ${m.fsw.build_id}`);
  // the runs list: this run, with the metrics the manifest holds
  await page.waitForSelector('[data-testid="runs-table"] tbody tr');
  const row = page.locator('[data-testid="runs-table"] tbody tr', { hasText: "detumble_ais" }).first();
  await row.click();
  await page.waitForSelector('[data-testid="run-metrics"] tbody tr');
  const shown = await page.$$eval('[data-testid="run-metrics"] tbody tr', (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.trim())));
  ok(m.metrics.length > 0 && shown.length === m.metrics.length, `${shown.length} metrics on the screen, ${m.metrics.length} in the manifest`);
  for (const mt of m.metrics) {
    const r = shown.find((x) => x[0] === mt.id);
    ok(r, `${mt.id} is listed`);
    const v = Number(r[1]);
    if (mt.value === null || mt.value === undefined) ok(r[1] === "—", `${mt.id}: no value in the manifest, ${r[1]} on the screen`);
    else ok(Math.abs(v - mt.value) <= Math.abs(mt.value) * 1e-3 + 1e-12, `${mt.id}: ${r[1]} on the screen, ${mt.value} in the manifest`);
    const word = mt.pass === 1 ? "pass" : mt.pass === 0 ? "fail" : "";
    ok(r[4] === word, `${mt.id}: verdict ${r[4]} vs ${word}`);
    // a metric judged against a proposal says so beside its requirement, and only that one (docs/PLAN_3_0.md A5)
    ok(r[3].includes(PROPOSAL_MARK) === (mt.unconfirmed === true), `${mt.id}: requirement "${r[3]}", unconfirmed ${mt.unconfirmed}`);
  }
  const peak = m.metrics.find((x) => x.id === "power_peak");
  ok(peak && peak.unconfirmed === true, "detumble_ais's power_peak is judged against the developer's proposal (proposal.req.ppk)");
  ok(shown.find((x) => x[0] === "power_peak")[3].includes(PROPOSAL_MARK), "and the Run view says so beside its requirement");
  // the design and flight image that made it
  t = norm(await page.textContent('[data-testid="run-design"]'));
  ok(t.includes("made on this design"), `made on this design: ${t}`);
  const img = norm(await page.textContent('[data-testid="run-image"]'));
  ok(img.includes(m.fsw.build_id), `the build id is named: ${img}`);
  const idx = JSON.parse(readFileSync(E.images, "utf8")).images.filter((i) => i.runtime_version === m.fsw.build_id && i.target === "posix-rs");
  if (idx.length) {
    for (const i of idx) ok(img.includes(i.file) && img.includes(i.image_sha256.slice(0, 16)), `the sealed image ${i.file} is named: ${img}`);
  } else ok(/No sealed image/.test(img), `no sealed image matches, and it says so: ${img}`);
  // a figure, drawn
  await page.waitForSelector('[data-testid="run-figures"] img[data-figure]');
  const loaded = await page.$eval('[data-testid="run-figures"] img[data-figure]', (i) => new Promise((res) => (i.complete ? res(i.naturalWidth) : i.addEventListener("load", () => res(i.naturalWidth)))));
  ok(loaded > 0, "a figure is drawn");
  // the report, opened and printed
  const [open] = await Promise.all([ctx.waitForEvent("page"), page.click('[data-testid="run-open-report"]')]);
  await open.waitForLoadState("load");
  ok(/detumble_ais/.test(await open.textContent("body")) && open.url().includes("/v1/report"), "the report opens");
  ok((await open.textContent("body")).includes(PROPOSAL_MARK), "the run's report says power_peak was judged against a proposal");
  await open.close();
  const [pr] = await Promise.all([ctx.waitForEvent("page"), page.click('[data-testid="run-print-report"]')]);
  await pr.waitForLoadState("load");
  await pr.waitForFunction(() => window.__printed === true, null, { timeout: 15000 });
  await pr.close();
  // the export
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="run-export"]')]);
  ok(/\.trinetra$/.test(dl.suggestedFilename()), `export file: ${dl.suggestedFilename()}`);
  const p = await dl.path();
  ok(readFileSync(p).subarray(0, 2).toString() === "PK", "the export is a zip");
  await page.close();
});

await test("(c) a run made on another design, and one that does not record its flight software build, say so by name", async () => {
  ok(flown, "(b) flew a run");
  const root = path.join(E.app.store, "app");
  const other = `${flown}-other`, bare = `${flown}-bare`;
  const fake = "f".repeat(63) + "0";
  cpSync(path.join(root, flown), path.join(root, other), { recursive: true });
  cpSync(path.join(root, flown), path.join(root, bare), { recursive: true });
  const mo = manifest(other); mo.inputs.design.fingerprint = fake;
  writeFileSync(path.join(root, other, "manifest.json"), JSON.stringify(mo));
  const mb = manifest(bare); delete mb.fsw.build_id;
  writeFileSync(path.join(root, bare, "manifest.json"), JSON.stringify(mb));
  const page = await openRun(E.app.url + "/");
  await page.waitForSelector('[data-testid="runs-table"] tbody tr');
  const rows = await page.$$('[data-testid="runs-table"] tbody tr');
  ok(rows.length === 3, `three runs listed: ${rows.length}`);
  const listed = await page.$$eval('[data-testid="runs-table"] tbody tr', (rs) => rs.map((r) => r.innerText.replace(/\s+/g, " ")));
  ok(listed.some((x) => x.includes("another design")) && listed.some((x) => x.includes("this design")), `the list says which design: ${listed}`);
  await page.locator('[data-testid="runs-table"] tbody tr', { hasText: "another design" }).first().click();
  await page.waitForSelector('[data-testid="run-design"]');
  ok(norm(await page.textContent('[data-testid="run-design"]')).includes(`made on another design ${fake}`), "made on another design <fingerprint>");
  await page.locator('[data-testid="runs-table"] tbody tr', { hasText: "no build recorded" }).first().click();
  await page.waitForFunction(() => /does not record its flight software build/.test(document.querySelector('[data-testid="run-image"]')?.textContent || ""));
  await page.close();
});

await test("(d) the installed app flies the C flight software too: the manifest names it and its build, and the Run view lists it", async () => {
  // S8.15: a case flown with C (D2: the C flight software is the installed app's; the page refuses it by name)
  const before = runDirs();
  const page = await openRun(E.app.url + "/");
  await page.waitForSelector('[data-testid="run-case"] option', { state: "attached" });
  await page.selectOption('[data-testid="run-case"]', "ais_3u");
  await page.selectOption('[data-testid="run-scenario"]', "detumble_ais");
  await page.selectOption('[data-testid="run-fsw"]', "c");
  await page.fill('[data-testid="run-seed"]', "2");
  await page.fill('[data-testid="run-duration"]', "30");
  await page.click('[data-testid="run-go"]');
  await page.waitForSelector('[data-testid="run-result"]', { timeout: 240000 });
  const made = runDirs().filter((n) => !before.includes(n));
  ok(made.length === 1, `one run: ${made}`);
  const m = manifest(made[0]);
  ok(String(m.fsw.impl).toLowerCase().startsWith("c"), `flown on C: ${m.fsw.impl}`);
  ok(m.fsw.build_id && !m.fsw.build_id.startsWith("trinetra-fsw-rs/"), `the C build is recorded: ${m.fsw.build_id}`);
  ok(m.inputs.design && m.inputs.design.fingerprint === E.regression.fingerprint, "made on the opened design");
  await page.waitForSelector('[data-testid="runs-table"] tbody tr');
  await page.waitForFunction((impl) => [...document.querySelectorAll('[data-testid="runs-table"] tbody tr')].some((r) => r.textContent.includes(impl)), String(m.fsw.impl));
  await page.close();
});

await test("the page asked for nothing outside, and raised no error", async () => {
  ok(outside.length === 0, `outside requests: ${outside}`);
  ok(errors.length === 0, `page errors: ${errors}`);
});

await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
