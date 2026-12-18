// variation.test.mjs -- Explore -> Variations (S8.7 in docs/S8_INVENTORY.md; decision D4): a variation of a case, its run, and its impact
// on the closures, the KPIs and the budgets against the design, in Chromium:
// (a) from file:// on the regression design with its evidence: a variation of ais_3u is made (req.pavg, req.ake and a flight parameter);
//     a key that is none of a case row, a stated node or a run setting is refused by name and not taken; the closures that move, with
//     their answer and range before and after, are those tools/health.py answers differently on a copy of the design with the variation
//     written in; the budget lines that move are those tests/system_expect.py gives on that copy; each change says where it acts (the
//     setting: the run only); saved, the variation is a .tncase (checked afterwards by the Python side); flying says it needs the app;
// (b) served by the installed app (a TEMPORARY store): the saved file opened again, flown with the Rust flight software beside its base
//     (same seed, same duration): the KPI table is each metric of the two runs' manifests on disk; both runs are tagged with the
//     variation (variation.json names its id, the file's SHA-256, its role, the base run), its setting is in the variation run's
//     overrides, its case rows judge it (the req.pavg it flies), and the flight software's configuration differs from the base's;
// (c) a flight parameter changed and flown in soft OILS when QEMU and the firmware are here (both runs on the emulated OBC; the budget's
//     CPU line reads the two runs); when they are not, the refusal names what is missing and nothing flies.
//
//   node tests/browser/variation.test.mjs PAGE.html EXPECT.json
// The budget tables' columns: line, group, label, value before, value after, limit before, limit after, verdict before, verdict after.
// EXPECT.json: { path, evidence, fingerprint, base, scenario, lines, closures: {moved: [{id, before:{answer,verdict}, after:{...}}], all},
//                budgets: {moved: [{id, after}]}, save, app: {url, store} | null, oils: {ready, missing?} }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, existsSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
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
const norm = (s) => String(s).replace(/\s+/g, " ").trim();
const errors = [], outside = [];
const RANGE = { whole: "closes for the whole range", part: "closes for part of the range", fails: "fails for all of it", blocked: "blocked" };

const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "run", "variation"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

async function openVariations(url, designFile) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = url.startsWith("file:") ? "file:" : url.split("/").slice(0, 3).join("/");
  page.on("request", (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(origin)) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  if (designFile) await page.setInputFiles('input[data-testid="open-file"]', designFile);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  await page.click('[data-tab="Explore"]');
  await page.waitForSelector('[data-testid="see"]');
  await page.click('[data-tab="Variations"]');
  await page.waitForSelector('[data-testid="variation"]');
  return page;
}
const rowsOf = (page, id) => page.$$eval(`[data-testid="${id}"] tbody tr`, (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/\s+/g, " ").trim())));

async function addLine(page, ln) {
  await page.fill('[data-testid="var-key"]', ln.key);
  await page.fill('[data-testid="var-value"]', ln.value || "");
  await page.fill('[data-testid="var-lo"]', ln.lo || "");
  await page.fill('[data-testid="var-hi"]', ln.hi || "");
  await page.click('[data-testid="var-add"]');
}

let saved = null;

await test("(a) from file://: a variation made, a bad key refused by name, its impact on the closures and budgets as health.py and system_expect.py give it, saved", async () => {
  const page = await openVariations(pathToFileURL(pagePath).href, E.path);
  await page.setInputFiles('input[data-testid="var-evidence-file"]', E.evidence);
  await page.waitForFunction(() => /Evidence loaded/.test(document.querySelector('[data-testid="variation"]').textContent));
  await page.fill('[data-testid="var-id"]', E.id);
  await page.selectOption('[data-testid="var-base"]', E.base);
  await page.selectOption('[data-testid="var-scenario"]', E.scenario);
  await page.fill('[data-testid="var-label"]', "a tighter power and knowledge");
  // refused by name, and not taken
  await addLine(page, { key: "no_such_key", value: "1" });
  const t = norm(await page.textContent('[data-testid="var-refused"]'));
  ok(/no_such_key/.test(t) && /not a row of the case ais_3u/.test(t) && /run setting/.test(t), `refused by name: ${t}`);
  ok((await rowsOf(page, "var-lines")).length === 0, "the refused line is not taken");
  for (const ln of E.lines) await addLine(page, ln);
  const lines = await rowsOf(page, "var-lines");
  ok(lines.length === E.lines.length, `${lines.length} lines taken, ${E.lines.length} given: ${JSON.stringify(lines)}`);
  ok(norm(await page.textContent('[data-testid="var-refused"]')) === "", "nothing refused now");
  // where each change acts
  const acts = Object.fromEntries((await rowsOf(page, "var-acts")).map((r) => [r[0], r[2]]));
  ok(/the run only/.test(acts["fsw.bdot_gain_scale"]), `the setting acts on the run only: ${acts["fsw.bdot_gain_scale"]}`);
  ok(/closures/.test(acts["req.pavg"]) && /budgets/.test(acts["req.pavg"]) && /run/.test(acts["req.pavg"]), `a case row: ${acts["req.pavg"]}`);
  // the closures that move, as tools/health.py answers them on the design with the variation in
  await page.waitForSelector('[data-testid="var-closures"]');
  const cl = await rowsOf(page, "var-closures");
  const shown = new Map(cl.map((r) => [r[0], r]));
  ok(shown.size === E.closures.moved.length, `${shown.size} closures shown as moving, health.py moves ${E.closures.moved.length}: ${[...shown.keys()]}`);
  for (const c of E.closures.moved) {
    const r = shown.get(c.id);
    ok(r, `${c.id} moves`);
    ok(r[2].includes(c.before.answer) && r[2].includes(RANGE[c.before.verdict]), `${c.id} before: ${r[2]} vs ${c.before.answer} ${RANGE[c.before.verdict]}`);
    ok(r[3].includes(c.after.answer) && r[3].includes(RANGE[c.after.verdict]), `${c.id} after: ${r[3]} vs ${c.after.answer} ${RANGE[c.after.verdict]}`);
  }
  const count = norm(await page.textContent('[data-testid="var-closures-count"]'));
  ok(count.includes(`${E.closures.moved.length} of ${E.closures.all} closures`), `count: ${count}`);
  // the budget lines that move, as system_expect.py gives them on the design with the variation in
  const bud = new Map((await rowsOf(page, "var-budgets")).map((r) => [r[0], r]));
  ok(bud.size === E.budgets.moved.length, `${bud.size} budget lines move, system_expect moves ${E.budgets.moved.length}: ${[...bud.keys()]}`);
  for (const b of E.budgets.moved) {
    const r = bud.get(b.id);
    ok(r, `${b.id} moves`);
    ok(r[7] === b.before.verdict && r[8] === b.after.verdict, `${b.id}: ${r[7]} -> ${r[8]}; want ${b.before.verdict} -> ${b.after.verdict}`);
  }
  // flying needs the installed app, by name; nothing to fly here
  const na = norm(await page.textContent('[data-testid="var-needs-app"]'));
  ok(/installed app/.test(na) && /TRI-NETRA/.test(na) && /soft OILS/.test(na), `needs the app: ${na}`);
  ok((await page.$('[data-testid="var-go"]')) === null, "no flight is offered from a page");
  // saved as a .tncase
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="var-save"]')]);
  ok(dl.suggestedFilename() === `${E.id}.tncase`, `saved as ${dl.suggestedFilename()}`);
  copyFileSync(await dl.path(), E.save);
  saved = E.save;
  await page.close();
});

const tagOf = (run) => { const f = path.join(E.app.store, run, "variation.json"); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };
const man = (run) => JSON.parse(readFileSync(path.join(E.app.store, run, "manifest.json"), "utf8"));
const tagged = () => {
  const d = path.join(E.app.store, "app");
  return existsSync(d) ? readdirSync(d).map((n) => `app/${n}`).filter((r) => tagOf(r)) : [];
};

async function flyPair(page, fsw, duration) {
  await page.selectOption('[data-testid="var-fsw"]', fsw);
  await page.fill('[data-testid="var-duration"]', String(duration));
  const before = new Set(tagged());
  await page.click('[data-testid="var-go"]');
  const t0 = Date.now();
  while (Date.now() - t0 < 800000) {
    if (await page.$('[data-testid="var-kpis"]')) break;
    const bad = norm(await page.textContent('[data-testid="var-fly-refused"]'));
    if (bad) throw new Error(`refused: ${bad}`);
    await page.waitForTimeout(250);
  }
  const added = tagged().filter((r) => !before.has(r));
  ok(added.length === 2, `two runs flown and tagged: ${added}`);
  const base = added.find((r) => tagOf(r).role === "base"), vr = added.find((r) => tagOf(r).role === "variation");
  ok(base && vr, `a base and a variation run: ${added.map((r) => tagOf(r).role)}`);
  return { base, vr };
}

async function checkKpis(page, base, vr) {
  const mb = man(base), mv = man(vr);
  const rows = new Map((await rowsOf(page, "var-kpis")).map((r) => [r[0], r]));
  const ids = new Set([...mb.metrics, ...mv.metrics].map((m) => m.id));
  ok(rows.size === ids.size, `${rows.size} KPIs shown, ${ids.size} in the two manifests`);
  const num = (s) => Number(s.replace(/[^0-9eE+.\-]/g, ""));
  const near = (s, v, what) => {
    if (v === null || v === undefined) { ok(s === "—", `${what}: nothing on disk, ${s} on the screen`); return; }
    ok(Math.abs(num(s) - v) <= Math.abs(v) * 2e-3 + 1e-12, `${what}: ${s} on the screen, ${v} on disk`);
  };
  for (const id of ids) {
    const r = rows.get(id), b = mb.metrics.find((m) => m.id === id), v = mv.metrics.find((m) => m.id === id);
    ok(r, `${id} is shown`);
    near(r[2], b && b.value, `${id} base`);
    near(r[3], v && v.value, `${id} variation`);
    const word = (m) => (m && m.pass === 1 ? "pass" : m && m.pass === 0 ? "fail" : "not judged");
    ok(r[6] === word(b) && r[7] === word(v), `${id} verdicts ${r[6]} / ${r[7]}; want ${word(b)} / ${word(v)}`);
  }
}

await test("(b) installed: the saved variation opened and flown beside its base; KPIs equal the manifests; both runs tagged with it", async () => {
  ok(saved, "(a) saved a variation");
  const page = await openVariations(E.app.url + "/");
  ok((await page.$('[data-testid="var-needs-app"]')) === null, "the installed app does not say it is needed");
  await page.setInputFiles('input[data-testid="var-open-file"]', saved);
  await page.waitForFunction((id) => (document.querySelector('[data-testid="var-id"]') || {}).value === id, E.id);
  ok((await rowsOf(page, "var-lines")).length === E.lines.length, "its lines are read back");
  const { base, vr } = await flyPair(page, "rust", 60);
  const sha = createHash("sha256").update(readFileSync(saved)).digest("hex");
  const tb = tagOf(base), tv = tagOf(vr);
  ok(tv.id === E.id && tv.sha256 === sha && tv.base === E.base && tv.base_run === base && tv.made_on_design === E.fingerprint, `the tag names the file: ${JSON.stringify(tv)}`);
  ok(tb.id === E.id && tb.sha256 === sha, "the base run is tagged with it too");
  ok(tv.sets.includes("fsw.bdot_gain_scale=2") && man(vr).inputs.overrides.includes("fsw.bdot_gain_scale=2"), "the flight parameter is flown");
  ok(!man(base).inputs.overrides.some((o) => o.startsWith("fsw.")), "the base flies the design's own flight software parameters");
  ok(tv.fsw_config_fnv && tb.fsw_config_fnv && tv.fsw_config_fnv !== tb.fsw_config_fnv, `the flight software booted with a different configuration: ${tb.fsw_config_fnv} vs ${tv.fsw_config_fnv}`);
  ok(tv.case_changes.map((c) => c.key).sort().join() === E.lines.filter((l) => l.key.startsWith("req.")).map((l) => l.key).sort().join(), "its case rows are flown");
  const pv = man(vr).metrics.find((m) => m.id === "power_mean");
  if (pv) ok(pv.req === 1.5, `the variation is judged on its own req.pavg: ${pv.req}`);
  await checkKpis(page, base, vr);
  const listed = await rowsOf(page, "var-runs");
  ok(listed.some((r) => r.includes(base)) && listed.some((r) => r.includes(vr)), `the variation's runs are listed: ${JSON.stringify(listed)}`);
  await page.close();
});

await test("(c) a flight parameter changed and flown in soft OILS, or refused by name with what is missing", async () => {
  const page = await openVariations(E.app.url + "/");
  await page.fill('[data-testid="var-id"]', "bdot_oils");
  await page.selectOption('[data-testid="var-base"]', E.base);
  await page.selectOption('[data-testid="var-scenario"]', E.scenario);
  await addLine(page, { key: "fsw.bdot_gain_scale", value: "2" });
  if (!E.oils.ready) {
    const before = tagged().length;
    await page.selectOption('[data-testid="var-fsw"]', "qemu");
    await page.fill('[data-testid="var-duration"]', "10");
    await page.click('[data-testid="var-go"]');
    await page.waitForFunction(() => /soft OILS/.test(document.querySelector('[data-testid="var-fly-refused"]').textContent));
    const t = norm(await page.textContent('[data-testid="var-fly-refused"]'));
    ok(/QEMU|firmware/.test(t), `the refusal names what is missing: ${t}`);
    ok(tagged().length === before, "nothing flew");
    console.log("NOTE soft OILS not ready here: refusal checked");
    await page.close();
    return;
  }
  const { base, vr } = await flyPair(page, "qemu", 10);
  const mb = man(base), mv = man(vr);
  ok(mb.oils && mv.oils, "both runs flew on the emulated OBC");
  ok(/QEMU/.test(mv.fsw.impl), `on the emulated OBC: ${mv.fsw.impl}`);
  ok(mv.inputs.overrides.includes("fsw.bdot_gain_scale=2") && tagOf(vr).fsw_config_fnv !== tagOf(base).fsw_config_fnv, "the flight parameter reached the firmware's configuration");
  await checkKpis(page, base, vr);
  await page.click('[data-testid="var-budgets-more"] summary');
  const bud = new Map((await rowsOf(page, "var-budgets-all")).map((r) => [r[0], r]));
  const cpu = bud.get("fsw_cpu_mean");
  ok(cpu, `the flight software's CPU line is shown: ${JSON.stringify([...bud.keys()])}`);
  const pct = (s) => Number(s.replace(/[^0-9eE+.\-]/g, ""));
  ok(Math.abs(pct(cpu[3]) - mb.oils.cpu_load_mean) <= 1e-5 + 1e-3 * mb.oils.cpu_load_mean && Math.abs(pct(cpu[4]) - mv.oils.cpu_load_mean) <= 1e-5 + 1e-3 * mv.oils.cpu_load_mean,
    `CPU load from the two runs: ${cpu[3]} / ${cpu[4]} vs ${mb.oils.cpu_load_mean} / ${mv.oils.cpu_load_mean}`);
  await page.close();
});

await test("the page asked for nothing outside, and raised no error", async () => {
  ok(outside.length === 0, `outside requests: ${outside}`);
  ok(errors.length === 0, `page errors: ${errors}`);
});

await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
