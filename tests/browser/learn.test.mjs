// learn.test.mjs -- 3.0 C4, the Learn screen (docs/PLAN_3_0.md §5 C4), in Chromium, from file://:
//   - the gap count (the owner's answer): the nodes with no explanation written, and the Learn rows not written, in all and per
//     chapter;
//   - every node renders: each chapter lists exactly its group's nodes, and Next walks every node of the design, each with its
//     four parts (Learn, Algorithm, Validate, Simulate) and its own count of rows not written;
//   - Learn: the relation and its sources in IEEE style; a relation written in LaTeX is typeset by the vendored KaTeX, offline;
//   - Algorithm: the Rust and MATLAB beside the pseudocode are what the repository's translator (pcode_cli.mjs) writes for it;
//   - Validate: every node with test vectors shows how many pass, as the tool's own run of the interpreter and the flight
//     algorithms' vectors file (fsw/tests/pcode_vectors.txt) say;
//   - Simulate: the scenarios that use a node directly (the owner's answer), as read from the design's scenarios;
//   - a gap's "propose it" opens the Edit screen; no page error and nothing fetched from outside.
// Every expected value is read by tests/test_pages.py with sqlite, tomllib and the repository's tools; never from the page's code.
//
//   node tests/browser/learn.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { path, latexPath, latexNode, latex, nodes: [ids], unexplained, gaps, perNode, chapters: { g: { ids, unexplained, gaps } },
//                nodeGaps: { id: n }, relation: { node, expression, refs: [text] }, refsMulti: { node, text } | null,
//                generated: [{ node, chapter, rust: { path: text }, matlab: { path: text } }], vectors: [{ node, chapter, pass, total }],
//                scenarios: [{ node, chapter, ids }] }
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
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const fmt = (n) => Number(n).toLocaleString("en-GB");

const errors = [], outside = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "mywork", "mywork-key", "screen-learn", "screen-edit", "node", "see"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

async function openLearn(path = E.path) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url())) outside.push(r.url()); });
  await page.goto(pathToFileURL(pagePath).href);
  await page.evaluate(() => window.tnShell.ready);
  await page.setInputFiles('input[data-testid="open-file"]', path);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 60000 });
  await page.click('[data-testid="rail-learn"]');
  await page.waitForSelector('[data-testid="learn-gaps"]');
  return page;
}
async function openNode(page, chapter, node) {
  await page.selectOption('[data-testid="learn-chapter-pick"]', chapter);
  await page.click(`[data-testid="learn-toc-node"]:text-is("${node}")`);
  await page.waitForSelector(`[data-testid="learn-node"][data-node="${node}"]`);
}

await test("the gap count: the nodes with no explanation written, the Learn rows not written, in all and per chapter", async () => {
  const page = await openLearn();
  const t = await page.textContent('[data-testid="learn-gaps"]');
  ok(t.includes(`${fmt(E.unexplained)} of ${fmt(E.nodes.length)} nodes have no explanation written yet`), t);
  ok(t.includes(`${fmt(E.gaps)} of ${fmt(E.nodes.length * E.perNode)} Learn rows are not written (${E.perNode} a node)`), t);
  for (const [g, c] of Object.entries(E.chapters)) {
    await page.selectOption('[data-testid="learn-chapter-pick"]', g);
    const s = await page.textContent('[data-testid="learn-chapter-gaps"]');
    ok(s.includes(`Chapter ${g}: ${fmt(c.ids.length)} node`) && s.includes(`${fmt(c.unexplained)} with no explanation written yet; ${fmt(c.gaps)} Learn rows not written`), `${g}: ${s}`);
  }
  await page.close();
});

await test("every node renders: each chapter lists its group's nodes, and Next walks all of them, each in four parts", async () => {
  const page = await openLearn();
  let first = null;
  for (const [g, c] of Object.entries(E.chapters)) {
    await page.selectOption('[data-testid="learn-chapter-pick"]', g);
    const ids = await page.$$eval('[data-testid="learn-toc-node"]', (bs) => bs.map((b) => b.textContent.trim()));
    ok(ids.length === c.ids.length && same(ids, c.ids), `chapter ${g} lists ${ids.length} nodes, its group has ${c.ids.length}`);
    if (first === null) first = [g, ids[0]];
  }
  await openNode(page, first[0], first[1]);
  const walk = await page.evaluate(() => {
    const seen = [], gaps = {}, missing = [];
    for (;;) {
      const s = document.querySelector('[data-testid="learn-node"]');
      const id = s.dataset.node;
      seen.push(id);
      gaps[id] = Number(s.querySelector('[data-testid="learn-node-gaps"]').textContent.split(" of ")[0]);
      for (const p of ["learn", "algorithm", "validate", "simulate"]) if (!s.querySelector(`[data-testid="learn-part-${p}"]`)) missing.push(`${id}: ${p}`);
      const b = document.querySelector('[data-testid="learn-next"]');
      if (b.disabled) break;
      b.click();
    }
    return { seen, gaps, missing };
  });
  ok(walk.seen.length === E.nodes.length && new Set(walk.seen).size === E.nodes.length && same(walk.seen, E.nodes), `walked ${walk.seen.length} (${new Set(walk.seen).size} distinct) of ${E.nodes.length}`);
  ok(!walk.missing.length, `parts missing: ${walk.missing.slice(0, 10).join(", ")}`);
  const wrong = Object.entries(E.nodeGaps).filter(([id, n]) => walk.gaps[id] !== n);
  ok(!wrong.length, `rows not written differ: ${wrong.slice(0, 10).map(([id, n]) => `${id} ${walk.gaps[id]} (expected ${n})`).join(", ")}`);
  ok(!errors.length, `page errors while walking: ${errors.slice(0, 5).join("; ")}`);
  await page.close();
});

await test("Learn: the relation and its sources cited in IEEE style; each unwritten row is a gap you can propose", async () => {
  const page = await openLearn();
  const R = E.relation;
  await openNode(page, R.chapter, R.node);
  ok((await page.textContent('[data-testid="learn-expression"]')).trim() === R.expression, "the relation differs");
  const refs = await page.$$eval('[data-testid="learn-sources"] li', (ls) => ls.map((l) => l.textContent.trim()));
  ok(same(refs, R.refs) && refs.length === R.refs.length, `references: ${JSON.stringify(refs)}, expected ${JSON.stringify(R.refs)}`);
  const gaps = await page.$$eval('[data-testid="learn-node"] [data-testid="learn-gap"]', (gs) => gs.length);
  ok(gaps === E.nodeGaps[R.node], `${gaps} gaps shown, ${E.nodeGaps[R.node]} rows not written`);
  if (E.refsMulti) {
    await openNode(page, E.refsMulti.chapter, E.refsMulti.node);
    const t = await page.$$eval('[data-testid="learn-sources"] li', (ls) => ls.map((l) => l.textContent.trim()));
    ok(t.includes(E.refsMulti.text), `${E.refsMulti.node}: ${JSON.stringify(t)} has no ${E.refsMulti.text}`);
  }
  await page.close();
});

await test("Learn: a relation written in LaTeX is typeset by the vendored KaTeX, with nothing fetched", async () => {
  const before = outside.length;
  const page = await openLearn(E.latexPath);
  await openNode(page, E.latexChapter, E.latexNode);
  const k = await page.$eval('[data-testid="learn-latex"]', (el) => ({ html: !!el.querySelector(".katex-html"), tex: (el.querySelector("annotation") || {}).textContent || "" }));
  ok(k.html, "no KaTeX output in the typeset relation");
  ok(k.tex === E.latex, `the typeset relation says ${JSON.stringify(k.tex)}, not ${JSON.stringify(E.latex)}`);
  const font = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check("16px KaTeX_Main"); });
  ok(font, "KaTeX's own font is not loaded");
  ok(outside.length === before, `fetched from outside: ${outside.slice(before).join(", ")}`);
  await page.close();
});

await test("Algorithm: the Rust and MATLAB beside the pseudocode are what the repository's translator writes", async () => {
  const page = await openLearn();
  for (const g of E.generated) {
    await openNode(page, g.chapter, g.node);
    ok(await page.$('[data-testid="learn-pseudocode"]'), `${g.node}: no pseudocode`);
    for (const [tab, lang, testid] of [["C", null, "learn-gen-c"], ["Rust", g.rust, "learn-gen-rust"], ["MATLAB", g.matlab, "learn-gen-matlab"]]) {
      await page.click(`[data-testid="learn-generated"] [data-tab="${tab}"]`);
      const files = await page.$$eval(`[data-testid="${testid}"] > div`, (ds) => ds.map((d) => [d.querySelector("p").textContent, d.querySelector(".tn-code").textContent]));
      ok(files.length > 0, `${g.node}: no ${tab}`);
      if (lang) for (const [p, t] of files) ok(lang[p] === t, `${g.node}: the page's ${tab} ${p} is not the translator's (${(lang[p] || "none").length} characters against ${t.length})`);
      else ok(files.some(([, t]) => t.includes(g.fn)), `${g.node}: the C has no ${g.fn}`);
    }
  }
  await page.close();
});

await test("Validate: every node with test vectors shows how many pass, as the tools find", async () => {
  const page = await openLearn();
  for (const v of E.vectors) {
    await openNode(page, v.chapter, v.node);
    const t = await page.textContent('[data-testid="learn-validate-count"]');
    ok(t.startsWith(`${v.pass} of ${v.total} test vector`), `${v.node}: ${t}, expected ${v.pass} of ${v.total}`);
    const rows = await page.$$eval('[data-testid="learn-vectors"] tbody tr', (rs) => rs.length);
    ok(rows === v.total, `${v.node}: ${rows} rows`);
  }
  await page.close();
});

await test("Simulate: the scenarios that use a node directly; Run and Visualise open those screens", async () => {
  const page = await openLearn();
  for (const s of E.scenarios) {
    await openNode(page, s.chapter, s.node);
    if (!s.ids.length) { ok(await page.$('[data-testid="learn-no-scenario"]'), `${s.node}: scenarios listed, none expected`); continue; }
    const ids = await page.$$eval('[data-testid="learn-scenarios"] tbody tr td:first-child', (ts) => ts.map((t) => t.textContent.trim()));
    ok(same(ids, s.ids) && ids.length === s.ids.length, `${s.node}: ${ids.length} scenarios, expected ${s.ids.length}: ${JSON.stringify(ids.filter((x) => !s.ids.includes(x)))} more, ${JSON.stringify(s.ids.filter((x) => !ids.includes(x)))} missing`);
  }
  const withSome = E.scenarios.find((s) => s.ids.length);
  await openNode(page, withSome.chapter, withSome.node);
  await page.click('[data-testid="learn-scenarios"] tbody tr button:text-is("Visualise")');
  await page.waitForSelector('[data-testid="screen"][data-screen="visualise"]');
  await page.close();
});

await test("a gap's \"propose it\" opens the Edit screen; no page error and nothing fetched from outside", async () => {
  const page = await openLearn();
  await openNode(page, E.relation.chapter, E.relation.node);
  await page.click('[data-testid="learn-propose"] >> nth=0');
  await page.waitForSelector('[data-testid="screen"][data-screen="edit"]');
  await page.close();
  ok(!errors.length, `page errors: ${errors.slice(0, 5).join("; ")}`);
  ok(!outside.length, `fetched from outside: ${outside.slice(0, 5).join(", ")}`);
});

await browser.close();
console.log(`learn: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
