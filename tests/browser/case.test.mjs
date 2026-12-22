// case.test.mjs -- 3.0 C5, the Case and Catalogue screens (docs/PLAN_3_0.md §5 C5), in Chromium, from file://:
//   - Case: one case end to end (the owner's answer: the full chain) -- its lines, the design loop's choice and the catalogue's
//     products of its class, the budgets (as tests/system_expect.py gives them), the closures and the health (as tools/health.py
//     gives them), and the scenarios that fly it (its own, then those whose product fits its class); without the runs each value
//     that needs one says so by name; a part opens its sheet on Catalogue, Run opens Explore and Visualise opens Visualise;
//   - Catalogue: every part, component, product and vendor datasheet has a sheet (the owner's answer: both, kept apart), each value
//     as its record states it and "not stated" where it states none, what uses each part, and a synthetic part opens with a warning
//     (the owner's answer); Previous and Next walk each list;
//   - no page error and nothing fetched from outside.
// Every expected value is read by tests/test_pages.py from the design with sqlite and from the repository's tools; never from the page.
//
//   node tests/browser/case.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { path, evidence, case, title, lines: { total, stated, req, reqStated }, cls, productsTotal, products: [id], selected,
//                families: [id], scenario, budgets: [{ id, verdict }], closures: [{ id, verdict, answer }], adcs, groups: { g: health },
//                scenarios: { own: [id], fits: [id] }, catalogue: { parts: [rec], components: [rec], products: [rec], datasheets: [rec] },
//                uses: { pn: { components: [id], products: [{ id, slot }] } } }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// a value as a record states it, as a person reads JSON: a number as JavaScript writes it, a list joined, nothing "not stated"
const shown = (v) => (v === null || v === undefined || v === "" ? "not stated" : Array.isArray(v) ? (v.length ? v.map((x) => (x && typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ") : "not stated")
  : typeof v === "object" ? JSON.stringify(v) : String(v));

const errors = [], outside = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "mywork", "mywork-key", "screen-case", "screen-catalogue", "screen-visualise", "node", "see"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

async function open(screen) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
  await page.goto(pathToFileURL(pagePath).href);
  await page.evaluate(() => window.tnShell.ready);
  await page.setInputFiles('input[data-testid="open-file"]', E.path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 60000 });
  await page.click(`[data-testid="rail-${screen}"]`);
  await page.waitForSelector(`[data-testid="screen-${screen}"]`);
  return page;
}
async function openCase(evidence) {
  const page = await open("case");
  await page.selectOption('[data-testid="case-pick"]', E.case);
  if (evidence) {
    await page.setInputFiles('input[data-testid="case-evidence-file"]', E.evidence);
    await page.waitForSelector('[data-testid="case-selected"]');
  }
  return page;
}
const attrs = (page, sel, a) => page.$$eval(sel, (es, a) => es.map((e) => (Array.isArray(a) ? a.map((x) => e.getAttribute(x)) : e.getAttribute(a))), a);

await test("Case, without the runs: the lines, the products of its class, the scenarios; each value a run gives says so by name", async () => {
  const page = await openCase(false);
  for (const s of ["lines", "product", "budgets", "closures", "health", "scenarios"]) ok(await page.$(`[data-testid="case-step-${s}"]`), `step ${s} is drawn`);
  ok((await page.textContent('[data-testid="case-title"]')).includes(E.title), "the case's title");
  const t = await page.textContent('[data-testid="case-lines-count"]');
  const L = E.lines;
  ok(t.includes(`${L.total} lines, ${L.stated} stated and ${L.total - L.stated} not stated`) && t.includes(`Of the ${L.req} requirements, ${L.reqStated} are stated and ${L.req - L.reqStated} are not`), t);
  ok(same(await attrs(page, '[data-testid="case-line"]', "data-key"), E.lineKeys), "every line, in the case's order");
  ok((await page.textContent('[data-testid="case-products-count"]')).includes(`${E.products.length} of the catalogue's ${E.productsTotal} products fit the case's class, ${E.cls}`), "the products of its class");
  ok(same(await attrs(page, '[data-testid="case-product"]', "data-id"), E.products), "the products listed are those of its class");
  ok(!(await page.$('[data-testid="case-selected"]')), "no choice is shown without the runs");
  ok((await page.textContent('[data-testid="case-step-product"]')).includes("evidence not in the opened design"), "the choice says why it is not shown");
  ok((await page.textContent('[data-testid="case-budget-mass-value"]')).includes("evidence not in the opened design"), "a budget's value says so by name");
  const sc = await attrs(page, '[data-testid="case-scenario"]', ["data-id", "data-own"]);
  ok(same(sc.filter(([, o]) => o === "1").map(([i]) => i), E.scenarios.own), `its own scenarios: ${sc.filter(([, o]) => o === "1").length} of ${E.scenarios.own.length}`);
  ok(same(sc.filter(([, o]) => o === "0").map(([i]) => i), E.scenarios.fits), `the scenarios that fit it: ${sc.filter(([, o]) => o === "0").length} of ${E.scenarios.fits.length}`);
  ok((await page.textContent('[data-testid="case-scenarios-count"]')).includes(`${E.scenarios.own.length} scenarios are made for ${E.case}; ${E.scenarios.fits.length} more fit it`), "the count of scenarios");
  await page.close();
});

await test("Case, with the runs: the design loop's choice, the budgets, the closures and the health as the tools give them", async () => {
  const page = await openCase(true);
  ok((await page.textContent('[data-testid="case-selected"]')).startsWith(E.selected), `the family chosen is ${E.selected}`);
  ok(same(await attrs(page, '[data-testid="case-family"]', "data-family"), E.families), "every family the design loop weighed");
  await page.selectOption('[data-testid="case-budget-scenario"]', E.scenario);
  for (const b of E.budgets) {
    const w = (await page.textContent(`[data-testid="case-budget-${b.id}-verdict"]`)).trim();
    ok(w === b.verdict, `budget ${b.id}: ${w}, system_expect gives ${b.verdict}`);
  }
  ok((await page.$$('[data-testid="case-budget"]')).length === E.budgets.length, "every budget line, no more");
  const cl = await attrs(page, '[data-testid="case-closure"]', ["data-id", "data-verdict", "data-answer"]);
  ok(cl.length === E.closures.length, `${cl.length} closures, tools/health.py gives ${E.closures.length}`);
  const byId = Object.fromEntries(cl.map(([i, v, a]) => [i, [v, a]]));
  for (const c of E.closures) ok(same(byId[c.id], [c.verdict, c.answer]), `closure ${c.id}: ${JSON.stringify(byId[c.id])}, tools/health.py gives ${c.verdict}, ${c.answer}`);
  ok((await page.getAttribute('[data-testid="case-health-adcs"]', "data-health")) === E.adcs, `the ADCS is ${E.adcs}`);
  const gs = Object.fromEntries(await attrs(page, '[data-testid="case-health-group"]', ["data-group", "data-health"]));
  ok(same(gs, E.groups), `each group's health: ${JSON.stringify(gs)}`);
  await page.close();
});

await test("Case: a part opens its sheet on Catalogue; Run opens Explore, Visualise opens Visualise", async () => {
  const page = await openCase(false);
  const pn = await page.textContent('[data-testid="case-part"]');
  await page.click('[data-testid="case-part"]');
  await page.waitForSelector(`[data-testid="cat-sheet"][data-kind="parts"][data-id="${pn.trim()}"]`);
  ok((await page.getAttribute('[data-testid="rail-catalogue"]', "aria-selected")) === "true", "the Catalogue screen is shown");
  await page.click('[data-testid="rail-case"]');
  await page.waitForSelector('[data-testid="case-run"]');
  await page.click('[data-testid="case-visualise"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="rail-visualise"]').getAttribute("aria-selected") === "true");
  await page.click('[data-testid="rail-case"]');
  await page.waitForSelector('[data-testid="case-run"]');
  await page.click('[data-testid="case-run"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="rail-explore"]').getAttribute("aria-selected") === "true");
  await page.close();
});

const TAB = { parts: "Parts", components: "Components", products: "Products", datasheets: "Vendor datasheets" };
await test("Catalogue: every record has a sheet with its values as stated; Previous and Next walk each list; synthetic parts warn", async () => {
  const page = await open("catalogue");
  const C = E.catalogue;
  const synth = C.parts.filter((p) => String(p.status).toLowerCase() === "synthetic").length;
  ok((await page.textContent('[data-testid="cat-counts"]')).includes(`${C.parts.length} parts (${synth} synthetic, for tests only), ${C.components.length} components, ${C.products.length} products, and ${C.datasheets.length} vendor datasheets`), "the counts");
  for (const kind of ["parts", "components", "products", "datasheets"]) {
    await page.click(`[data-testid="cat-tabs"] [data-tab="${TAB[kind]} (${C[kind].length})"]`);
    const ids = await attrs(page, `[data-testid="cat-row-${kind}"]`, "data-id");
    ok(same(ids, C[kind].map((r) => r._id)), `${kind}: the list is every record, in order`);
    await page.click(`[data-testid="cat-row-${kind}"]`);
    for (const rec of C[kind]) {
      await page.waitForSelector(`[data-testid="cat-sheet"][data-kind="${kind}"][data-id="${rec._id}"]`);
      ok((await page.textContent('[data-testid="cat-pn"]')).trim() === rec._id, `${rec._id}: its sheet`);
      if (kind === "parts") {
        for (const [k, v] of Object.entries(rec.nominal || {})) ok((await page.textContent(`[data-testid="cat-nominal-${k}"]`)) === shown(v), `${rec._id} ${k}`);
        for (const [k, v] of Object.entries(rec.interface || {})) ok((await page.textContent(`[data-testid="cat-interface-${k}"]`)) === shown(v), `${rec._id} interface ${k}`);
        ok((await page.$$('[data-testid^="cat-dispersion-"]')).length === Object.keys(rec.dispersion || {}).length, `${rec._id}: every dispersion`);
        ok((await page.textContent('[data-testid="cat-families"]')) === shown(rec.families), `${rec._id}: its families`);
        const warn = await page.$('[data-testid="cat-synthetic"]');
        ok(!!warn === (String(rec.status).toLowerCase() === "synthetic"), `${rec._id}: the warning is shown only for a synthetic part`);
        if (warn) ok((await warn.textContent()).includes("Synthetic part, for tests only."), `${rec._id}: the warning's words`);
        const u = E.uses[rec._id];
        const used = await page.textContent('[data-testid="cat-used-by"]');
        for (const c of u.components) ok(await page.$(`[data-testid="cat-used-by"] [data-testid="cat-link-components-${c}"]`), `${rec._id} is used by component ${c}`);
        for (const p of u.products) ok(used.includes(`${p.id} (slot ${p.slot})`), `${rec._id} fills ${p.slot} of ${p.id}`);
        if (!u.products.length) ok(used.includes("none fills a slot with it"), `${rec._id}: no product`);
      } else if (kind === "components") {
        for (const p of rec.parts || []) ok(await page.$(`[data-testid="cat-parts"] [data-testid^="cat-link-parts-${p}"], [data-testid="cat-parts"] [data-testid="cat-missing-${p}"]`), `${rec._id} names part ${p}`);
      } else if (kind === "products") {
        ok((await page.textContent('[data-testid="cat-family"]')) === shown(rec.family), `${rec._id}: its family`);
        for (const f of rec.fill || []) ok(await page.$(`[data-testid="cat-slot-${f.slot}"]`), `${rec._id}: slot ${f.slot}`);
      } else {
        ok((await page.textContent('[data-testid="cat-verification"]')) === shown(rec.verification), `${rec._id}: how it was verified`);
        ok((await page.textContent('[data-testid="cat-source-url"]')) === shown(rec.source_url), `${rec._id}: where it was read`);
        for (const [k, v] of Object.entries(rec.datasheet || {})) ok((await page.textContent(`[data-testid="cat-datasheet-${k}"]`)) === shown(v), `${rec._id} ${k}: ${shown(v)}`);
      }
      await page.click('[data-testid="cat-next"]');
    }
    await page.waitForSelector(`[data-testid="cat-sheet"][data-kind="${kind}"][data-id="${C[kind][0]._id}"]`);   // Next wraps to the first
    await page.click('[data-testid="cat-back"]');
  }
  await page.close();
});

await test("no page error and nothing fetched from outside", async () => {
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  ok(!outside.length, `fetched from outside: ${outside.join(", ")}`);
});

await browser.close();
console.log(`case: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
