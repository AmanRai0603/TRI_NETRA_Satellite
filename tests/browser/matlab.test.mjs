// matlab.test.mjs -- the MATLAB screen (docs/PLAN_3_0.md A6, design/js/matlab.js), in Chromium. A6's done-when: a round trip on
// detumble_ais gives the same metrics (owner decisions, 28 Dec 2026: the test flies the twin itself, in GNU Octave; "the same" is every
// verdict the same and every value within 1e-7 relative; the export is one zip laid out as the twin's folder).
// (a) installed, on the regression design: detumble_ais on ais_3u, seed 1, 20 s is exported; the zip's case and scenario are the
//     twin's own files byte for byte, and its .m holds the lines the screen shows; the zip is unzipped into a copy of the twin and its
//     .m flown there in GNU Octave; the engine's run of the same is flown from the screen; the twin's result folder is brought back by
//     its path; the screen says "the same", and every row it shows is what the two manifests (read here from disk) give: the same
//     verdict and a relative difference within 1e-7, worked out here;
// (b) from file://, the same selection exports the same zip byte for byte, the lines are shown, and the twin's folder is brought back
//     by picking it;
// (c) a folder the twin did not write (the engine's run) is refused by name, installed and as a page; nothing is fetched from outside
//     the page; no page errors.
//
//   node tests/browser/matlab.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path}, app: {url, store}, twin: {dir, octave, adcs}, files: {case, scenario} }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, mkdtempSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 900 s")), 900000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const norm = (s) => s.replace(/\s+/g, " ").trim();
const errors = [], outside = [];
const REL = 1e-7;                                   // the owner's bound, written here (not taken from the page's code)
const SEL = { case: "ais_3u", scenario: "detumble_ais", seed: "1", duration: "20" };
const NAME = "detumble_ais_ais_3u_s1_20s";
const tmp = mkdtempSync(path.join(os.tmpdir(), "tn-matlab-"));

const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 }, acceptDownloads: true });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => {
  try { for (const k of ["shell-start", "shell-open", "screen-matlab"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ }
});

async function openScreen(url, designFile) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = url.startsWith("file:") ? "file:" : url.split("/").slice(0, 3).join("/");
  page.on("request", (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(origin)) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  if (designFile) await page.setInputFiles('input[data-testid="open-file"]', designFile);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await page.click('[data-testid="rail-matlab"]');
  await page.waitForSelector('[data-testid="matlab-source"]');
  return page;
}

async function takeAndExport(page, zipPath) {
  await page.selectOption('[data-testid="matlab-case"]', SEL.case);
  await page.selectOption('[data-testid="matlab-scenario"]', SEL.scenario);
  await page.fill('[data-testid="matlab-seed"]', SEL.seed);
  await page.fill('[data-testid="matlab-duration"]', SEL.duration);
  await page.click('[data-testid="matlab-take"]');
  await page.waitForSelector('[data-testid="matlab-export-zip"]');
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="matlab-export-zip"]')]);
  ok(dl.suggestedFilename() === `${NAME}_twin.zip`, `the zip's name: ${dl.suggestedFilename()}`);
  await dl.saveAs(zipPath);
  return { asils: await page.textContent('[data-testid="matlab-lines-asils"]'), trinetra: await page.textContent('[data-testid="matlab-lines-trinetra"]') };
}

// the zip's entries, read by Python's zipfile (not by the page's code)
const unzipList = (z) => JSON.parse(execFileSync("python3", ["-c", "import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps(z.namelist()))", z]).toString());
const unzipRead = (z, n) => execFileSync("python3", ["-c", "import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))", z, n]);

const zipA = path.join(tmp, "a.zip"), zipB = path.join(tmp, "b.zip");
const twinOut = path.join(E.twin.dir, "store", "results", NAME);
let engineRunDir = null;

await test("(a) installed: export, the twin flies it in Octave, the engine flies it, the folder comes back, and every metric is the same", async () => {
  const page = await openScreen(E.app.url + "/");
  const lines = await takeAndExport(page, zipA);
  ok(JSON.stringify(unzipList(zipA)) === JSON.stringify([`cases/${SEL.case}.csv`, `data/scenarios/${SEL.scenario}.json`, `run_${NAME}.m`]), `the zip: ${unzipList(zipA)}`);
  ok(unzipRead(zipA, `cases/${SEL.case}.csv`).equals(readFileSync(E.files.case)), "the zip's case is the twin's own file, byte for byte");
  ok(unzipRead(zipA, `data/scenarios/${SEL.scenario}.json`).equals(readFileSync(E.files.scenario)), "the zip's scenario is the twin's own file, byte for byte");
  const m = unzipRead(zipA, `run_${NAME}.m`).toString();
  ok(m.includes(lines.asils.trim()), "the .m holds the lines the screen shows");
  ok(/asils\.run\('detumble_ais', 'cases\/ais_3u\.csv', 'seed', 1, 'set', struct\('engine__duration_s', 20\)\);/.test(lines.asils), `the asils.run line: ${lines.asils}`);
  ok(/trinetra\.open\(/.test(lines.trinetra) && /trinetra\.run\(tn, 'detumble_ais', 'case', 'ais_3u', 'seed', 1/.test(lines.trinetra), `the trinetra line: ${lines.trinetra}`);
  // the twin flies the zip, in a copy of the twin's folder, in GNU Octave
  execFileSync("python3", ["-c", "import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])", zipA, E.twin.dir]);
  execFileSync(E.twin.octave, ["--no-gui", "-q", "--eval", `run('run_${NAME}.m')`], { cwd: E.twin.dir, env: { ...process.env, ADCS_BIN: E.twin.adcs }, stdio: "pipe", timeout: 900000 });
  ok(existsSync(path.join(twinOut, "manifest.json")), `the twin filed its run in ${twinOut}`);
  // the engine's run of the same, flown from the screen
  await page.click('[data-testid="matlab-engine-fly"]');
  await page.waitForSelector('[data-testid="matlab-engine-run"]', { timeout: 300000 });
  const kept = await page.getAttribute('[data-testid="matlab-engine-run"]', "data-run");
  ok(kept, `the engine's run is kept: ${await page.textContent('[data-testid="matlab-engine"]')}`);
  engineRunDir = path.join(E.app.store, kept);
  // the twin's folder, brought back by its path
  await page.fill('[data-testid="matlab-twin-dir"]', twinOut);
  await page.click('[data-testid="matlab-twin-import"]');
  await page.waitForSelector('[data-testid="matlab-parity-verdict"]', { timeout: 60000 });
  // what the two manifests give, worked out here
  const T = JSON.parse(readFileSync(path.join(twinOut, "manifest.json"), "utf8")), G = JSON.parse(readFileSync(path.join(engineRunDir, "manifest.json"), "utf8"));
  const tm = [].concat(T.metrics), gm = [].concat(G.metrics);
  ok(tm.length > 0 && tm.length === gm.length, `${tm.length} metrics in the twin's run, ${gm.length} in the engine's`);
  for (const t of tm) {
    const g = gm.find((x) => x.id === t.id);
    ok(g, `${t.id}: in the engine's run`);
    ok((t.pass ?? null) === (g.pass ?? null), `${t.id}: verdict ${t.pass} (twin) vs ${g.pass} (engine)`);
    const fin = (x) => typeof x === "number" && Number.isFinite(x);
    if (fin(t.value) || fin(g.value)) ok(fin(t.value) && fin(g.value) && Math.abs(t.value - g.value) / Math.max(Math.abs(g.value), 1e-12) <= REL, `${t.id}: ${t.value} (twin) vs ${g.value} (engine)`);
  }
  ok(T.scenario === G.scenario && T.seed === G.seed && Number(T.duration_s) === Number(G.duration_s), "both flew detumble_ais, seed 1, 20 s");
  const shown = await page.$$eval('[data-testid="matlab-parity-table"] tbody tr', (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.trim())));
  ok(shown.length === tm.length && shown.every((r) => r[r.length - 1] === "same"), `every row the screen shows is the same: ${JSON.stringify(shown)}`);
  ok(await page.getAttribute('[data-testid="matlab-parity-verdict"]', "data-same") === "1", "the screen says the same");
  // a folder the twin did not write: the engine's own run
  await page.fill('[data-testid="matlab-twin-dir"]', engineRunDir);
  await page.click('[data-testid="matlab-twin-import"]');
  await page.waitForFunction(() => /not the MATLAB twin's/.test(document.querySelector('[data-testid="matlab-twin-status"]').textContent));
  await page.close();
});

await test("(b) as a page: the same zip byte for byte, the lines, and the twin's folder brought back by picking it", async () => {
  const page = await openScreen(pathToFileURL(pagePath).href, E.regression.path);
  const lines = await takeAndExport(page, zipB);
  ok(readFileSync(zipB).equals(readFileSync(zipA)), "the page exports the zip the installed app exports, byte for byte");
  ok(/asils\.run\('detumble_ais'/.test(lines.asils), "the lines are shown");
  ok(existsSync(twinOut), "(a) filed the twin's run");
  await page.setInputFiles('input[data-testid="matlab-twin-pick"]', twinOut);
  await page.waitForFunction(() => /Brought back\.|Not brought back\./.test(document.querySelector('[data-testid="matlab-twin-status"]').textContent));
  ok(/Brought back\./.test(await page.textContent('[data-testid="matlab-twin-status"]')), `brought back by picking it: ${await page.textContent('[data-testid="matlab-twin-status"]')}`);
  ok(/detumble_ais on ais_3u, seed 1/.test(norm(await page.textContent('[data-testid="matlab-twin-status"]'))), "what the twin flew is named");
  if (engineRunDir) {
    await page.setInputFiles('input[data-testid="matlab-twin-pick"]', engineRunDir);
    await page.waitForFunction(() => /not the MATLAB twin's/.test(document.querySelector('[data-testid="matlab-twin-status"]').textContent));
  }
  await page.close();
});

await test("nothing was fetched from outside the page, and no script failed", async () => {
  ok(!outside.length, `fetched from outside: ${outside.join(", ")}`);
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
});

await browser.close();
console.log(`matlab: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
