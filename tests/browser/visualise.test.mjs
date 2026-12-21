// visualise.test.mjs -- the Visualise screen (docs/PLAN_3_0.md B5, design/js/visualise.js), in Chromium with WebGL. B5's done-when:
// the values drawn at sampled times equal channels.csv, and it renders installed and as a page.
// (a) in the installed app on the regression design, a run flown here (POST /v1/run, into a temporary store) is picked from the store's
//     runs; at sampled rows the slider moves to, what the scene holds (read back from three.js into the view's data-drawn: the body's
//     quaternion, the satellite's position, every arrow's direction, the ground track's mark, each figure's cursor and dots) equals
//     that row of the run's channels.csv, read here from disk, with the body-to-inertial turn and the nadir written out here, and the
//     Earth's turn and the point under the satellite the open design's own eci2ecef and geodetic (env_time_frames), compiled here
//     from the module texts EXPECT.json carries (read by the Python side through tools/from_design.py);
//     the box is the case's (ais_3u: 34 x 10 x 10 cm); a click on a figure moves the slider; Play moves it;
// (b) from file://, the same run's channels.csv and manifest.json picked as files draw the same values, with no store to list;
// (c) channels.csv alone draws without a ground track, and says why; nothing is fetched from outside the page; no page errors;
// (d) B6: "Draw at most 50 rows" draws the run from every 9th row and the last, installed (the app thins it) and from a page (the
//     page thins it), each value drawn the row it names; (e) a run a page flew and kept in this browser is offered and drawn; the
//     land's outline is on the ground track.
//
//   node tests/browser/visualise.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path}, app: {url, store}, frames: {path: pseudocode} }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const P = await import(pathToFileURL(path.join(ROOT, "design", "js", "pcode.js")).href);
const { TOOLBOX } = await import(pathToFileURL(path.join(ROOT, "design", "js", "toolbox.js")).href);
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
const errors = [], outside = [];

const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => {
  try { for (const k of ["shell-start", "shell-open", "screen-visualise"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ }
});

async function openScreen(url, designFile, before = null) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = url.startsWith("file:") ? "file:" : url.split("/").slice(0, 3).join("/");
  page.on("request", (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(origin)) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  if (designFile) await page.setInputFiles('input[data-testid="open-file"]', designFile);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  if (before) await before(page);
  await page.click('[data-testid="rail-visualise"]');
  await page.waitForSelector('[data-testid="vis-files"]', { state: "attached" });
  return page;
}

// the run, flown here: a short nadir hold on ais_3u
const flown = await (await fetch(E.app.url + "/v1/run", { method: "POST", headers: { "Content-Type": "application/json", "X-Trinetra": "1" },
  body: JSON.stringify({ scenario: "nadir_hold_ais", fsw: "rust", duration_s: 400 }) })).json();
const RUN = flown.run;
const DIR = path.join(E.app.store, RUN);
const lines = readFileSync(path.join(DIR, "channels.csv"), "utf8").split("\n").filter(Boolean);
const NAMES = lines[0].split(",");
const ROWS = lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((x, i) => [NAMES[i], Number(x)])));
const MAN = JSON.parse(readFileSync(path.join(DIR, "manifest.json"), "utf8"));
const N = ROWS.length;
const SAMPLES = [0, 1, Math.floor(N / 3), Math.floor(N / 2), Math.floor(2 * N / 3), N - 1];

// written out here, not taken from the page: R(q) (body to inertial, q scalar last), the nadir, the calendar's Julian date; the Earth
// is the design's frames, compiled here
const rot = ([x, y, z, w], v) => [
  (1 - 2 * (y * y + z * z)) * v[0] + 2 * (x * y - z * w) * v[1] + 2 * (x * z + y * w) * v[2],
  2 * (x * y + z * w) * v[0] + (1 - 2 * (x * x + z * z)) * v[1] + 2 * (y * z - x * w) * v[2],
  2 * (x * z - y * w) * v[0] + 2 * (y * z + x * w) * v[1] + (1 - 2 * (x * x + y * y)) * v[2]];
const unitOf = (v) => { const n = Math.hypot(...v); return n > 0 ? v.map((a) => a / n) : null; };
const julian = ([Y, M, D, h, mi, s], t) => 367 * Y - Math.floor(7 * (Y + Math.floor((M + 9) / 12)) / 4) + Math.floor(275 * M / 9) + D + 1721013.5 + ((s + t) / 60 + mi) / 60 / 24 + h / 24;
const compiled = P.compile([...Object.entries(E.frames), ["fsw/pseudocode/01_math.pc", TOOLBOX["fsw/pseudocode/01_math.pc"]]].map(([file, text]) => ({ file, text })));
ok(compiled.program, "the design's frames compile");
const FR = P.makeInterpreter(compiled.program);
const toFixed = (jd) => FR.call("eci2ecef", [jd, [0, 0, 0]])[0];
const mv = (M, v) => M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const near = (a, b, tol, what) => {
  ok(Array.isArray(a) && a.length === b.length, `${what}: drawn ${JSON.stringify(a)}, recorded ${JSON.stringify(b)}`);
  a.forEach((x, k) => ok(Math.abs(x - b[k]) <= tol, `${what}[${k}]: drawn ${x}, recorded ${b[k]} (over ${tol})`));
};

async function at(page, i) {
  await page.fill('[data-testid="vis-time"]', String(i));
  await page.dispatchEvent('[data-testid="vis-time"]', "input");
  await page.waitForFunction((j) => document.querySelector('[data-testid="vis-view"]').getAttribute("data-row") === String(j), i);
  return JSON.parse(await page.getAttribute('[data-testid="vis-view"]', "data-drawn"));
}

/** The drawn values at the sampled rows, against channels.csv. */
async function holdsTheRecord(page, { track = true, k = 1 } = {}) {
  const n = Number(await page.getAttribute('[data-testid="vis-time"]', "max")) + 1;
  const kept = [];
  for (let j = 0; j < N; j += k) kept.push(j);
  if (kept[kept.length - 1] !== N - 1) kept.push(N - 1);
  ok(n === kept.length, `drawn from ${n} rows; every ${k}th of ${N} and the last is ${kept.length}`);
  for (const i of [0, 1, Math.floor(n / 3), Math.floor(n / 2), Math.floor(2 * n / 3), n - 1]) {
    const d = await at(page, i);
    ok(d.row === kept[i], `step ${i} names row ${d.row} of channels.csv; it is row ${kept[i]}`);
    const row = ROWS[d.row];
    const v = (pre, post = "") => ["x", "y", "z"].map((a) => row[`${pre}${a}${post}`]);
    const q = ["x", "y", "z", "w"].map((a) => row[`q_${a}`]);
    ok(d.i === i && d.t === row.t_s, `step ${i} (row ${d.row}): drawn at t ${d.t}, recorded ${row.t_s}`);
    // the body is turned by the recorded quaternion and the satellite is where it was recorded, exactly
    ok(JSON.stringify(d.attitude.q) === JSON.stringify(q), `row ${i}: the body's quaternion ${d.attitude.q}, recorded ${q}`);
    ok(JSON.stringify(d.orbit.r_m) === JSON.stringify(v("r_", "_m")), `row ${i}: the satellite at ${d.orbit.r_m}, recorded ${v("r_", "_m")}`);
    // every arrow points where the record says (a direction: to 1e-9)
    near(d.attitude.axes.x, rot(q, [1, 0, 0]), 1e-9, `row ${i} body x`);
    near(d.attitude.axes.y, rot(q, [0, 1, 0]), 1e-9, `row ${i} body y`);
    near(d.attitude.axes.z, rot(q, [0, 0, 1]), 1e-9, `row ${i} body z`);
    for (const [k, body] of [["B", v("B_", "_T")], ["m", v("m_", "_Am2")], ["w", v("w_", "_degps")]]) {
      const u = unitOf(rot(q, body));
      if (u) near(d.attitude.vectors[k], u, 1e-9, `row ${i} ${k}`); else ok(d.attitude.vectors[k] === null, `row ${i}: ${k} is zero, hidden`);
    }
    near(d.attitude.vectors.sun, unitOf(v("sun_")), 1e-9, `row ${i} Sun`);
    near(d.orbit.sun, unitOf(v("sun_")), 1e-9, `row ${i} Sun (orbit)`);
    near(d.attitude.vectors.nadir, unitOf(v("r_", "_m").map((x) => -x)), 1e-9, `row ${i} nadir`);
    // the figures' cursor at the row's time, each dot at the row's value
    for (const [id, s] of Object.entries(d.series)) {
      ok(Math.abs(s.t - row.t_s) <= 1e-9 * Math.max(1, Math.abs(row.t_s)), `row ${i}: ${id}'s cursor at ${s.t}, recorded ${row.t_s}`);
      for (const [c, x] of Object.entries(s.values)) ok(Math.abs(x - row[c]) <= 1e-9 * Math.max(1e-12, Math.abs(row[c]), 1e-6 * Math.max(...ROWS.map((r) => Math.abs(r[c])))), `row ${i}: ${c} drawn ${x}, recorded ${row[c]}`);
    }
    ok(Object.keys(d.series).length === 4, `four figures: ${Object.keys(d.series)}`);
    if (track) {
      const M = toFixed(julian(MAN.epoch_utc, row.t_s));
      const [lat, lon] = FR.call("geodetic", [mv(M, v("r_", "_m"))]);
      near([d.track.lon, d.track.lat], [lon * 180 / Math.PI, lat * 180 / Math.PI], 1e-9, `row ${i} ground track`);
      // the Earth drawn turned by the transpose: its fixed axes, in the inertial frame, are the rows of M
      for (let k = 0; k < 3; k++) near(d.orbit.earth_axes[k], M[k], 1e-9, `row ${i} the Earth's axis ${k}`);
    } else ok(d.track === null && d.orbit.earth_axes === null, "no track and no Earth without the manifest");
  }
}

await test("(a) installed: a run of the store drawn row by row equals its channels.csv, at the case's size", async () => {
  ok(RUN && !flown.error, `the run flew: ${JSON.stringify(flown).slice(0, 300)}`);
  const page = await openScreen(E.app.url + "/");
  await page.waitForSelector(`[data-testid="vis-run"] option[value="${RUN}"]`, { state: "attached" });
  await page.selectOption('[data-testid="vis-run"]', RUN);
  await page.waitForSelector('[data-testid="vis-view"][data-drawn]');
  for (const id of ["vis-orbit", "vis-attitude", "vis-track", "vis-series-rate", "vis-series-error", "vis-series-field", "vis-series-dipole", "vis-readout"]) {
    ok(await page.isVisible(`[data-testid="${id}"]`), `${id} is shown`);
  }
  ok(/open design's frames \(env_time_frames/.test(await page.textContent('[data-testid="vis-orbit-said"]')), "the Earth is the design's");
  const said = await page.textContent('[data-testid="vis-run-said"]');
  ok(/ais_3u: a uniform box of 4 kg/.test(said) && /34\.1 × 10\.0 × 10\.0 cm/.test(said), `the box is the case's: ${said}`);
  ok(new RegExp(`${N} rows`).test(said), `every row: ${said}`);
  // the 3D views drew something (WebGL): a pixel that is not the background
  const lit = await page.evaluate(() => ["vis-orbit", "vis-attitude"].map((id) => {
    const c = document.querySelector(`[data-testid="${id}"]`), g = c.getContext("webgl2") || c.getContext("webgl");
    const px = new Uint8Array(c.width * c.height * 4);
    g.readPixels(0, 0, c.width, c.height, g.RGBA, g.UNSIGNED_BYTE, px);
    let n = 0; for (let k = 3; k < px.length; k += 4) if (px[k] > 0) n++;
    return n;
  }));
  ok(lit.every((n) => n > 1000), `both 3D views drew: ${lit} lit pixels`);
  await holdsTheRecord(page);
  // a click on a figure moves the one slider there
  const fig = page.locator('[data-testid="vis-series-rate"]');
  await fig.scrollIntoViewIfNeeded();
  const box = await fig.boundingBox();
  await fig.click({ position: { x: box.width * (64 + (720 - 74) / 2) / 720, y: box.height / 2 } });
  const row = Number(await page.getAttribute('[data-testid="vis-view"]', "data-row"));
  ok(Math.abs(row - (N - 1) / 2) <= 2, `the click at the middle moved to row ${row} of ${N}`);
  ok(Number(await page.inputValue('[data-testid="vis-time"]')) === row, "the slider follows");
  await at(page, 0);
  await page.click('[data-testid="vis-play"]');
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="vis-view"]').getAttribute("data-row")) > 0);
  await page.click('[data-testid="vis-play"]');
  await page.close();
});

await test("(b) a page: the run's files picked from disk draw the same values", async () => {
  const page = await openScreen(pathToFileURL(pagePath).href, E.regression.path);
  ok(!(await page.$('[data-testid="vis-run"]')), "a page lists no store");
  await page.setInputFiles('input[data-testid="vis-files"]', [path.join(DIR, "channels.csv"), path.join(DIR, "manifest.json")]);
  await page.waitForSelector('[data-testid="vis-view"][data-drawn]');
  ok(await page.isVisible('[data-testid="vis-orbit"]') && await page.isVisible('[data-testid="vis-attitude"]'), "3D in a page");
  const said = await page.textContent('[data-testid="vis-run-said"]');
  ok(/34\.1 × 10\.0 × 10\.0 cm/.test(said), `the case's box from the open design: ${said}`);
  await holdsTheRecord(page);
  await page.close();
});

await test("(c) channels.csv alone draws without a ground track, and says why", async () => {
  const page = await openScreen(pathToFileURL(pagePath).href, E.regression.path);
  await page.setInputFiles('input[data-testid="vis-files"]', [path.join(DIR, "channels.csv")]);
  await page.waitForSelector('[data-testid="vis-view"][data-drawn]');
  ok(/gives no epoch/.test(await page.textContent('[data-testid="vis-track-none"]')), "no epoch, no track");
  ok(/10 cm cube/.test(await page.textContent('[data-testid="vis-run-said"]')), "no case named: a 10 cm cube");
  await holdsTheRecord(page, { track: false });
  await page.close();
});

await test("(d) a long run: at most 50 rows draws every 9th row and the last, installed and as a page", async () => {
  const page = await openScreen(E.app.url + "/");
  await page.waitForSelector(`[data-testid="vis-run"] option[value="${RUN}"]`, { state: "attached" });
  await page.fill('[data-testid="vis-max"]', "50");
  await page.dispatchEvent('[data-testid="vis-max"]', "change");
  await page.selectOption('[data-testid="vis-run"]', RUN);
  await page.waitForSelector('[data-testid="vis-view"][data-drawn]');
  const k = Math.ceil(N / 50);
  ok(new RegExp(`${N} rows, drawn from every ${k}th and the last`).test(await page.textContent('[data-testid="vis-run-said"]')), "it says so");
  await holdsTheRecord(page, { k });
  // back to every row, on the same run
  await page.fill('[data-testid="vis-max"]', String(N));
  await page.dispatchEvent('[data-testid="vis-max"]', "change");
  await page.waitForFunction((n) => Number(document.querySelector('[data-testid="vis-time"]').getAttribute("max")) === n - 1, N);
  await holdsTheRecord(page);
  await page.fill('[data-testid="vis-max"]', "none");
  await page.dispatchEvent('[data-testid="vis-max"]', "change");
  ok(/a whole number of rows/.test(await page.textContent('[data-testid="vis-max"] ~ .tn-error, .tn-field:has([data-testid="vis-max"]) .tn-error')), "a count that is not one is refused by name");
  await page.close();
  const pg = await openScreen(pathToFileURL(pagePath).href, E.regression.path);
  await pg.fill('[data-testid="vis-max"]', "50");
  await pg.dispatchEvent('[data-testid="vis-max"]', "change");
  await pg.setInputFiles('input[data-testid="vis-files"]', [path.join(DIR, "channels.csv"), path.join(DIR, "manifest.json")]);
  await pg.waitForSelector('[data-testid="vis-view"][data-drawn]');
  await holdsTheRecord(pg, { k });
  await pg.close();
});

await test("(e) a run a page flew and kept in this browser is offered and drawn, with the land on the track", async () => {
  // kept as Explore, Run keeps one (engine_wasm.js keptRuns: IndexedDB trinetra-page-runs, store runs, keyed by kept_id)
  const keep = async (page) => page.evaluate(({ man, csv }) => new Promise((res, rej) => {
    const q = indexedDB.open("trinetra-page-runs", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("runs", { keyPath: "kept_id" });
    q.onerror = () => rej(q.error);
    q.onsuccess = () => {
      const tx = q.result.transaction("runs", "readwrite");
      tx.objectStore("runs").put({ kept_id: "2026-12-20T00:00:00.000Z-test", scenario: man.scenario, case: man.case, manifest: man, channels_csv: csv, metrics: [] });
      tx.oncomplete = () => { q.result.close(); res(); };
      tx.onerror = () => rej(tx.error);
    };
  }), { man: MAN, csv: readFileSync(path.join(DIR, "channels.csv"), "utf8") });
  const page = await openScreen(pathToFileURL(pagePath).href, E.regression.path, keep);
  await page.waitForSelector('[data-testid="vis-kept"] option[value="2026-12-20T00:00:00.000Z-test"]', { state: "attached" });
  await page.selectOption('[data-testid="vis-kept"]', "2026-12-20T00:00:00.000Z-test");
  await page.waitForSelector('[data-testid="vis-view"][data-drawn]');
  ok(/flown in this page/.test(await page.textContent('[data-testid="vis-run-said"]')), "named as flown in this page");
  const d = await page.getAttribute('[data-testid="vis-land"]', "d");
  ok(d && (d.match(/M/g) || []).length > 100, `the land's outline is drawn: ${d && (d.match(/M/g) || []).length} rings`);
  await holdsTheRecord(page);
  await page.close();
});

await test("nothing is fetched from outside, and no page errors", async () => {
  ok(!outside.length, `fetched from outside: ${outside}`);
  ok(!errors.length, `page errors: ${errors}`);
});

await browser.close();
console.log(`visualise: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
