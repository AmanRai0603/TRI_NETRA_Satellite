// health.test.mjs -- Explore -> Health (S8.4 in docs/S8_INVENTORY.md), in Chromium, from file://: the health map's counts
// by class (each with its word, not only a colour), the ADCS, group by group, every closure with its answer and range
// verdict, a blocked closure walked step by step to its cause node (and on to that node's page by link), a closure that
// does not close shown with its range verdict and tornado, and, with no run evidence, every row that needs one said so by name.
// Every expected value is what tools/health.py wrote for the same design and evidence, read here from its JSON by
// tests/test_pages.py -- never from the page's code.
//
//   node tests/browser/health.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { path, evidence, cases: [ { id, adcs, counts: {class: n}, groups: [{group, health}], closures: [{id, answer, verdict, range}],
//                blocked: {id, causes: [node], range}, tornado: {id, answer, verdict, range, rows: [[dispersion, campaign]]} } ] }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 180 s")), 180000))]); passed++; console.log(`PASS ${E.installed ? "[installed] " : ""}${name}`); }
  catch (e) { failed++; console.log(`FAIL ${E.installed ? "[installed] " : ""}${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
ctx.setDefaultTimeout(30000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

// S8.15: with EXPECT.installed every test that has run evidence runs in the page the installed app serves (started with the design,
// TRINETRA_DESIGN): the app serves the runs itself, so nothing is picked; the test without evidence is the page's alone (the app always has its store)
const INST = !!E.installed;
async function openHealth(withEvidence, caseId) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url()) && !(INST && r.url().startsWith(E.appUrl))) outside.push(r.url()); });
  await page.goto(INST ? E.appUrl : url);
  await page.evaluate(() => window.tnShell.ready);
  if (!INST) await page.setInputFiles('input[data-testid="open-file"]', E.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await page.click('[data-tab="Explore"]');
  await page.waitForSelector('[data-testid="see"]');
  await page.click('[data-tab="Health"]');
  await page.waitForSelector('[data-testid="health-counts"]');
  if (withEvidence && INST) {
    // the app's runs are read for the case chosen (as the test of the served runs below does)
    if (caseId) { await page.selectOption('[data-testid="health-case"]', caseId); caseId = null; }
    await page.waitForFunction(() => /Run evidence loaded/.test(document.querySelector('[data-testid="health"]').textContent), null, { timeout: 30000 });
    ok((await page.textContent('[data-testid="health"]')).includes("the installed application"), "the runs are the app's");
  } else if (withEvidence) {
    await page.setInputFiles('input[data-testid="health-evidence-file"]', E.evidence);
    await page.waitForFunction(() => /Run evidence loaded/.test(document.querySelector('[data-testid="health"]').textContent));
  }
  if (caseId) { await page.selectOption('[data-testid="health-case"]', caseId); await page.waitForSelector('[data-testid="health-counts"]'); }
  return page;
}
const cells = (page, testid) => page.$$eval(`[data-testid="${testid}"] tbody tr`, (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/ /g, " ").trim())));
const norm = (s) => s.replace(/\s+/g, " ").trim();
const word = (s) => s.replace(/^[^A-Za-z]+/, "");              // a health badge is a symbol and its word: "✕ fails"

for (const C of E.cases) {
  await test(`${C.id}: the map's counts by health, the ADCS and each group, in words`, async () => {
    const page = await openHealth(true, C.id);
    const rows = await cells(page, "health-counts");
    ok(rows.length === 7, `${rows.length} health rows`);
    for (const [cls, n] of Object.entries(C.counts)) {
      const got = Number(await page.textContent(`[data-testid="health-count-${cls}"]`));
      ok(got === n, `${cls}: ${got} on the screen, ${n} in health.py's map`);
      ok(rows.some((r) => word(r[0]) === cls), `${cls} is written as a word, not only coloured`);
    }
    ok(word(norm(await page.textContent('[data-testid="health-adcs"]'))) === C.adcs, `the ADCS is ${C.adcs}`);
    const total = Object.values(C.counts).reduce((a, b) => a + b, 0);
    ok((await page.textContent('[data-testid="health"]')).includes(`${total} nodes in all`), "the node count");
    const groups = await cells(page, "health-groups");
    ok(groups.length === C.groups.length, `${groups.length} groups, expected ${C.groups.length}`);
    for (const g of C.groups) {
      const r = groups.find((x) => x[0] === g.group);
      ok(r && word(r[1]) === g.health, `${g.group}: ${r && r[1]} vs ${g.health}`);
    }
    await page.close();
  });

  await test(`${C.id}: every closure with its answer and range verdict`, async () => {
    const page = await openHealth(true, C.id);
    const rows = await cells(page, "health-closures");
    ok(rows.length === C.closures.length, `${rows.length} closures, expected ${C.closures.length}`);
    for (const c of C.closures) {
      const r = rows.find((x) => x[0] === c.id);
      ok(r, `${c.id} is listed`);
      ok(r[2] === c.answer, `${c.id}: answer ${r[2]} vs ${c.answer}`);
      ok(r[3] === c.words, `${c.id}: range ${r[3]} vs ${c.words}`);
    }
    await page.close();
  });

  await test(`${C.id}: a blocked closure is walked step by step to its cause, and on to the cause's node page`, async () => {
    const b = C.blocked;
    const page = await openHealth(true, C.id);
    await page.click(`[data-testid="health-closures"] tbody tr:has(td:text-is("${b.id}"))`);
    await page.waitForSelector('[data-testid="trace-steps"]');
    ok((await page.textContent('[data-testid="trace-id"]')) === b.id, "the trace is the closure's");
    ok((await page.textContent('[data-testid="trace-verdict"]')) === "blocked", "its verdict is blocked");
    ok(norm(await page.textContent('[data-testid="trace-range"]')) === norm(b.range), "it says what blocks it");
    const steps = await cells(page, "trace-steps");
    ok(steps.length >= b.causes.length, `${steps.length} steps`);
    const causes = steps.filter((r) => r[3] === "cause").map((r) => r[0]);
    ok(JSON.stringify([...new Set(causes)].sort()) === JSON.stringify([...b.causes].sort()), `the causes on the screen ${causes} vs health.py's ${b.causes}`);
    ok(steps[0][3] === "waits" || b.causes.includes(steps[0][0]), "the walk starts at the row that has no value");
    const links = await page.$$eval('[data-testid="trace-causes"] button', (bs) => bs.map((x) => x.textContent));
    ok(JSON.stringify([...links].sort()) === JSON.stringify([...b.causes].sort()), `the cause links ${links}`);
    await page.click(`[data-testid="trace-causes"] button:text-is("${b.causes[0]}")`);
    await page.waitForSelector('[data-testid="node-view"]');
    ok(decodeURIComponent(await page.evaluate(() => location.hash)) === `#node=${b.causes[0]}`, "the cause's link is in the address");
    ok((await page.textContent('[data-testid="node-title"]')) === b.causes[0], "the cause's own page");
    await page.close();
  });

  if (C.tornado) {
    await test(`${C.id}: a closure that does not close shows its range verdict and its tornado, widest bar first`, async () => {
      const t = C.tornado;
      const page = await openHealth(true, C.id);
      await page.click(`[data-testid="health-closures"] tbody tr:has(td:text-is("${t.id}"))`);
      await page.waitForSelector('[data-testid="trace-tornado"]');
      ok((await page.textContent('[data-testid="trace-answer"]')) === t.answer, "answer");
      ok((await page.textContent('[data-testid="trace-verdict"]')) === t.words, `verdict ${t.words}`);
      ok(norm(await page.textContent('[data-testid="trace-range"]')) === norm(t.range), "the range sentence");
      const rows = await cells(page, "trace-tornado");
      ok(rows.length === t.rows.length, `${rows.length} bars, expected ${t.rows.length}`);
      t.rows.forEach((x, i) => {
        ok(rows[i][0] === x[0] && rows[i][1] === x[1], `bar ${i}: ${rows[i].slice(0, 2)} vs ${x}`);
        ok(Number(rows[i][5]) === Number(Number(x[2]).toPrecision(4)), `bar ${i}: width ${rows[i][5]} vs ${x[2]}`);
      });
      const cause = await cells(page, "trace-cause");
      ok(cause.length >= 1 && cause[0][0] === t.rows[0][0], "the widest bar is named as the cause");
      await page.close();
    });
  }

  if (!INST) await test(`${C.id}: with no run evidence, each row that needs a run says so by name and nothing is invented`, async () => {
    const page = await openHealth(false, C.id);
    ok((await page.textContent('[data-testid="health"]')).includes("No run evidence"), "it says there is none");
    await page.selectOption('[data-testid="health-filter"]', "open");
    for (const id of E.evidenceRows) {
      await page.fill('[data-testid="health-find"]', id);
      const rows = await cells(page, "health-nodes");
      const r = rows.find((x) => x[0] === id);
      ok(r && r[4].includes("evidence not in the opened design"), `${id}: ${r && r[4]}`);
      ok(r[4].includes(id), `${id} is named`);
    }
    const closures = await cells(page, "health-closures");
    ok(!closures.some((r) => r[2] === "pass" && /verified/.test(r[0])), "no verified closure passes without runs");
    await page.close();
  });
}

if (E.appUrl && !INST) {
  await test("in the installed application the runs are served and read without being opened", async () => {
    const C = E.cases[0];
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(E.appUrl);
    await page.evaluate(() => window.tnShell.ready);
    await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
    await page.click('[data-tab="Explore"]');
    await page.click('[data-tab="Health"]');
    await page.selectOption('[data-testid="health-case"]', C.id);
    await page.waitForFunction(() => /Run evidence loaded/.test(document.querySelector('[data-testid="health"]').textContent), null, { timeout: 30000 });
    ok((await page.textContent('[data-testid="health"]')).includes("the installed application"), "it says where the runs came from");
    for (const [cls, n] of Object.entries(C.counts)) ok(Number(await page.textContent(`[data-testid="health-count-${cls}"]`)) === n, `${cls}: counts as health.py's`);
    await page.close();
  });
}

await test("nothing failed and nothing was fetched from outside", async () => {
  ok(!errors.length, errors.join("; "));
  ok(!outside.length, outside.join(", "));
});

await browser.close();
console.log(`health: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
