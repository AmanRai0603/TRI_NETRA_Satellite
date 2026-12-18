// system.test.mjs -- the System workspace's budgets (S8.8 in docs/S8_INVENTORY.md), in Chromium, from file:// and, when the app is built,
// served by the installed application: for each case of the regression design, every budget line (mass, power, volume, pointing, loop
// margins, the flight software's CPU and deadline, the declared loop) shows the value, the limit, the margin and the verdict that the tools'
// own output files give (results/pointing_budget.json, results/MARGINS.json, the case's selection.json and soft_oils.json) and the case's
// requirement rows; a limit the case does not state is shown by its name; what nothing measures says "not measured"; without the evidence
// every value says so by name while the limits stay the case's; a line's source names its file and links to its design node.
// Every expected value is worked out by tests/system_expect.py from those files, never from the page's code.
//
//   node tests/browser/system.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { path, evidence, appUrl, cases: [ { id, scenarios, scenario, lines: [...], other: { scenario, lines: [...] } } ] }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 180 s")), 180000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
ctx.setDefaultTimeout(30000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "system"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

async function openSystem(url, caseId, how) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url()) && new URL(r.url()).origin !== new URL(url).origin) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  if (how.startsWith("page")) await page.setInputFiles('input[data-testid="open-file"]', E.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  if (how === "app") await page.waitForFunction(() => window.tnShell.app.see && window.tnShell.app.see.evidence.bundle, null, { timeout: 30000 });
  await page.click('[data-tab="System"]');
  await page.waitForSelector('[data-testid="system"]');
  if (how === "page+evidence") {
    await page.setInputFiles('input[data-testid="system-evidence-file"]', E.evidence);
    await page.waitForFunction(() => /Evidence loaded/.test(document.querySelector('[data-testid="system"]').textContent));
  }
  if (caseId) await page.selectOption('[data-testid="system-case"]', caseId);
  return page;
}
const text = async (page, id, col) => (await page.textContent(`[data-testid="sys-${id}-${col}"]`)).replace(/\s+/g, " ").trim();
const close = (a, b) => Math.abs(a - b) <= 1e-5 * Math.max(Math.abs(a), Math.abs(b), 1e-12) + 1e-12;
const numIn = (s) => { const m = /-?\d+(\.\d+)?(e-?\d+)?/i.exec(s); return m ? Number(m[0]) : NaN; };

/** One expected line against the screen. */
async function check(page, L, { evidence = true } = {}) {
  const where = L.id;
  const value = await text(page, L.id, "value");
  const limit = await text(page, L.id, "limit");
  const verdict = await text(page, L.id, "verdict");
  const margin = await text(page, L.id, "margin");
  const source = await text(page, L.id, "source");
  if (!evidence) {
    ok(value === "evidence not in the opened design" || L.id.startsWith("loop_") || L.id.startsWith("fsw_stack") || L.id.startsWith("fsw_flash") || L.id.startsWith("fsw_ram"), `${where}: without evidence the value says so by name, not ${value}`);
  } else if (L.value === null) {
    ok(value === L.valueWord, `${where}: value "${value}" is not "${L.valueWord}"`);
  } else {
    ok(close(numIn(value), L.value), `${where}: value ${value} is not ${L.value}`);
  }
  if (L.limit === null) {
    ok(limit.startsWith("no limit stated") || limit.startsWith("no tolerance stated") || limit.startsWith("no iteration limit stated"), `${where}: limit "${limit}" should say no limit is stated`);
    if (L.limitName && /^req\./.test(L.limitName)) ok(limit.includes(L.limitName), `${where}: the missing limit is not named ${L.limitName}: "${limit}"`);
  } else {
    ok(close(numIn(limit), L.limit), `${where}: limit ${limit} is not ${L.limit}`);
  }
  if (evidence) {
    ok(verdict === L.verdict, `${where}: verdict "${verdict}" is not "${L.verdict}"`);
    if (L.margin !== null) ok(close(numIn(margin), L.margin), `${where}: margin ${margin} is not ${L.margin}`);
    else ok(margin === "—", `${where}: margin "${margin}" should be a dash`);
    for (const s of L.source) ok(source.includes(s), `${where}: the source "${source}" does not name ${s}`);
  }
}

for (const C of E.cases) {
  await test(`${C.id}: every budget line's value, limit, margin and verdict are the tools' (file://)`, async () => {
    const page = await openSystem(pathToFileURL(pagePath).href, C.id, "page+evidence");
    ok((await page.textContent('[data-testid="system-scenario"]')).includes(C.scenario), "the scenario is offered");
    ok(await page.inputValue('[data-testid="system-scenario"]') === C.scenario, `the default scenario is ${C.scenario}`);
    for (const L of C.lines) await check(page, L);
    ok(C.lines.length >= 20, `${C.lines.length} lines`);
    await page.close();
  });

  await test(`${C.id}: another scenario gives its own pointing budget and loop margins`, async () => {
    const page = await openSystem(pathToFileURL(pagePath).href, C.id, "page+evidence");
    await page.selectOption('[data-testid="system-scenario"]', C.other.scenario);
    await page.waitForSelector(`[data-testid="sys-${C.other.lines[0].id}"]`);
    for (const L of C.other.lines) await check(page, L);
    const gone = C.lines.filter((l) => !C.other.lines.some((o) => o.id === l.id));
    for (const L of gone) ok((await page.$(`[data-testid="sys-${L.id}"]`)) === null, `${L.id} belongs to the first scenario only`);
    await page.close();
  });

  await test(`${C.id}: a limit the case does not state is shown by its name; what nothing measures says so`, async () => {
    const page = await openSystem(pathToFileURL(pagePath).href, C.id, "page+evidence");
    const none = C.lines.filter((l) => l.limit === null && /^req\./.test(l.limitName || ""));
    ok(none.length >= 1, "the case has a requirement it does not state");
    for (const L of none) ok((await text(page, L.id, "limit")).includes(L.limitName), `${L.id} names ${L.limitName}`);
    for (const id of ["fsw_stack", "fsw_flash", "fsw_ram"]) {
      ok((await text(page, id, "value")) === "not measured" && (await text(page, id, "verdict")) === "not measured", `${id} says it is not measured`);
      ok((await text(page, id, "why")).length > 20, `${id} says why`);
    }
    await page.close();
  });

  await test(`${C.id}: each line's source links to its design node`, async () => {
    const page = await openSystem(pathToFileURL(pagePath).href, C.id, "page+evidence");
    for (const [id, node] of [["mass", "p4k_0"], ["power_flown_peak", "p4k_2"], ["pt_oils_ape", "p1k_0"], ["fsw_cpu_mean", "gx_1"], ["fsw_deadline", "l3_oils_row_03"], ["fsw_stack", "l3_fsw_row_08"]]) {
      ok((await text(page, id, "source")).includes(node), `${id} links ${node}`);
    }
    await page.click('[data-testid="sys-mass-source"] [data-testid="sys-node-p4k_0"]');
    await page.waitForFunction(() => window.location.hash === "#node=p4k_0");
    await page.close();
  });
}

await test("without the evidence every value says so by name, and the limits are still the case's (file://)", async () => {
  const C = E.cases[0];
  const page = await openSystem(pathToFileURL(pagePath).href, C.id, "page");
  ok((await page.textContent('[data-testid="system"]')).includes("No evidence"), "it says there is no evidence");
  for (const L of C.lines.filter((l) => ["mass", "power_avg", "volume", "power_flown_peak", "fsw_cpu_mean"].includes(l.id))) await check(page, L, { evidence: false });
  await page.close();
});

if (E.appUrl) {
  await test("in the installed application the evidence is served and the lines are the same", async () => {
    for (const C of E.cases) {
      const page = await openSystem(E.appUrl, C.id, "app");
      for (const L of C.lines) await check(page, L);
      await page.close();
    }
  });
}

await test("nothing failed and nothing was fetched from outside", async () => {
  ok(!errors.length, errors.join("; "));
  ok(!outside.length, outside.join(", "));
});

await browser.close();
console.log(`system: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
