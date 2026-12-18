// see.test.mjs -- Explore -> See and the Node workspace's read-only view (S8.3 in docs/S8_INVENTORY.md),
// in Chromium, from file://, on the converted design and on the example group's built design: the tree
// group by group, one node's values with state, maturity, range and source, one method's text, a wire,
// a closure, the loops, a case's lines, a search hit, the mounts, the release each group comes from,
// and the node page reached by link (#node=<id>). Every expected value is read from the database by
// tests/test_pages.py with sqlite and json, never from the page's code.
//
//   node tests/browser/see.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { designs: [ { path, groups: [{id, version, nodes}], nodes, refused, node: {id, group, label, release, values: [...]},
//                method: {id, text}, wire | null, closure | null, loops: [...], cases: [{id, lines}], line, search: {term, ids}, mounts } ] }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0;
async function test(name, fn) {
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 120 s")), 120000))]); passed++; console.log(`PASS ${installed}${name}`); }
  catch (e) { failed++; console.log(`FAIL ${installed}${name}: ${e.stack || e}`); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
ctx.setDefaultTimeout(20000);
// a person who has seen the opening tours: the tour of See is tested on its own below
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

// S8.15: a design with appUrl is seen in the page the installed app serves, the app started with that design (TRINETRA_DESIGN)
const local = (u) => /^(data:|blob:|file:)/.test(u) || E.designs.some((d) => d.appUrl && u.startsWith(d.appUrl));
async function openDesign(d, hash = "") {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!local(r.url())) outside.push(r.url()); });
  await page.goto((d.appUrl || url) + hash);
  await page.evaluate(() => window.tnShell.ready);
  if (!d.appUrl) await page.setInputFiles('input[data-testid="open-file"]', d.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  return page;
}
const installed = E.designs.some((d) => d.appUrl) ? "[installed] " : "";
const explore = async (page) => { await page.click('[data-tab="Explore"]'); await page.waitForSelector('[data-testid="see"]'); };
const sub = async (page, name) => { await page.click(`[data-tab="${name}"]`); };
const cells = (page, testid) => page.$$eval(`[data-testid="${testid}"] tbody tr`, (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/ /g, " ").trim())));
const norm = (s) => s.replace(/\s+/g, " ").trim();

for (const [k, d] of E.designs.entries()) {
  const name = k === 0 ? "the converted design" : "the example group's design";

  await test(`${name}: the tree shows every group and, group by group, every node`, async () => {
    const page = await openDesign(d);
    await explore(page);
    await sub(page, "Groups and releases");
    const rows = await cells(page, "groups");
    ok(rows.length === d.groups.length, `${rows.length} group rows, expected ${d.groups.length}`);
    for (const g of d.groups) {
      const r = rows.find((x) => x[0] === g.id);
      ok(r, `group ${g.id} is listed`);
      ok(r.includes(String(g.nodes)) && r.some((c) => c.includes(g.version)), `${g.id}: ${r.join(" | ")} vs ${JSON.stringify(g)}`);
    }
    await sub(page, "Tree");
    for (const g of d.groups.slice(0, 3)) {
      await page.selectOption('[data-testid="see-group"]', g.id);
      const t = await cells(page, "tree");
      ok(t.length === g.nodes, `${g.id}: the tree has ${t.length} rows, the design ${g.nodes} nodes`);
    }
    ok((await page.textContent('[data-testid="see"]')).includes(`${d.nodes}`), "the whole design's node count is on the screen");
    await page.close();
  });

  await test(`${name}: a node's values with state, maturity, range and source, and the release it comes from`, async () => {
    const page = await openDesign(d);
    await explore(page);
    await page.fill('[data-testid="see-search"]', d.node.id);
    await page.click(`[data-testid="see-hits"] button:text-is("${d.node.id}")`);
    await page.waitForSelector('[data-testid="node-view"]');
    ok(decodeURIComponent(await page.evaluate(() => location.hash)) === `#node=${d.node.id}`, "the node's link is in the address");
    const head = await page.textContent('[data-testid="node-view"]');
    ok(head.includes(d.node.label) && head.includes(d.node.id), head.slice(0, 300));
    ok((await page.textContent('[data-testid="node-release"]')).includes(d.node.release), "release");
    ok((await page.textContent('[data-testid="node-group"]')).includes(d.node.group), "group");
    const rows = await cells(page, "node-values");
    for (const v of d.node.values) {
      const r = rows.find((x) => x[0] === v.name);
      ok(r, `value ${v.name}: ${JSON.stringify(rows)}`);
      const line = r.join(" | ");
      for (const want of [v.unit, v.state, v.maturity, v.range, v.value, ...v.source]) ok(line.includes(want), `${v.name}: "${want}" not in ${line}`);
    }
    await page.close();
  });

  await test(`${name}: a method's pseudocode, read-only, as written`, async () => {
    const page = await openDesign(d, `#node=${d.method.id}`);
    await page.waitForSelector('[data-testid="node-method"]');
    const t = await page.textContent('[data-testid="node-method"]');
    ok(t === d.method.text, `${t.slice(0, 200)} vs ${d.method.text.slice(0, 200)}`);
    ok(!(await page.$('[data-testid="node-method"] textarea, [data-testid="node-method"] input')), "nothing to edit");
    await page.close();
  });

  await test(`${name}: wires, closures, loops, mounts`, async () => {
    const page = await openDesign(d);
    await explore(page);
    await sub(page, "Wires");
    const w = await cells(page, "wires");
    if (d.wire) {
      ok(w.some((r) => r.includes(d.wire.from) && r.includes(d.wire.to) && r.includes(d.wire.kind) && r.some((c) => c.includes(d.wire.label))), `wire ${JSON.stringify(d.wire)} in ${w.length} rows`);
    }
    await sub(page, "Closures and loops");
    const c = await cells(page, "closures");
    if (d.closure) {
      ok(c.some((r) => r.includes(d.closure.requirement) && r.includes(d.closure.achieved) && r.includes(d.closure.sense) && r.includes(d.closure.by)), `closure ${JSON.stringify(d.closure)} in ${c.length} rows`);
    } else ok(c.length === 0 && (await page.textContent('[data-testid="closures"]')).includes("No closure"), "no closures, said so");
    const l = await cells(page, "loops");
    ok(l.length === d.loops.length, `${l.length} loops, expected ${d.loops.length}`);
    for (const lp of d.loops) ok(l.some((r) => r.includes(lp.id) && r.some((x) => lp.settles.every((s) => x.includes(s)))), `loop ${lp.id}`);
    await sub(page, "Groups and releases");
    const m = await cells(page, "mounts");
    ok(m.length === d.mounts, `${m.length} mounts, expected ${d.mounts}`);
    await page.close();
  });

  await test(`${name}: a case and its lines, as the case states them`, async () => {
    const page = await openDesign(d);
    await explore(page);
    await sub(page, "Cases");
    const c0 = d.cases[0];
    await page.selectOption('[data-testid="see-case"]', c0.id);
    const lines = await cells(page, "case-lines");
    ok(lines.length === c0.lines, `${lines.length} lines, expected ${c0.lines}`);
    const r = lines.find((x) => x[0] === String(d.line.ord));
    ok(r && r.includes(d.line.key) && r.includes(d.line.node) && (d.line.value === "" || r.includes(d.line.value)), `line ${JSON.stringify(d.line)}: ${r}`);
    await page.close();
  });

  await test(`${name}: search by name or key finds exactly what the database holds`, async () => {
    const page = await openDesign(d);
    await explore(page);
    await page.fill('[data-testid="see-search"]', d.search.term);
    await page.waitForSelector('[data-testid="see-hits"]');
    const hits = (await cells(page, "see-hits")).map((r) => r[0]);
    const want = d.search.ids.slice(0, hits.length);
    ok(await page.textContent('[data-testid="see-count"]').then((t) => t.includes(String(d.search.ids.length))), `count says ${d.search.ids.length}`);
    ok(want.every((i) => hits.includes(i)) && hits.length === Math.min(d.search.ids.length, hits.length), `hits ${hits.slice(0, 5)} vs ${want.slice(0, 5)}`);
    await page.fill('[data-testid="see-search"]', "zz-no-such-node-zz");
    ok((await page.textContent('[data-testid="see-count"]')).includes("0"), "nothing found says so");
    await page.close();
  });

  await test(`${name}: a node page is reachable by link, before and after the design is opened`, async () => {
    const page = await openDesign(d, `#node=${d.node.id}`);
    await page.waitForSelector('[data-testid="node-view"]');
    ok((await page.textContent('[data-testid="node-view"]')).includes(d.node.label), "opened on the link");
    ok(await page.getAttribute('[data-tab="Node"]', "aria-selected") === "true", "the Node workspace is shown");
    await page.evaluate((id) => { location.hash = `node=${id}`; }, d.method.id);
    await page.waitForFunction((id) => document.querySelector('[data-testid="node-view"]')?.textContent.includes(id), d.method.id);
    await page.evaluate(() => { location.hash = "node=no_such_node_xyz"; });
    await page.waitForSelector('[data-testid="node-missing"]');
    ok((await page.textContent('[data-testid="node-missing"]')).includes("no_such_node_xyz"), "a missing node is named");
    await page.close();
  });
}

await test("the tour of See is shown once to a newcomer and points at the search", async () => {
  const fresh = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const page = await fresh.newPage();
  await page.goto(E.designs[0].appUrl || url);
  await page.evaluate(() => window.tnShell.ready);
  if (!E.designs[0].appUrl) await page.setInputFiles('input[data-testid="open-file"]', E.designs[0].path);
  await page.waitForSelector('[data-testid="design-header"]');
  // The app page can open two tours at once (my-work key, then the drive
  // opener); close the one on top first.
  while (await page.$('[data-testid="tour-close"]')) await page.locator('[data-testid="tour-close"]').last().click();
  await page.click('[data-tab="Explore"]');
  await page.waitForSelector('[data-testid="tour"][data-tour="see"]');
  ok((await page.textContent('[data-testid="tour"]')).includes("Search"), "it speaks of search");
  await page.click('[data-testid="tour-close"]');
  await fresh.close();
});

await test("nothing failed and nothing was fetched from outside", async () => {
  ok(!errors.length, errors.join("; "));
  ok(!outside.length, outside.join(", "));
});

await browser.close();
console.log(`see: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
