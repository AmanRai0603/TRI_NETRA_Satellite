// wasmrun.test.mjs -- Explore -> Run in a page, with the engine in WebAssembly (S8.14 in docs/S8_INVENTORY.md), in Chromium:
// (a) apps/TRI-NETRA.html built with the engine (tools/engine_wasm.py page), opened from file:// with no installed app, opens
//     the regression design and says by name what a page cannot fly (the C flight software, soft OILS and QEMU, campaigns and
//     sweeps, the flight build, a precision orbit outside the design's ephemeris), each with the installed app;
// (b) a bad seed and a bad duration are refused by name, and nothing flies;
// (c) a case flies in the browser with the Rust flight software: its verdicts are the native engine's (`adcs run`, read here
//     from disk, never from the page's code), every metric within DR-vv-003's tolerance for a run on another libm, the flight
//     software build is the native one, the run is "made on this design"; its saved channels have the native channels' columns
//     and rows, and its saved result the native metrics; nothing is fetched from anywhere.
//
//   node tests/browser/wasmrun.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path, fingerprint}, flight: {case, scenario, seed, duration_s},
//                native: {metrics, fsw: {impl, build_id}, channels_header, rows}, tol }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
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
const errors = [], outside = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "run"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

async function openRun() {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
  await page.goto(pathToFileURL(pagePath).href);
  await page.evaluate(() => window.tnShell.ready);
  ok((await page.evaluate(() => window.tnShell.mode)) === "page", "opened as a page, with no installed app");
  await page.setInputFiles('input[data-testid="open-file"]', E.regression.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await page.click('[data-tab="Explore"]');
  await page.waitForSelector('[data-testid="see"]');
  await page.click('[data-tab="Run"]');
  await page.waitForSelector('[data-testid="page-run-go"]', { timeout: 60000 });
  return page;
}
async function saved(page, testid) {
  const [d] = await Promise.all([page.waitForEvent("download"), page.click(`[data-testid="${testid}"]`)]);
  return readFileSync(await d.path(), "utf8");
}
const within = (a, b, tol) => (a === null || b === null ? a === b : Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b)));

await test("(a) from file://, the page flies a case itself and names what it cannot fly, each with the installed app", async () => {
  const page = await openRun();
  ok((await page.$('[data-testid="run-needs-app"]')) === null, "the page carries the engine: it does not say flying needs the app");
  const t = norm(await page.textContent('[data-testid="page-cannot"]'));
  for (const w of [/C flight software/, /soft OILS/, /QEMU/, /campaigns/i, /sweeps/i, /flight build/i, /1 Dec 2026 to 1 Feb 2028/, /installed application/])
    ok(w.test(t), `names ${w}: ${t}`);
  for (const id of ["campaign-needs-app", "sweep-needs-app", "oils-needs-app"]) ok(/TRI-NETRA/.test(await page.textContent(`[data-testid="${id}"]`)), `${id} names the installed app`);
  const fsws = await page.$$eval('[data-testid="page-run-fsw-choice"] option', (o) => o.map((x) => x.value));
  ok(fsws.length === 1 && fsws[0] === "rust", `only the Rust flight software is offered: ${fsws}`);
  const cases = await page.$$eval('[data-testid="page-run-case"] option', (o) => o.map((x) => x.value));
  ok(cases.includes(E.flight.case) && !cases.includes("case_template"), `the design's cases: ${cases}`);
  await page.close();
});

await test("(b) a bad seed and a bad duration are refused by name, and nothing flies", async () => {
  const page = await openRun();
  await page.fill('[data-testid="page-run-seed"]', "one");
  await page.fill('[data-testid="page-run-duration"]', "-5");
  await page.click('[data-testid="page-run-go"]');
  const t = norm(await page.textContent('[data-testid="page-run-refused"]'));
  ok(/Seed: a whole number/.test(t) && /Duration: a number of seconds above zero/.test(t), `refused by name: ${t}`);
  ok((await page.$('[data-testid="page-run-result"]')) === null, "nothing flew");
  await page.close();
});

await test("(c) a case flies in the browser and is the native engine's run as DR-vv-003 holds a run on another libm", async () => {
  const page = await openRun();
  await page.selectOption('[data-testid="page-run-case"]', E.flight.case);
  await page.selectOption('[data-testid="page-run-scenario"]', E.flight.scenario);
  await page.fill('[data-testid="page-run-seed"]', String(E.flight.seed));
  await page.fill('[data-testid="page-run-duration"]', String(E.flight.duration_s));
  await page.click('[data-testid="page-run-go"]');
  await page.waitForSelector('[data-testid="page-run-result"]', { timeout: 240000 });
  ok(norm(await page.textContent('[data-testid="page-run-design"]')).includes(E.regression.fingerprint), "made on this design");
  ok(norm(await page.textContent('[data-testid="page-run-fsw"]')).includes(E.native.fsw.build_id), "the native flight software build");
  const r = JSON.parse(await saved(page, "page-run-json")).result;
  ok(r.fsw.build_id === E.native.fsw.build_id && r.fsw.impl === E.native.fsw.impl, `flight software ${JSON.stringify(r.fsw)}`);
  ok(r.scenario === E.flight.scenario && r.case === E.flight.case && r.seed === E.flight.seed && r.duration_s === E.flight.duration_s, "the flight asked for");
  ok(r.metrics.length === E.native.metrics.length, `${r.metrics.length} metrics, natively ${E.native.metrics.length}`);
  r.metrics.forEach((m, i) => {
    const n = E.native.metrics[i];
    ok(m.id === n.id && m.pass === n.pass, `${m.id}: verdict ${m.pass}, natively ${n.id} ${n.pass}`);
    ok(within(m.value, n.value, E.tol), `${m.id}: ${m.value} in the page, ${n.value} natively`);
  });
  // the screen shows the verdicts the run gave
  const shown = await page.$$eval('[data-testid="page-run-metrics"] tbody tr', (rs) => rs.map((x) => [...x.querySelectorAll("td")].map((c) => c.innerText.trim())));
  ok(shown.length === E.native.metrics.length, `${shown.length} rows on the screen`);
  shown.forEach((row, i) => ok(row[0] === E.native.metrics[i].id && row[4] === (E.native.metrics[i].pass === 1 ? "pass" : E.native.metrics[i].pass === 0 ? "fail" : ""), `row ${row}`));
  const csv = (await saved(page, "page-run-csv")).trimEnd().split("\n");
  ok(csv[0] === E.native.channels_header, "the native channels' columns");
  ok(csv.length - 1 === E.native.rows, `${csv.length - 1} rows, natively ${E.native.rows}`);
  ok((await page.$$('[data-testid="page-runs"] tbody tr')).length === 1, "listed as flown in this page");
  await page.close();
});

await test("nothing was fetched from outside the page, and no script failed", async () => {
  ok(outside.length === 0, `requests: ${outside.join(", ")}`);
  ok(errors.length === 0, `page errors: ${errors.join("; ")}`);
});

await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
