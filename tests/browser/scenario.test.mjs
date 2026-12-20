// scenario.test.mjs -- the scenario editor (docs/PLAN_3_0.md B2, design/js/cases_scenarios.js), in Chromium:
// (a) in the installed app on the regression design: a slot offers only what the product can carry and names what it cannot; a shipped
//     scenario's id and a field the schema does not take are refused by name; a flight before saving is refused; the editor's
//     "same flight from the command line" is the --set lines this test states; the saved file is in the store, never the design;
// (b) B2's done-when: a detumble variant built in the editor (bdot_bangbang in the detumble slot, 300 s) and flown from the editor gives
//     the same metrics as detumble_ais flown through POST /v1/run with the equivalent --set lines (both read from the app's answers and
//     the runs' manifests on disk, never from the page's code);
// (c) from file://, the editor downloads the scenario and offers no save or flight;
// (d) B3: the library lists every algorithm of the registry with where it is used, and "Compare in this slot" flies the detumble
//     trade's scenario (ais_3u) once with each B-dot law the engine flies, ranks them by the trade's objective (checked here from the
//     runs' manifests) and overlays them.
//
//   node tests/browser/scenario.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path}, app: {url, store}, library: {count}, trade: {scenario, duration_s, laws, objective, tie_break} }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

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
const norm = (s) => s.replace(/\s+/g, " ").trim();
const errors = [], outside = [];

const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => {
  try { for (const k of ["shell-start", "shell-open", "screen-cases_scenarios"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ }
});

async function openEditor(url, designFile) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = url.startsWith("file:") ? "file:" : url.split("/").slice(0, 3).join("/");
  page.on("request", (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(origin)) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  if (designFile) await page.setInputFiles('input[data-testid="open-file"]', designFile);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await page.click('[data-testid="rail-cases_scenarios"]');
  await page.waitForSelector('[data-testid="cs-base"] option[value="detumble_ais"]', { state: "attached" });
  await page.selectOption('[data-testid="cs-base"]', "detumble_ais");
  await page.waitForSelector('[data-testid="cs-id"]');
  return page;
}
const type = async (page, testid, v) => { await page.fill(`[data-testid="${testid}"]`, v); await page.dispatchEvent(`[data-testid="${testid}"]`, "change"); };
const refusal = async (page) => norm(await page.textContent('[data-testid="cs-refused"]'));
async function post(p, body) {
  const r = await fetch(E.app.url + p, { method: "POST", headers: { "Content-Type": "application/json", "X-Trinetra": "1" }, body: JSON.stringify(body) });
  return r.json();
}
const manifest = (run) => JSON.parse(readFileSync(path.join(E.app.store, run, "manifest.json"), "utf8"));
const metricsOf = (ms) => (ms || []).map((m) => [m.id, m.value]).sort((a, b) => (a[0] < b[0] ? -1 : 1));

// the variant, and the run it equals: stated here, not taken from the page
const VARIANT = "detumble_ais_gui";
const SETS = { "fsw.algorithms.detumble": "bdot_bangbang", "time.duration_s": "300" };

let page = null;
await test("(a) the editor offers what the product can carry, refuses by name, and says the same flight as --set lines", async () => {
  page = await openEditor(E.app.url + "/");
  const alloc = await page.$$eval('[data-testid="cs-slot-allocation"] option', (o) => o.map((x) => x.value));
  ok(!alloc.includes("rotor_pinv"), `a coils-only product is not offered rotor_pinv: ${alloc}`);
  const allocHelp = norm(await page.evaluate(() => document.querySelector('[data-testid="cs-slot-allocation"]').closest(".tn-field").textContent));
  ok(/Not offered/.test(allocHelp) && /rotor_pinv \(/.test(allocHelp), `and says why: ${allocHelp}`);
  const det = await page.$$eval('[data-testid="cs-slot-detumble"] option', (o) => o.map((x) => x.value));
  ok(det.includes("bdot_bangbang") && det.includes("bdot_mag"), `the detumble slot offers the coil B-dot laws: ${det}`);
  // a shipped id is refused by name, with a free one named
  await page.fill('[data-testid="cs-id"]', "detumble_ais");
  await page.click('[data-testid="cs-save"]');
  await page.waitForFunction(() => /shipped scenario/.test(document.querySelector('[data-testid="cs-refused"]').textContent));
  ok(/detumble_ais_v2/.test(await refusal(page)), `a free name is offered: ${await refusal(page)}`);
  // a field the schema does not take is refused by name, and nothing is saved
  await type(page, "cs-f-time-dt_s", "soon");
  await page.click('[data-testid="cs-save"]');
  ok(/time\.dt_s/.test(await refusal(page)) && /not a number/.test(await refusal(page)), `a bad step is refused by name: ${await refusal(page)}`);
  await type(page, "cs-f-time-dt_s", "0.2");
  // the variant
  await page.fill('[data-testid="cs-id"]', VARIANT);
  await page.selectOption('[data-testid="cs-slot-detumble"]', "bdot_bangbang");
  await type(page, "cs-f-time-duration_s", "300");
  const line = norm(await page.textContent('[data-testid="cs-sets-line"]')).replace(/ \\ /g, " ");
  ok(line === `adcs run detumble_ais ${Object.entries(SETS).map(([k, v]) => `--set ${k}=${v}`).join(" ")}`, `the same flight from the command line: ${line}`);
  // a flight is of a saved scenario
  await page.click('[data-testid="cs-fly"]');
  ok(/Save the scenario first/.test(await refusal(page)), `flying before saving is refused: ${await refusal(page)}`);
  await page.click('[data-testid="cs-save"]');
  await page.waitForFunction(() => /Saved /.test(document.querySelector('[data-testid="cs-result"]').textContent));
  const f = path.join(E.app.store, "scenarios", `${VARIANT}.json`);
  ok(existsSync(f), `saved into the store: ${f}`);
  const s = JSON.parse(readFileSync(f, "utf8"));
  ok(s.id === VARIANT && s.case === "ais_3u" && s.fsw.algorithms.detumble === "bdot_bangbang" && s.time.duration_s === 300 && s.time.dt_s === 0.2, `the file: ${JSON.stringify(s)}`);
  ok(!existsSync(path.join(path.dirname(E.regression.path), "data", "scenarios", `${VARIANT}.json`)), "nothing written beside the design");
});

await test("(b) the variant flown from the editor gives the same metrics as detumble_ais with the equivalent --set lines", async () => {
  ok(page, "(a) opened the editor");
  await page.click('[data-testid="cs-fly"]');
  await page.waitForSelector('[data-testid="cs-run"]', { timeout: 300000 });
  const guiRun = norm(await page.textContent('[data-testid="cs-run"]'));
  const gui = manifest(guiRun);
  const cli = await post("/v1/run", { scenario: "detumble_ais", fsw: "rust", set: SETS });
  ok(cli.ok, `detumble_ais with --set flew: ${JSON.stringify(cli).slice(0, 300)}`);
  const a = metricsOf(gui.metrics), b = metricsOf(manifest(cli.run).metrics);
  ok(a.length > 0 && JSON.stringify(a) === JSON.stringify(b), `the same metrics:\n  editor ${JSON.stringify(a)}\n  --set  ${JSON.stringify(b)}`);
  const shown = await page.$$eval('[data-testid="cs-metrics"] tbody tr', (r) => r.length);
  ok(shown === a.length, `the editor shows every metric of its run: ${shown} of ${a.length}`);
  await page.close();
});

await test("(c) from file://, the editor downloads the scenario and offers no save or flight", async () => {
  const p = await openEditor(pathToFileURL(pagePath).href, E.regression.path);
  ok((await p.$('[data-testid="cs-save"]')) === null && (await p.$('[data-testid="cs-fly"]')) === null, "no save, no flight from a page");
  ok(/installed app/.test(norm(await p.textContent('[data-testid="cs-editor"]'))), "says what needs the installed app");
  await p.selectOption('[data-testid="cs-slot-detumble"]', "bdot_mag");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('[data-testid="cs-download"]')]);
  ok(dl.suggestedFilename() === "detumble_ais_v2.json", `the file's name: ${dl.suggestedFilename()}`);
  const s = JSON.parse(readFileSync(await dl.path(), "utf8"));
  ok(s.id === "detumble_ais_v2" && s.fsw.algorithms.detumble === "bdot_mag" && s.schema === "adcs-scenario/1", `the file: ${JSON.stringify(s).slice(0, 300)}`);
  await p.close();
});

await test("(d) B3: the library lists every algorithm with where it is used, and the detumble slot compares the B-dot laws the engine flies on ais_3u", async () => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(E.app.url + "/");
  await p.evaluate(() => window.tnShell.ready);
  await p.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await p.click('[data-testid="rail-cases_scenarios"]');
  await p.click('[data-testid="cs-tabs"] [data-tab="Algorithm library"]');
  await p.waitForSelector('[data-testid="lib-table"] tbody tr');
  const rows = await p.$$eval('[data-testid="lib-table"] tbody tr', (r) => r.map((x) => [...x.cells].map((c) => c.textContent.trim())));
  ok(rows.length === E.library.count, `every algorithm of the registry: ${rows.length} of ${E.library.count}`);
  const row = (id) => rows.find((r) => r[1].endsWith(id));
  ok(/yes/.test(row("bdot_mag")[4]) && /twin only/.test(row("bdot")[4]), `which the engine flies: ${row("bdot_mag")[4]} / ${row("bdot")[4]}`);
  ok(row("bdot_bangbang")[5].includes("trade_detumble_ais"), `where it is used: ${row("bdot_bangbang")[5]}`);
  // the slot's trade sets the scenario, the duration and the ranking
  ok(await p.inputValue('[data-testid="lib-slot"]') === "detumble" && await p.inputValue('[data-testid="lib-scenario"]') === E.trade.scenario, "the detumble trade's scenario");
  ok(await p.inputValue('[data-testid="lib-duration"]') === String(E.trade.duration_s), "and its duration");
  await p.click('[data-testid="lib-go"]');
  await p.waitForSelector('[data-testid="lib-results-table"]', { timeout: 540000 });
  const res = await p.$$eval('[data-testid="lib-results-table"] tbody tr', (r) => r.map((x) => [...x.cells].map((c) => c.textContent.trim())));
  const ids = res.map((r) => r[0].replace(/^best\s*/, ""));
  ok(JSON.stringify([...ids].sort()) === JSON.stringify([...E.trade.laws].sort()), `the ${E.trade.laws.length} B-dot laws the engine flies: ${ids}`);
  // the order, worked out here from the runs' manifests and the trade's objective, not from the page
  const runs = res.map((r) => r[r.length - 1]);
  const val = (run, m) => { const x = manifest(run).metrics.find((y) => y.id === m); return x && Number.isFinite(x.value) ? x.value : null; };
  const o = E.trade.objective, tb = E.trade.tie_break, sgn = (s) => (s === "max" ? -1 : 1);
  const want = runs.map((run, i) => ({ id: ids[i], a: val(run, o.metric), b: val(run, tb.metric) }))
    .sort((x, y) => (x.a === null) - (y.a === null) || sgn(o.sense) * (x.a - y.a) || sgn(tb.sense) * (x.b - y.b) || (x.id < y.id ? -1 : 1)).map((x) => x.id);
  ok(JSON.stringify(ids) === JSON.stringify(want), `ranked by ${o.metric} then ${tb.metric}: ${ids} (expected ${want})`);
  ok(res[0][0].startsWith("best"), `the first is marked best: ${res[0][0]}`);
  for (const [i, run] of runs.entries()) ok(manifest(run).scenario === E.trade.scenario, `run ${i} is of ${E.trade.scenario}`);
  const img = await p.getAttribute('[data-testid="lib-overlay"] img', "src");
  const svg = await (await fetch(E.app.url + img)).text();
  ok(svg.startsWith("<svg") && E.trade.laws.every((l) => svg.includes(l)), "the overlay draws every run, labelled");
  await p.close();
});

await test("the page asked for nothing outside, and raised no error", async () => {
  ok(outside.length === 0, `outside requests: ${outside.join(", ")}`);
  ok(errors.length === 0, `page errors: ${errors.join(" | ")}`);
});

await browser.close();
console.log(`scenario: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
