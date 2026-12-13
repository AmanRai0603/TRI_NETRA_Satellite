// campaign.test.mjs -- Explore -> Run: campaigns, sweeps and soft OILS (S8.6b in docs/S8_INVENTORY.md), in Chromium:
// (a) from file://, each of the three says by name that it needs the installed app, and offers no flight;
// (b) served by the installed app on the regression design with a TEMPORARY store: the design's campaigns are listed; a campaign
//     with a bad number of runs is refused by name; mc_detumble_ais flown with 3 runs shows progress (runs done of 3) and then its
//     summary, which equals the summary.json read from disk here (never from the page's code): each statistic and verdict, the
//     claim, the per-run metrics, the failing runs, the link to a kept run; flown once, it is shown again without flying again;
// (c) a 3-point sweep of detumble_ais (60 s, Rust) over engine.density_scale: the table's values equal the runs' manifests, one metric
//     is plotted against the parameter; a key the engine does not accept is refused by name and nothing flies;
// (d) soft OILS (detumble_ais, 30 s, --fsw qemu) when QEMU and the firmware are here: the run is listed like any other with its CPU
//     load and deadline margin as the manifest holds them; when they are not, the refusal names what is missing and nothing flies.
//
//   node tests/browser/campaign.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path, fingerprint}, campaigns: [the design's campaign ids], app: {url, store}, oils: {ready, qemu, firmware} }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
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
  try { for (const k of ["shell-start", "shell-open", "see", "health", "run"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ }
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

const appRuns = () => {
  const d = path.join(E.app.store, "app");
  return existsSync(d) ? readdirSync(d).filter((n) => existsSync(path.join(d, n, "manifest.json"))).sort() : [];
};
const manifest = (name) => JSON.parse(readFileSync(path.join(E.app.store, "app", name, "manifest.json"), "utf8"));
/** the page shows four significant figures: a number read from the screen against the one on disk */
function same(shown, v, what) {
  if (v === null || v === undefined || Number.isNaN(v)) { ok(shown === "—", `${what}: nothing on disk, ${shown} on the screen`); return; }
  const x = Number(shown.replace(/[^0-9eE+.\-]/g, ""));
  ok(Math.abs(x - v) <= Math.abs(v) * 2e-3 + 1e-12, `${what}: ${shown} on the screen, ${v} on disk`);
}
const cells = (page, sel) => page.$$eval(`${sel} tbody tr`, (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.trim())));

await test("(a) from file://, campaigns, sweeps and soft OILS each say they need the installed app, by name", async () => {
  const page = await openRun(pathToFileURL(pagePath).href, E.regression.path);
  for (const [id, word] of [["campaign-needs-app", /campaign/i], ["sweep-needs-app", /sweep/i], ["oils-needs-app", /OILS/]]) {
    const t = norm(await page.textContent(`[data-testid="${id}"]`));
    ok(/installed app/i.test(t) && /TRI-NETRA/.test(t) && word.test(t), `${id} names the installed app and what it is for: ${t}`);
  }
  for (const id of ["campaign-go", "sweep-go", "oils-go"]) ok((await page.$(`[data-testid="${id}"]`)) === null, `${id}: no flight is offered from a page`);
  await page.close();
});

const CID = "mc_detumble_ais";
const summaryFile = path.join(E.app.store, "results_engine", "campaigns_runs", "3", CID, "summary.json");
let flownAt = null;

await test("(b) a campaign is listed, refused when its number of runs is not one, flown with progress, and its summary equals summary.json", async () => {
  const page = await openRun(E.app.url + "/");
  ok((await page.$('[data-testid="campaign-needs-app"]')) === null, "the installed app does not say it is needed");
  await page.waitForSelector('[data-testid="campaign-list"] tbody tr');
  const rows = await cells(page, '[data-testid="campaign-list"]');
  const disk = E.campaigns;
  for (const id of disk) ok(rows.some((r) => r[0] === id), `${id} is listed: ${rows.map((r) => r[0])}`);
  ok(rows.length === disk.length, `${rows.length} campaigns listed, ${disk.length} in the design's data`);
  ok(!existsSync(summaryFile), "nothing flown yet");
  // chosen by clicking its row
  await page.locator('[data-testid="campaign-list"] tbody tr', { hasText: CID }).first().click();
  await page.waitForFunction((id) => (document.querySelector('[data-testid="campaign-pick"]') || {}).value === id, CID);
  // refusals by name, before anything flies
  for (const bad of ["0", "two", "1.5"]) {
    await page.fill('[data-testid="campaign-runs"]', bad);
    await page.click('[data-testid="campaign-go"]');
    const t = norm(await page.textContent('[data-testid="campaign-refused"]'));
    ok(/Runs/.test(t) && /whole number/.test(t), `runs ${bad} is refused by name: ${t}`);
  }
  ok(!existsSync(summaryFile) && !existsSync(path.join(E.app.store, "results_engine")), "nothing flew");
  // the flight of 3 runs
  await page.fill('[data-testid="campaign-runs"]', "3");
  await page.selectOption('[data-testid="campaign-fsw"]', "rust");
  await page.click('[data-testid="campaign-go"]');
  await page.waitForSelector('[data-testid="campaign-progress"]');
  const seen = new Set();
  const t0 = Date.now();
  while (!(await page.$('[data-testid="campaign-summary"]')) && Date.now() - t0 < 500000) {
    const el = await page.$('[data-testid="campaign-progress"]');
    if (el) seen.add(norm(await el.textContent()));
    await page.waitForTimeout(150);
  }
  ok(await page.$('[data-testid="campaign-summary"]'), "the summary appears when the campaign ends");
  ok([...seen].some((t) => /mc_detumble_ais/.test(t) && /\d+ of 3 runs/.test(t)), `progress says runs done of 3: ${[...seen]}`);
  ok(existsSync(summaryFile), `the summary is in the app's store: ${summaryFile}`);
  flownAt = statSync(summaryFile).mtimeMs;
  const S = JSON.parse(readFileSync(summaryFile, "utf8"));
  ok(S.id === CID && S.runs + S.failed_runs === 3, "the summary on disk holds the 3 runs");
  // the summary on the screen
  const counts = norm(await page.textContent('[data-testid="campaign-counts"]'));
  ok(counts.includes(`${S.runs} runs flown`) && counts.includes(`${S.failed_runs} failed`), `counts: ${counts}`);
  const claim = norm(await page.textContent('[data-testid="campaign-claim"]'));
  if (S.claim) ok(claim.includes(String(+(100 * S.claim.probability).toPrecision(6))) && claim.includes(String(+(100 * S.claim.confidence).toPrecision(6))), `claim and confidence: ${claim}`);
  else ok(/no probability claim/i.test(claim), `no claim: ${claim}`);
  const stats = await cells(page, '[data-testid="campaign-stats"]');
  ok(stats.length === S.stats.length && stats.length > 0, `${stats.length} statistics on the screen, ${S.stats.length} on disk`);
  for (const st of S.stats) {
    const r = stats.find((x) => x[0] === st.id);
    ok(r, `${st.id} is shown`);
    same(r[2], st.req, `${st.id} requirement`);
    same(r[3], st.mean, `${st.id} mean`); same(r[4], st.std, `${st.id} std`);
    same(r[5], st.min, `${st.id} min`); same(r[6], st.max, `${st.id} max`);
    same(r[8], st.pass_rate, `${st.id} pass rate`);
    const word = st.pass === true ? "pass" : st.pass === false ? "fail" : "not judged";
    ok(r[9].startsWith(word), `${st.id} verdict: ${r[9]} vs ${word}`);
    same(r[10], st.reliability_shown, `${st.id} reliability shown`);
  }
  // the failing runs, the per-run metrics and the link to a kept run
  const failing = S.per_run.filter((r) => r.failed || r.metrics.some((m) => m.pass === 0)).map((r) => r.k);
  const fr = await cells(page, '[data-testid="campaign-failing"]').catch(() => []);
  ok(fr.length === failing.length, `${fr.length} failing runs on the screen, ${failing.length} on disk`);
  const per = await cells(page, '[data-testid="campaign-perrun"]');
  ok(per.length === S.per_run.length, `${per.length} runs listed, ${S.per_run.length} on disk`);
  await page.locator('[data-testid="campaign-perrun"] tbody tr').first().click();
  await page.waitForSelector('[data-testid="campaign-run-metrics"] tbody tr');
  const pm = await cells(page, '[data-testid="campaign-run-metrics"]');
  ok(pm.length === S.per_run[0].metrics.length, `${pm.length} metrics of run 1 on the screen, ${S.per_run[0].metrics.length} on disk`);
  for (const m of S.per_run[0].metrics) {
    const r = pm.find((x) => x[0] === m.id);
    ok(r, `${m.id} of run 1`);
    same(r[1], m.value, `run 1 ${m.id}`);
  }
  const interp = await cells(page, '[data-testid="campaign-interp"]').catch(() => []);
  ok(interp.length === (S.interpretations || []).length, `${interp.length} interpretations on the screen, ${(S.interpretations || []).length} on disk`);
  await page.click('[data-testid="campaign-open-run"]');
  await page.waitForSelector('[data-testid="run-metrics"] tbody tr');
  const kept = JSON.parse(readFileSync(path.join(path.dirname(summaryFile), "run_0001", "manifest.json"), "utf8"));
  ok((await cells(page, '[data-testid="run-metrics"]')).length === kept.metrics.length, "the linked run shows its manifest's metrics");
  await page.close();
});

await test("(b2) a campaign already in the store is shown without flying again", async () => {
  ok(flownAt, "(b) flew the campaign");
  const page = await openRun(E.app.url + "/");
  await page.waitForSelector('[data-testid="campaign-list"] tbody tr');
  const row = norm(await page.locator('[data-testid="campaign-list"] tbody tr', { hasText: CID }).first().innerText());
  ok(/in the store/i.test(row) && /3 runs/.test(row), `the list says it is in the store: ${row}`);
  await page.locator('[data-testid="campaign-list"] tbody tr', { hasText: CID }).first().click();
  await page.fill('[data-testid="campaign-runs"]', "3");
  await page.click('[data-testid="campaign-go"]');
  await page.waitForSelector('[data-testid="campaign-summary"]');
  const t = norm(await page.textContent('[data-testid="campaign-stored"]'));
  ok(/already in the store/i.test(t) && /not flown again/i.test(t), `says it was not flown again: ${t}`);
  ok(statSync(summaryFile).mtimeMs === flownAt, "the summary on disk was not rewritten");
  ok((await page.$('[data-testid="campaign-progress"]')) === null || !(await page.textContent('[data-testid="campaign-progress"]')).trim(), "nothing is flying");
  await page.close();
});

await test("(c) a 3-point sweep: the table equals the runs' manifests, one metric is plotted, an unknown key is refused by name", async () => {
  const before = appRuns();
  const page = await openRun(E.app.url + "/");
  await page.waitForSelector('[data-testid="run-case"] option', { state: "attached" });
  await page.selectOption('[data-testid="run-case"]', "ais_3u");
  await page.selectOption('[data-testid="run-scenario"]', "detumble_ais");
  await page.selectOption('[data-testid="run-fsw"]', "rust");
  await page.fill('[data-testid="run-duration"]', "60");
  // refusals by name: the engine does not read this key; a bad range
  await page.fill('[data-testid="sweep-key"]', "engine.no_such_thing");
  await page.fill('[data-testid="sweep-from"]', "0.5"); await page.fill('[data-testid="sweep-to"]', "1.5"); await page.fill('[data-testid="sweep-steps"]', "3");
  await page.click('[data-testid="sweep-go"]');
  await page.waitForSelector('[data-testid="sweep-refused"] .tn-banner, [data-testid="sweep-refused"] [class*="banner"]');
  let t = norm(await page.textContent('[data-testid="sweep-refused"]'));
  ok(t.includes("engine.no_such_thing"), `the key is named in the refusal: ${t}`);
  ok(appRuns().length === before.length, "nothing flew");
  await page.fill('[data-testid="sweep-key"]', "engine.density_scale");
  await page.fill('[data-testid="sweep-steps"]', "1");
  await page.click('[data-testid="sweep-go"]');
  t = norm(await page.textContent('[data-testid="sweep-refused"]'));
  ok(/Steps/.test(t) && /whole number/.test(t), `a bad number of points is refused by name: ${t}`);
  await page.fill('[data-testid="sweep-from"]', "lots");
  await page.fill('[data-testid="sweep-steps"]', "3");
  await page.click('[data-testid="sweep-go"]');
  t = norm(await page.textContent('[data-testid="sweep-refused"]'));
  ok(/From/.test(t) && /number/.test(t), `a bad start is refused by name: ${t}`);
  ok(appRuns().length === before.length, "still nothing flew");
  // the sweep
  await page.fill('[data-testid="sweep-from"]', "0.5");
  await page.click('[data-testid="sweep-go"]');
  await page.waitForSelector('[data-testid="sweep-progress"]');
  await page.waitForSelector('[data-testid="sweep-table"] tbody tr', { timeout: 400000 });
  const made = appRuns().filter((n) => !before.includes(n));
  ok(made.length === 3, `three runs in the store: ${made}`);
  const byValue = made.map((n) => { const m = manifest(n); const o = m.inputs.overrides.find((x) => x.startsWith("engine.density_scale=")); return { n, m, x: Number(o.split("=")[1]) }; }).sort((a, b) => a.x - b.x);
  ok(byValue.map((v) => v.x).join() === "0.5,1,1.5", `the points are 0.5, 1, 1.5: ${byValue.map((v) => v.x)}`);
  const rows = await cells(page, '[data-testid="sweep-table"]');
  ok(rows.length === 3, `${rows.length} rows`);
  const metric = await page.inputValue('[data-testid="sweep-metric"]');
  const opts = await page.$$eval('[data-testid="sweep-metric"] option', (o) => o.map((x) => x.value));
  const ids = byValue[0].m.metrics.map((x) => x.id);
  ok(opts.length === ids.length && ids.every((i) => opts.includes(i)), `the metrics offered are the runs': ${opts}`);
  for (let i = 0; i < 3; i++) {
    same(rows[i][0], byValue[i].x, `row ${i} parameter`);
    const mt = byValue[i].m.metrics.find((x) => x.id === metric);
    same(rows[i][1], mt.value, `row ${i} ${metric}`);
    const word = mt.pass === 1 ? "pass" : mt.pass === 0 ? "fail" : "";
    ok(rows[i][2] === word, `row ${i} verdict ${rows[i][2]} vs ${word}`);
  }
  // another metric: the table follows and the plot is redrawn
  const other = opts.find((o) => o !== metric && byValue.every((v) => v.m.metrics.find((x) => x.id === o).value !== null)) || metric;
  await page.selectOption('[data-testid="sweep-metric"]', other);
  await page.waitForFunction((o) => document.querySelector('[data-testid="sweep-plot"] img')?.getAttribute("src")?.includes(encodeURIComponent(o)), other);
  const rows2 = await cells(page, '[data-testid="sweep-table"]');
  for (let i = 0; i < 3; i++) same(rows2[i][1], byValue[i].m.metrics.find((x) => x.id === other).value, `row ${i} ${other}`);
  const w = await page.$eval('[data-testid="sweep-plot"] img', (i) => new Promise((res) => (i.complete ? res(i.naturalWidth) : i.addEventListener("load", () => res(i.naturalWidth)))));
  ok(w > 0, "the metric is plotted against the parameter");
  const svg = await (await fetch(E.app.url + (await page.getAttribute('[data-testid="sweep-plot"] img', "src")))).text();
  ok(svg.includes("<svg") && svg.includes("engine.density_scale"), "the plot is labelled with the parameter");
  // a run of the sweep opens like any other
  await page.locator('[data-testid="sweep-table"] tbody tr').first().click();
  await page.waitForSelector('[data-testid="run-metrics"] tbody tr');
  await page.close();
});

await test("(d) soft OILS: the run with its CPU load and deadline margin, or the refusal naming what is missing", async () => {
  const before = appRuns();
  const page = await openRun(E.app.url + "/");
  await page.waitForSelector('[data-testid="run-case"] option', { state: "attached" });
  await page.selectOption('[data-testid="run-case"]', "ais_3u");
  await page.selectOption('[data-testid="run-scenario"]', "detumble_ais");
  await page.fill('[data-testid="run-duration"]', "30");
  await page.waitForSelector('[data-testid="oils-status"]');
  const st = norm(await page.textContent('[data-testid="oils-status"]'));
  await page.click('[data-testid="oils-go"]');
  if (!E.oils.ready) {
    await page.waitForSelector('[data-testid="oils-refused"] *');
    const t = norm(await page.textContent('[data-testid="oils-refused"]'));
    if (!E.oils.qemu) ok(t.includes("qemu-system-arm"), `names the missing QEMU: ${t}`);
    else ok(/obc_qemu\.elf|insn_count\.so/.test(t) && t.includes("fsw/build"), `names the missing firmware: ${t}`);
    ok(/not flown/i.test(t), `says nothing flew: ${t}`);
    ok(/missing|not found/i.test(st), `the status says what is missing: ${st}`);
    ok(appRuns().length === before.length, "nothing flew");
  } else {
    await page.waitForSelector('[data-testid="oils-result"]', { timeout: 540000 });
    const made = appRuns().filter((n) => !before.includes(n));
    ok(made.length === 1, `one run: ${made}`);
    const m = manifest(made[0]);
    ok(m.oils && m.oils.time_base.startsWith("qemu"), `the manifest holds the soft-OILS record: ${JSON.stringify(m.oils && m.oils.time_base)}`);
    ok(m.fsw.impl && /qemu|obc/i.test(m.fsw.impl), `flown on the emulated OBC: ${m.fsw.impl}`);
    const t = norm(await page.textContent('[data-testid="oils-result"]'));
    const pct = (x) => `${Number((100 * x).toPrecision(3))} %`;
    ok(t.includes(pct(m.oils.cpu_load_mean)) && t.includes(pct(m.oils.cpu_load_max)), `CPU load mean ${pct(m.oils.cpu_load_mean)}, max ${pct(m.oils.cpu_load_max)} on the screen: ${t}`);
    ok(t.includes(`${Number((1e3 * m.oils.worst_case_margin_s).toPrecision(4))} ms`), `the worst-case deadline margin ${1e3 * m.oils.worst_case_margin_s} ms: ${t}`);
    // the soft-OILS run's own row: the sweep's detumble_ais runs of (c) can carry the same whole-second stamp, so the
    // newest-first order alone does not single it out; its flight software (the emulated OBC) does
    await page.locator('[data-testid="runs-table"] tbody tr', { hasText: "detumble_ais" }).filter({ hasText: m.fsw.impl }).first().click();
    await page.waitForSelector('[data-testid="run-metrics"] tbody tr');
    const shown = await cells(page, '[data-testid="run-metrics"]');
    ok(shown.some((r) => r[0] === "oils_worst_case_margin"), "the run lists its deadline verdict like any metric");
    const d = norm(await page.textContent('[data-testid="run-oils"]'));
    ok(d.includes(pct(m.oils.cpu_load_max)), `the run's own view shows its CPU load: ${d}`);
  }
  await page.close();
});

await test("the page asked for nothing outside, and raised no error", async () => {
  ok(outside.length === 0, `outside requests: ${outside}`);
  ok(errors.length === 0, `page errors: ${errors}`);
});

await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
