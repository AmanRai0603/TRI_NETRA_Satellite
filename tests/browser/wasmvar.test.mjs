// wasmvar.test.mjs -- Explore -> Variations flown in a page (S8.15b in docs/S8_INVENTORY.md; P4 and S8.7 as a page), in Chromium:
// apps/TRI-NETRA.html built with the engine in WebAssembly (tools/engine_wasm.py page), opened from file:// with no installed app.
// (a) a variation of ais_3u (two case rows and a flight parameter) with no scenario chosen is refused by name, and nothing flies;
// (b) flown beside its base in the browser with the Rust flight software (same seed and duration): the KPI table holds each metric of
//     the two runs, every verdict the native engine's (`adcs run` of the base, and of the variation's own case file with its setting
//     as --set, as POST /v1/variation/run flies it installed; read here from disk, never from the page's code) and every value within
//     DR-vv-003's tolerance for a run on another libm; the variation's case rows judge it (the req.pavg it flies); both runs are kept,
//     tagged with the variation, and listed in Explore, Run with the runs flown in the page, where the variation run's setting is
//     in its request and its metrics are the native variation run's.
//
//   node tests/browser/wasmvar.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path, fingerprint}, id, base, scenario, lines, seed, duration_s, set,
//                native: {base: {metrics}, variation: {metrics}}, tol, pavg: {before, after} }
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
const norm = (s) => String(s).replace(/\s+/g, " ").trim();
const errors = [], outside = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "run", "variation"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });
const rowsOf = (page, id) => page.$$eval(`[data-testid="${id}"] tbody tr`, (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/\s+/g, " ").trim())));
const within = (a, b, tol) => (a === null || b === null || a === undefined || b === undefined ? a === b : Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b)));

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
await page.click('[data-tab="Variations"]');
await page.waitForSelector('[data-testid="var-in-page"]', { timeout: 60000 });

await test("(a) a variation with no scenario to fly is refused by name in the page, and nothing flies", async () => {
  ok((await page.$('[data-testid="var-needs-app"]')) === null, "the page carries the engine: it does not say flying needs the app");
  const fsws = await page.$$eval('[data-testid="var-fsw"] option', (o) => o.map((x) => x.value));
  ok(fsws.length === 1 && fsws[0] === "rust", `only the Rust flight software is offered: ${fsws}`);
  await page.fill('[data-testid="var-id"]', E.id);
  await page.selectOption('[data-testid="var-base"]', E.base);
  for (const ln of E.lines) {
    await page.fill('[data-testid="var-key"]', ln.key);
    await page.fill('[data-testid="var-value"]', ln.value || "");
    await page.click('[data-testid="var-add"]');
  }
  ok((await rowsOf(page, "var-lines")).length === E.lines.length, "every change taken");
  await page.selectOption('[data-testid="var-scenario"]', "");
  await page.click('[data-testid="var-go"]');
  const t = norm(await page.textContent('[data-testid="var-fly-refused"]'));
  ok(/Scenario: choose the flight/.test(t), `refused by name: ${t}`);
  ok((await page.$('[data-testid="var-kpis"]')) === null, "nothing flew");
});

await test("(b) flown beside its base in the browser: each KPI the native engine's, as DR-vv-003 holds a run on another libm; both runs kept and listed", async () => {
  await page.selectOption('[data-testid="var-scenario"]', E.scenario);
  await page.fill('[data-testid="var-seed"]', String(E.seed));
  await page.fill('[data-testid="var-duration"]', String(E.duration_s));
  await page.click('[data-testid="var-go"]');
  const t0 = Date.now();
  while (Date.now() - t0 < 240000) {
    if (await page.$('[data-testid="var-kpis"]')) break;
    const bad = norm(await page.textContent('[data-testid="var-fly-refused"]'));
    if (bad) throw new Error(`refused: ${bad}`);
    await page.waitForTimeout(250);
  }
  const rows = new Map((await rowsOf(page, "var-kpis")).map((r) => [r[0], r]));
  const mb = E.native.base.metrics, mv = E.native.variation.metrics;
  const ids = new Set([...mb, ...mv].map((m) => m.id));
  ok(rows.size === ids.size, `${rows.size} KPIs shown, ${ids.size} in the two native runs`);
  const num = (s) => Number(s.replace(/[^0-9eE+.\-]/g, ""));
  const near = (s, v, what) => {
    if (v === null || v === undefined) { ok(s === "—", `${what}: none natively, ${s} on the screen`); return; }
    ok(Math.abs(num(s) - v) <= Math.abs(v) * (E.tol + 1e-3) + 1e-12, `${what}: ${s} on the screen, ${v} natively`);
  };
  const word = (m) => (m && m.pass === 1 ? "pass" : m && m.pass === 0 ? "fail" : "not judged");
  for (const id of ids) {
    const r = rows.get(id), b = mb.find((m) => m.id === id), v = mv.find((m) => m.id === id);
    ok(r, `${id} is shown`);
    near(r[2], b && b.value, `${id} base`);
    near(r[3], v && v.value, `${id} variation`);
    ok(r[6] === word(b) && r[7] === word(v), `${id} verdicts ${r[6]} / ${r[7]}; natively ${word(b)} / ${word(v)}`);
  }
  const pavg = [...rows.values()].find((r) => r[5].includes("→") && r[5].includes(String(E.pavg.after)));
  ok(pavg && pavg[5].includes(String(E.pavg.before)), `the variation's req.pavg judges it: ${JSON.stringify([...rows.values()].map((r) => r[5]))}`);
  const runs = await rowsOf(page, "var-runs");
  ok(runs.length === 2 && runs.some((r) => r[1] === "base") && runs.some((r) => r[1] === "variation"), `both runs kept and tagged: ${JSON.stringify(runs)}`);
  // Explore, Run lists them with the runs flown in this page; the variation run's own result
  await page.click('[data-tab="Run"]');
  await page.waitForSelector('[data-testid="page-runs-box"][data-read="1"]');
  const listed = await rowsOf(page, "page-runs");
  ok(listed.length === 2 && listed.every((r) => r.join(" ").includes(E.id)), `listed with the runs flown here, tagged with ${E.id}: ${JSON.stringify(listed)}`);
  const i = listed.findIndex((r) => r.join(" ").includes("variation"));
  await page.click(`[data-testid="page-runs"] tbody tr:nth-child(${i + 1})`);
  await page.waitForSelector('[data-testid="page-run-figures"] img');
  const [d] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="page-run-json"]')]);
  const got = JSON.parse(readFileSync(await d.path(), "utf8"));
  for (const [k, v] of Object.entries(E.set)) ok(got.request.set && got.request.set[k] === v, `the setting ${k}=${v} was flown: ${JSON.stringify(got.request.set)}`);
  ok(got.result.variation && got.result.variation.id === E.id && got.result.variation.role === "variation", "tagged with the variation");
  ok(got.result.metrics.length === mv.length, `${got.result.metrics.length} metrics, natively ${mv.length}`);
  got.result.metrics.forEach((m, k) => {
    ok(m.id === mv[k].id && m.pass === mv[k].pass, `${m.id}: verdict ${m.pass}, natively ${mv[k].id} ${mv[k].pass}`);
    ok(within(m.value, mv[k].value, E.tol), `${m.id}: ${m.value} in the page, ${mv[k].value} natively`);
  });
});

await test("nothing was fetched from outside the page, and no script failed", async () => {
  ok(outside.length === 0, `requests: ${outside.join(", ")}`);
  ok(errors.length === 0, `page errors: ${errors.join("; ")}`);
});

await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
