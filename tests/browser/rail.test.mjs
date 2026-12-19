// rail.test.mjs -- the rail of 3.0 (docs/PLAN_3_0.md §4.3, stage C1) in Chromium, from file://: the rail holds Workspaces and
// every 3.0 screen once, in the plan's order; Workspaces is where the shell opens and still holds the five workspaces; every
// screen opens, before and after a design is open, with no error on the page and nothing fetched from outside; a link
// #screen=<id> opens its screen, and a node link brings the workspaces back. The screens expected come from the plan (§4.3), never
// from the page's code.
//
//   node tests/browser/rail.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: { path } }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 120 s")), 120000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }

// docs/PLAN_3_0.md §4.3: home, learn, connections (C); cases_scenarios, visualise (B); matlab (A); edit, review (D)
const SCREENS = ["home", "learn", "connections", "cases_scenarios", "visualise", "matlab", "edit", "review"];
const RAIL = ["workspaces", ...SCREENS];
const WORKSPACES = ["My work", "Node", "System", "Programme", "Explore"];

const errors = [], outside = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
ctx.setDefaultTimeout(20000);
async function openPage(url) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  return page;
}
const rail = (page) => page.$$eval('[data-testid="rail"] [data-screen]', (b) => b.map((x) => x.getAttribute("data-screen")));
const tabs = (page) => page.$$eval('[data-testid="workspaces"] [data-tab]', (b) => b.map((x) => x.getAttribute("data-tab")));

async function everyScreenOpens(page, withDesign) {
  for (const id of SCREENS) {
    await page.click(`[data-testid="rail-${id}"]`);
    await page.waitForSelector(`[data-testid="screen-${id}"]`);
    ok(await page.getAttribute(`[data-testid="rail-${id}"]`, "aria-pressed") === "true", `${id} is shown as the current screen`);
    ok(!(await page.$('[data-testid="workspaces"]')), `${id}: the workspaces give way to the screen`);
    const label = await page.textContent(`[data-testid="rail-${id}"]`);
    const t = await page.textContent(`[data-testid="screen-${id}"]`);
    ok(t.includes(label) && t.length > label.length + 40, `${id}: ${t.slice(0, 200)}`);
    ok(t.includes(withDesign ? "design that is open" : "Open a design"), `${id} says what it opens on: ${t.slice(0, 300)}`);
  }
  await page.click('[data-testid="rail-workspaces"]');
  await page.waitForSelector('[data-testid="workspaces"]');
  ok(JSON.stringify(await tabs(page)) === JSON.stringify(WORKSPACES), `back on Workspaces: ${(await tabs(page)).join(", ")}`);
}

await test("the rail holds Workspaces and every 3.0 screen once, in the plan's order, and opens on Workspaces", async () => {
  const page = await openPage(pathToFileURL(pagePath).href);
  const got = await rail(page);
  ok(JSON.stringify(got) === JSON.stringify(RAIL), `rail: ${got.join(", ")}`);
  ok(new Set(got).size === got.length, "each screen once");
  ok(await page.getAttribute('[data-testid="rail-workspaces"]', "aria-pressed") === "true", "Workspaces is where it opens");
  ok(JSON.stringify(await tabs(page)) === JSON.stringify(WORKSPACES), `the five workspaces: ${(await tabs(page)).join(", ")}`);
  await page.close();
});

await test("every screen opens before a design is open", async () => {
  const page = await openPage(pathToFileURL(pagePath).href);
  await everyScreenOpens(page, false);
  await page.close();
});

await test("every screen opens on an open design, and every workspace is still reachable", async () => {
  const page = await openPage(pathToFileURL(pagePath).href);
  await page.setInputFiles('input[data-testid="open-file"]', E.regression.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await everyScreenOpens(page, true);
  for (const w of WORKSPACES) {
    await page.click(`[data-testid="workspaces"] [data-tab="${w}"]`);
    ok((await page.textContent('[data-testid="workspace"]')).includes(w), `${w} opens`);
  }
  await page.close();
});

await test("a link #screen=<id> opens its screen; a node link brings the workspaces back; an unknown screen is refused by name", async () => {
  const page = await openPage(pathToFileURL(pagePath).href + "#screen=learn");
  await page.waitForSelector('[data-testid="screen-learn"]');
  await page.setInputFiles('input[data-testid="open-file"]', E.regression.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await page.click('[data-testid="rail-workspaces"]');
  await page.waitForSelector('[data-testid="workspaces"]');
  ok(!(await page.evaluate(() => window.location.hash)).includes("screen="), "the link follows the rail back to Workspaces");
  await page.click('[data-testid="rail-review"]');
  ok((await page.evaluate(() => window.location.hash)) === "#screen=review", "the link follows the rail to a screen");
  const node = await page.evaluate(() => window.tnShell.app.see.nodes.keys().next().value);
  await page.evaluate((id) => { window.location.hash = `#node=${encodeURIComponent(id)}`; }, node);
  await page.waitForSelector('[data-testid="workspaces"]');
  ok(await page.getAttribute('[data-testid="workspaces"] [data-tab="Node"]', "aria-selected") === "true", "the node link opens the Node workspace");
  ok(await page.evaluate(() => window.tnShell.showScreen("no_such_screen")) === false, "an unknown screen is not shown");
  ok((await page.textContent('[data-testid="status"]')).includes("no_such_screen"), "and is named");
  await page.close();
});

await test("no error on the page, nothing fetched from outside", async () => {
  ok(!errors.length, errors.join("\n"));
  ok(!outside.length, outside.join("\n"));
});

await browser.close();
console.log(`rail: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
