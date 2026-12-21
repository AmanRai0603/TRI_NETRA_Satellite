// rail.test.mjs -- the shell of 3.0 (docs/PLAN_3_0.md §4.3 and §5 C1-C2) in Chromium, from file://:
//   - the rail: every screen once, grouped Learn · Design · Run · Change · Manage as the owner chose for C2 (the workspaces of 2.0
//     split into the groups), opening on My work; every screen opens before and after a design is open; #screen= and #node= links;
//   - the search, opened with "/": a node, a chapter, a case and a scenario of the design are found, and each leads where it says;
//   - Home by role, picked by the person and remembered on this computer;
//   - the render check: every screen in light and in dark, its text readable on its panel, no error on the page.
// The screens and groups expected come from the plan and the owner's answers, the design's facts from the database read with
// sqlite by tests/test_pages.py, the colours from design/css/tn.css's tokens; never from the page's code.
//
//   node tests/browser/rail.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: { path }, facts: { groups, nodes, explained, node: {id, label}, chapter, case, scenario } }
// SHOT_DIR (optional): where the render check saves a picture of every screen in each theme.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const F = E.facts;
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 240 s")), 240000))]); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }

// docs/PLAN_3_0.md §4.3 (the 3.0 screens) and §5 C2 (the groups), with the owner's answers for C2: the five workspaces split into the
// groups (Node, System under Design; Explore under Run; My work under Change; Programme under Manage); it opens on My work
const GROUPS = [
  ["learn", ["home", "learn", "connections"]],
  ["design", ["node", "system", "case", "cases_scenarios", "catalogue"]],
  ["run", ["explore", "visualise", "matlab"]],
  ["change", ["mywork", "edit", "review"]],
  ["manage", ["programme"]],
];
const WORKSPACE = { node: "Node", system: "System", explore: "Explore", mywork: "My work", programme: "Programme" };
const ALL = GROUPS.flatMap(([, s]) => s);
// design/css/tn.css: --bg and --panel of each theme
const THEME = { light: { bg: "rgb(246, 247, 249)" }, dark: { bg: "rgb(18, 22, 28)" } };

const errors = [], outside = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
ctx.setDefaultTimeout(20000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "node", "see", "system", "mywork", "mywork-key", "programme", "health", "run"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); for (const k of ["home", "learn", "connections", "cases_scenarios", "visualise", "matlab", "edit", "review"]) localStorage.setItem(`trinetra.tour.screen-${k}`, "seen"); } catch (e) { /* none */ } });
async function openPage(url, c = ctx) {
  const page = await c.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  return page;
}
async function openDesign(page) {
  await page.setInputFiles('input[data-testid="open-file"]', E.regression.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
}
const current = (page) => page.getAttribute('[data-testid="screen"]', "data-screen");
async function show(page, id) {
  await page.click(`[data-testid="rail-${id}"]`);
  await page.waitForSelector(`[data-testid="screen"][data-screen="${id}"]`);
}
async function screenText(page, id) {
  return WORKSPACE[id] ? page.textContent('[data-testid="workspace"]') : page.textContent(`[data-testid="screen-${id}"]`);
}

await test("the rail holds every screen once, in five groups in the plan's order, and opens on My work", async () => {
  const page = await openPage(pathToFileURL(pagePath).href);
  const got = await page.$$eval('[data-testid="rail"] [role="group"]', (gs) => gs.map((g) => [g.getAttribute("data-testid").replace("rail-group-", ""), [...g.querySelectorAll("[data-screen]")].map((b) => b.getAttribute("data-screen"))]));
  ok(JSON.stringify(got) === JSON.stringify(GROUPS), `rail: ${JSON.stringify(got)}`);
  ok(new Set(ALL).size === ALL.length, "each screen once");
  const labels = await page.$$eval('[data-testid="rail"] [role="group"]', (gs) => gs.map((g) => g.getAttribute("aria-label")));
  ok(JSON.stringify(labels) === JSON.stringify(["Learn", "Design", "Run", "Change", "Manage"]), labels.join(", "));
  ok(await current(page) === "mywork", `it opens on ${await current(page)}`);
  ok(await page.getAttribute('[data-tab="My work"]', "aria-selected") === "true", "My work is shown as current");
  for (const [id, name] of Object.entries(WORKSPACE)) ok(await page.getAttribute(`[data-testid="rail-${id}"]`, "data-tab") === name, `${id} keeps its workspace's name`);
  await page.close();
});

await test("every screen opens before a design is open, and after; every workspace is still reachable", async () => {
  const page = await openPage(pathToFileURL(pagePath).href);
  for (const id of ALL) {
    await show(page, id);
    ok(await page.getAttribute(`[data-testid="rail-${id}"]`, "aria-selected") === "true", `${id} is shown as current`);
    const t = await screenText(page, id);
    ok(t && t.length > 40 && t.includes("Open a design"), `${id} before a design: ${(t || "").slice(0, 200)}`);
  }
  await openDesign(page);
  for (const id of ALL) {
    await show(page, id);
    const t = await screenText(page, id);
    const label = await page.textContent(`[data-testid="rail-${id}"]`);
    ok(t && t.includes(label) && !t.includes("Open a design above first"), `${id} on a design: ${(t || "").slice(0, 200)}`);
  }
  await page.close();
});

await test("#screen= opens its screen and follows the rail; a node link opens the Node workspace; an unknown screen is refused by name", async () => {
  const page = await openPage(pathToFileURL(pagePath).href + "#screen=learn");
  await page.waitForSelector('[data-testid="screen-learn"]');
  await openDesign(page);
  ok(await current(page) === "learn", "the screen stays when a design is opened");
  await show(page, "review");
  ok((await page.evaluate(() => window.location.hash)) === "#screen=review", "the link follows the rail");
  await page.evaluate((id) => { window.location.hash = `#node=${encodeURIComponent(id)}`; }, F.node.id);
  await page.waitForSelector('[data-testid="screen"][data-screen="node"]');
  ok((await page.textContent('[data-testid="workspace"]')).includes(F.node.id), "the node's page is shown");
  ok(await page.evaluate(() => window.tnShell.showScreen("no_such_screen")) === false, "an unknown screen is not shown");
  ok((await page.textContent('[data-testid="status"]')).includes("no_such_screen"), "and is named");
  await page.close();
});

await test("search, opened with /: a node, a chapter, a case and a scenario are found, and each leads where it says", async () => {
  const page = await openPage(pathToFileURL(pagePath).href);
  await page.click("body");
  await page.keyboard.press("/");
  ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-testid")) === "search", "/ puts the cursor in the search");
  await page.keyboard.type(F.node.id);
  ok((await page.textContent('[data-testid="search-hits"]')).includes("Open a design first"), "with no design, it says what it needs");
  await page.fill('[data-testid="search"]', "");
  await openDesign(page);
  const find = async (q, kind) => {
    await page.fill('[data-testid="search"]', q);
    await page.waitForSelector(`[data-testid="hit-${kind}"]`);
    const titles = await page.$$eval(`[data-testid="hit-${kind}"]`, (b) => b.map((x) => x.getAttribute("title")));
    ok(titles.some((t) => t.startsWith(`${q}:`)), `${kind} ${q}: ${titles.join(" | ")}`);
    await page.click(`[data-testid="hit-${kind}"][title^="${q}:"]`);
  };
  await find(F.node.id, "node");
  await page.waitForSelector('[data-testid="screen"][data-screen="node"]');
  ok((await page.textContent('[data-testid="workspace"]')).includes(F.node.id), "the node hit opens its page");
  await find(F.chapter, "chapter");
  ok(await current(page) === "learn", "the chapter hit opens Learn");
  await find(F.case, "case");
  ok(await current(page) === "system", "the case hit opens System");
  await find(F.scenario, "scenario");
  ok(await current(page) === "explore", "the scenario hit opens Explore");
  await page.fill('[data-testid="search"]', "zz-nothing-has-this-zz");
  await page.waitForSelector('[data-testid="search-none"]');
  await page.close();
});

await test("Home by role: picked by the person, remembered on this computer; the learner's chapters are the design's", async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await openPage(pathToFileURL(pagePath).href + "#screen=home", c);
  await openDesign(page);
  await page.waitForSelector('[data-testid="home-learner"]');
  ok(await page.getAttribute('[data-testid="home-role-learner"]', "aria-pressed") === "true", "learner until the person chooses");
  const rows = await page.$$eval('[data-testid="home-chapters"] tbody tr', (r) => r.length);
  ok(rows === F.groups, `${rows} chapters, the design has ${F.groups} groups`);
  const t = await page.textContent('[data-testid="home-learner"]');
  ok(t.includes(`${F.explained} of ${F.nodes} nodes`), `the explanations written: ${t.slice(0, 200)}`);
  await page.click('[data-testid="home-role-editor"]');
  await page.waitForSelector('[data-testid="home-editor"]');
  ok((await page.textContent('[data-testid="home-editor"]')).includes("Your key is not open"), "an editor without a key is told how to open it");
  await page.click('[data-testid="home-open-mywork"]');
  ok(await current(page) === "mywork", "and it leads to My work");
  const again = await openPage(pathToFileURL(pagePath).href + "#screen=home", c);
  await openDesign(again);
  await again.waitForSelector('[data-testid="home-editor"]');
  ok(await again.getAttribute('[data-testid="home-role-editor"]', "aria-pressed") === "true", "the choice is remembered");
  await again.click('[data-testid="home-role-reviewer"]');
  await again.waitForSelector('[data-testid="home-reviewer"]');
  ok((await again.textContent('[data-testid="home-reviewer"]')).includes("No queue to show yet"), "a reviewer is told plainly that no queue exists yet");
  await c.close();
});

function lum([r, g, b]) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
function contrast(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }
const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);

for (const [themeName, how] of [["light", "chosen"], ["dark", "chosen"], ["dark", "the computer's"]]) {
  await test(`render check: every screen in ${themeName} (${how}), its text readable on its panel`, async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: how === "chosen" ? "light" : themeName });
    await c.addInitScript((t) => { try { localStorage.setItem("trinetra.theme", t); } catch (e) { /* none */ } }, how === "chosen" ? themeName : "auto");
    const page = await openPage(pathToFileURL(pagePath).href, c);
    const label = await page.textContent('[data-testid="theme"]');
    ok(label.includes(how === "chosen" ? themeName : "as this computer"), `the theme button says ${label}`);
    await openDesign(page);
    if (process.env.SHOT_DIR) mkdirSync(process.env.SHOT_DIR, { recursive: true });
    for (const id of ALL) {
      await show(page, id);
      await page.waitForTimeout(150);
      const r = await page.evaluate(() => {
        const cs = (el) => getComputedStyle(el);
        const body = cs(document.body).backgroundColor;
        const sec = document.querySelector('[data-testid="screen"] .tn-section') || document.querySelector('[data-testid="screen"]');
        const p = sec.querySelector("p, td, dd, h2") || sec;
        return { body, panel: cs(sec).backgroundColor, ink: cs(p).color, text: sec.textContent.trim().length, rail: cs(document.querySelector('[data-testid="rail"]')).backgroundColor,
          railInk: cs(document.querySelector('[data-testid="rail"] .tn-rail-label')).color };
      });
      ok(r.body === THEME[themeName].bg, `${id}: the page's background ${r.body} is ${themeName}'s`);
      ok(r.text > 20, `${id}: the screen is drawn`);
      const panel = r.panel === "rgba(0, 0, 0, 0)" ? r.body : r.panel;
      ok(contrast(rgb(r.ink), rgb(panel)) >= 4.5, `${id}: text ${r.ink} on ${panel} is ${contrast(rgb(r.ink), rgb(panel)).toFixed(2)}:1`);
      ok(contrast(rgb(r.railInk), rgb(r.rail)) >= 4.5, `${id}: the rail's labels ${r.railInk} on ${r.rail}`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, `${themeName}-${how === "chosen" ? "chosen" : "auto"}-${id}.png`), fullPage: false });
    }
    await c.close();
  });
}

await test("no error on the page, nothing fetched from outside", async () => {
  ok(!errors.length, errors.join("\n"));
  ok(!outside.length, outside.join("\n"));
});

await browser.close();
console.log(`rail: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
