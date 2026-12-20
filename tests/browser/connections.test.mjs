// connections.test.mjs -- 3.0 C3, Connections (docs/PLAN_3_0.md §5 C3), in Chromium, from file://:
//   - the group N2: one row and column per group, each cell the number of wires, and the total the design's wire count;
//     each cell coloured by the worst health of the nodes its wires feed, in the case shown (the owner's answer for C3);
//   - the node N2 of a group: every node of the group (the owner's answer), each cell its wires, and the wires in and out;
//   - the node graph: 3 levels each way when it opens (the owner's answer), 1 when asked, with its closures and loops;
//   - the impact overlay: a value typed on the screen (the owner's answer) moves exactly the nodes and closures tools/health.py
//     finds moved when the same value is written into a copy of the design, and each is marked on the N2s and the graph.
// Every expected value is read by tests/test_pages.py with sqlite and from tools/health.py's JSON; never from the page's code.
//
//   node tests/browser/connections.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { path, evidence (the runs, tools/evidence_files.py's bundle), groups, total, inside, cells: {"a>b": n}, colourCase, colours: {"a>b": health}, group: { id, nodes, inside,
//                comeIn, goOut, cells }, graph: { node, levels: {3: {up: [[ids]], down}, 1: {...}}, closures3: [ids], loops3: [ids] },
//                edit: { case, node, field, value, nodes: [ids], closures: [ids], cells: ["a>b"] } }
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
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

const errors = [], outside = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "mywork", "mywork-key", "screen-connections", "node", "see"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

async function openConnections() {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
  await page.goto(pathToFileURL(pagePath).href);
  await page.evaluate(() => window.tnShell.ready);
  await page.setInputFiles('input[data-testid="open-file"]', E.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 60000 });
  await page.click('[data-testid="rail-connections"]');
  await page.waitForSelector('[data-testid="conn-n2"]');
  return page;
}
/** A grid's cells as { "row>col": { n, health, moved } }, read from the table: the row's button and the column's head. */
const grid = (page, testid) => page.$eval(`[data-testid="${testid}"]`, (t) => {
  const cols = [...t.querySelectorAll("thead th")].slice(1).map((th) => th.textContent.trim());
  const out = { rows: [], cols, cells: {} };
  for (const tr of t.querySelectorAll("tbody tr")) {
    const row = tr.querySelector("th button").textContent.trim();
    out.rows.push(row);
    [...tr.querySelectorAll("td")].forEach((td, i) => { if (td.dataset.n) out.cells[`${row}>${cols[i]}`] = { n: Number(td.dataset.n), health: td.dataset.health, moved: td.dataset.moved === "1" }; });
  }
  return out;
});

await test("the group N2: a row and a column per group, each cell its wires, the total the design's wire count", async () => {
  const page = await openConnections();
  const g = await grid(page, "conn-n2");
  ok(g.rows.length === E.groups && g.cols.length === E.groups, `${g.rows.length}×${g.cols.length}, not ${E.groups}×${E.groups}`);
  const got = Object.fromEntries(Object.entries(g.cells).map(([k, c]) => [k, c.n]));
  ok(JSON.stringify(Object.entries(got).sort()) === JSON.stringify(Object.entries(E.cells).sort()), `cells: ${JSON.stringify(got)}`);
  const sum = Object.values(got).reduce((a, b) => a + b, 0);
  ok(sum === E.total, `the cells add to ${sum}, the design has ${E.total} wires`);
  const t = await page.textContent('[data-testid="conn-n2-total"]');
  ok(t.includes(`${E.total} wires in all: ${E.inside} inside a group, ${E.total - E.inside} between groups`), t);
  await page.close();
});

await test("each cell is coloured by the worst health of the nodes its wires feed, in the case shown", async () => {
  const page = await openConnections();
  // the runs that judge the case, opened where the person opens them (Explore, Health), as tools/health.py reads them
  await page.click('[data-testid="rail-explore"]');
  await page.click('[data-tab="Health"]');
  await page.setInputFiles('input[data-testid="health-evidence-file"]', E.evidence);
  await page.waitForFunction(() => /Run evidence loaded/.test(document.querySelector('[data-testid="health"]').textContent));
  await page.click('[data-testid="rail-connections"]');
  await page.waitForSelector('[data-testid="conn-n2"]');
  ok(await page.inputValue('[data-testid="conn-case"]') === E.colourCase, `the case shown: ${await page.inputValue('[data-testid="conn-case"]')}`);
  const g = await grid(page, "conn-n2");
  for (const [k, hth] of Object.entries(E.colours)) ok(g.cells[k] && g.cells[k].health === hth, `${k}: ${g.cells[k] && g.cells[k].health}, health.py's nodes say ${hth}`);
  const legend = await page.textContent('[data-testid="conn-legend"]');
  for (const w of ["fails", "refused", "blocked", "open", "unproven", "tight", "closes"]) ok(legend.includes(w), `the legend names ${w}`);
  await page.close();
});

await test("the node N2 of a group: every node of it, each cell its wires, the wires in and out of the group", async () => {
  const page = await openConnections();
  await page.click(`[data-testid="conn-group-${E.group.id}"]`);
  await page.waitForSelector('[data-testid="conn-node-n2"]');
  const g = await grid(page, "conn-node-n2");
  ok(same(g.rows, E.group.nodes) && same(g.cols, E.group.nodes), `${g.rows.length} rows, ${E.group.nodes.length} nodes in ${E.group.id}`);
  const got = Object.fromEntries(Object.entries(g.cells).map(([k, c]) => [k, c.n]));
  ok(JSON.stringify(Object.entries(got).sort()) === JSON.stringify(Object.entries(E.group.cells).sort()), `cells: ${JSON.stringify(got)}`);
  const t = await page.textContent('[data-testid="conn-node-n2-total"]');
  ok(t.includes(`${E.group.nodes.length} nodes; ${E.group.inside} wires inside ${E.group.id}, ${E.group.comeIn} come in from other groups, ${E.group.goOut} go out to them`), t);
  await page.close();
});

await test("the node graph: 3 levels upstream and downstream when it opens, 1 when asked, with the closures and loops among them", async () => {
  const page = await openConnections();
  const G = E.graph;
  await page.click(`[data-testid="conn-group-${G.group}"]`);
  await page.waitForSelector('[data-testid="conn-node-n2"]');
  await page.click(`[data-testid="conn-node-n2"] tbody th button:text-is("${G.node}")`);
  await page.waitForSelector('[data-testid="conn-graph"]');
  ok(await page.inputValue('[data-testid="conn-depth"]') === "3", "it opens on 3 levels");
  for (const d of ["3", "1"]) {
    if (d === "1") { await page.selectOption('[data-testid="conn-depth"]', "1"); await page.waitForFunction(() => document.querySelector('[data-testid="conn-graph-count"]').textContent.includes("within 1 wire")); }
    const want = G.levels[d];
    const cols = await page.$$eval('[data-testid="conn-graph"] .tn-graph-col', (ts) => ts.map((t) => t.textContent));
    const want_cols = [...want.up.map((_, i) => `${i + 1} up`).reverse(), "this node", ...want.down.map((_, i) => `${i + 1} down`)];
    ok(JSON.stringify(cols) === JSON.stringify(want_cols), `${d}: columns ${cols.join(", ")}`);
    const ids = await page.$$eval('[data-testid="conn-graph"] .tn-graph-node', (gs) => gs.map((g) => g.getAttribute("data-node")));
    ok(same(ids, [G.node, ...want.up.flat(), ...want.down.flat()]), `${d}: ${ids.length} boxes, ${1 + want.up.flat().length + want.down.flat().length} nodes within ${d}`);
    const t = await page.textContent('[data-testid="conn-graph-count"]');
    ok(t.includes(`${want.up.flat().length} node(s) upstream and ${want.down.flat().length} downstream within ${d} wire(s)`), t);
  }
  await page.selectOption('[data-testid="conn-depth"]', "3");
  await page.waitForFunction(() => document.querySelector('[data-testid="conn-graph-count"]').textContent.includes("within 3 wire"));
  const col0 = (testid) => page.$$eval(`[data-testid="${testid}"] tbody tr`, (rs) => rs.map((r) => r.querySelector("td").textContent.trim()).filter((x) => !/^No /.test(x)));
  ok(same(await col0("conn-graph-closures"), G.closures3), `closures: ${(await col0("conn-graph-closures")).join(", ")}`);
  ok(same(await col0("conn-graph-loops"), G.loops3), `loops: ${(await col0("conn-graph-loops")).join(", ")}`);
  await page.close();
});

await test("a test value moves the nodes and closures health.py finds moved on a copy of the design, each marked on the N2s and the graph", async () => {
  const page = await openConnections();
  const X = E.edit;
  await page.selectOption('[data-testid="conn-case"]', X.case);
  await page.fill('[data-testid="conn-edit-node"]', X.node);
  await page.locator('[data-testid="conn-edit-node"]').blur();
  await page.waitForSelector('[data-testid="conn-edit-field"]');
  await page.selectOption('[data-testid="conn-edit-field"]', X.field);
  await page.fill('[data-testid="conn-edit-value"]', X.value);
  await page.click('[data-testid="conn-edit-go"]');
  await page.waitForSelector('[data-testid="conn-impact-nodes"]');
  const col0 = (testid) => page.$$eval(`[data-testid="${testid}"] tbody tr`, (rs) => rs.map((r) => r.querySelector("td").textContent.trim()).filter((x) => !/^No /.test(x)));
  const nodes = await col0("conn-impact-nodes"), closures = await col0("conn-impact-closures");
  ok(same(nodes, X.nodes), `nodes moved: ${nodes.join(", ")}; health.py: ${X.nodes.join(", ")}`);
  ok(same(closures, X.closures), `closures moved: ${closures.join(", ")}; health.py: ${X.closures.join(", ")}`);
  ok(X.nodes.length && X.closures.length, "the test value moves something");
  const g = await grid(page, "conn-n2");
  const marked = Object.entries(g.cells).filter(([, c]) => c.moved).map(([k]) => k);
  ok(same(marked, X.cells), `marked cells: ${marked.join(", ")}; the wires into what moves: ${X.cells.join(", ")}`);
  // the graph opens on the node typed into; every node moved within its 3 levels is marked
  await page.waitForSelector('[data-testid="conn-graph"]');
  const graphMoved = await page.$$eval('[data-testid="conn-graph"] .tn-graph-node.moved', (gs) => gs.map((g) => g.getAttribute("data-node")));
  ok(same(graphMoved, X.graphMoved), `marked on the graph: ${graphMoved.join(", ")}; want ${X.graphMoved.join(", ")}`);
  const marks = await page.$$eval('[data-testid="conn-graph-closures"] tbody tr', (rs) => rs.filter((r) => /moves/.test(r.textContent)).map((r) => r.querySelector("td").textContent.trim()));
  ok(same(marks, X.closures.filter((c) => X.graphClosures.includes(c))), `closures marked on the graph: ${marks.join(", ")}`);
  await page.click('[data-testid="conn-edit-clear"]');
  const g2 = await grid(page, "conn-n2");
  ok(!Object.values(g2.cells).some((c) => c.moved), "cleared, nothing is marked");
  await page.close();
});

await test("nothing failed and nothing was fetched from outside", async () => {
  ok(!errors.length, errors.join("; "));
  ok(!outside.length, outside.join(", "));
});

await browser.close();
console.log(`connections: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
