// flight.test.mjs -- Explore -> Flight build (S8.9 in docs/S8_INVENTORY.md), in Chromium:
// (a) from file://, the Flight build view says by name that it needs the installed app, and offers no build;
// (b) served by the installed app on the regression design, it builds the flight software to try (into the app's store), then seals the
//     posix image, and shows its identity (build id, algorithms hash, files) and its checks, each compared with what this test reads
//     from disk or from `flight_build.py gen` run by the test, never with the page's own code;
// (c) with no key open it asks for one; with the example group's Test Owner key (opened in My work) the page signs the image in the
//     browser, the app checks it against the drive's registry and records it (the library, `tndb verify-image`, agrees);
// (d) a key the drive does not register (Test Stranger) is refused by name, and nothing more is recorded.
//
//   node tests/browser/flight.test.mjs PAGE.html EXPECT.json
// EXPECT.json: { regression: {path}, app: {url, store}, algorithms, owner: {key, passphrase, name}, stranger: {key, passphrase, name}, tndb, groups: [files] }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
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
const norm = (s) => s.replace(/\s+/g, " ").trim();
const errors = [], outside = [];

const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
ctx.setDefaultTimeout(60000);
await ctx.addInitScript(() => {
  try { for (const k of ["shell-start", "shell-open", "see", "health", "run", "flight", "mywork", "mywork-key"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ }
});

async function openFlight(url, { designFile, key } = {}) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = url.startsWith("file:") ? "file:" : url.split("/").slice(0, 3).join("/");
  page.on("request", (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(origin)) outside.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  if (designFile) await page.setInputFiles('input[data-testid="open-file"]', designFile);
  await page.waitForSelector('[data-testid="design-header"]', { timeout: 30000 });
  if (key) {
    await page.click('[data-tab="My work"]');
    await page.setInputFiles('input[data-testid="open-key"]', key.key);
    await page.fill('[data-testid="key-passphrase"]', key.passphrase);
    await page.click('[data-testid="key-unlock"]');
    await page.waitForSelector('[data-testid="who"]');
  }
  await page.click('[data-tab="Explore"]');
  await page.waitForSelector('[data-testid="see"]');
  await page.click('[data-tab="Flight build"]');
  await page.waitForSelector('[data-testid="flight"]');
  return page;
}

const imagesDir = path.join(E.app.store, "flight", "images");
const sealed = () => (existsSync(imagesDir) ? readdirSync(imagesDir).filter((n) => n.endsWith(".tnfsw")) : []);
const rowsOf = (page, testid) => page.$$eval(`[data-testid="${testid}"] tbody tr`, (rs) => rs.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/\s+/g, " ").trim())));
const verify = () => spawnSync(E.tndb, ["verify-image", path.join(imagesDir, sealed()[0]), ...E.groups.flatMap((g) => ["--group", g])], { encoding: "utf8" });

await test("(a) from file://, the Flight build view says it needs the installed app, by name, and offers no build", async () => {
  const page = await openFlight(pathToFileURL(pagePath).href, { designFile: E.regression.path });
  const t = norm(await page.textContent('[data-testid="flight-needs-app"]'));
  ok(/installed app/i.test(t) && /TRI-NETRA/.test(t), `names the installed app: ${t}`);
  ok((await page.$('[data-testid="flight-build"]')) === null, "no build can be started");
  ok((await page.$('[data-testid="flight-seal"]')) === null, "no seal can be made");
  await page.close();
});

let page = null;
await test("(b) the installed app builds the flight software to try, in its store, and shows the result and its checks", async () => {
  ok(sealed().length === 0, "no image is sealed yet");
  page = await openFlight(E.app.url + "/", { key: E.owner });
  ok((await page.$('[data-testid="flight-needs-app"]')) === null, "the installed app does not say it is needed");
  await page.waitForSelector('[data-testid="flight-images"]');
  ok(/No image is sealed yet/.test(await page.textContent('[data-testid="flight-images"]')), "no image listed yet");
  await page.selectOption('[data-testid="flight-target"]', "posix");
  await page.click('[data-testid="flight-build"]');
  await page.waitForSelector('[data-testid="flight-progress"] .tn-banner');
  await page.waitForSelector('[data-testid="flight-build-result"]', { timeout: 300000 });
  ok((await page.textContent('[data-testid="flight-algorithms"]')).trim() === E.algorithms, "the algorithms hash is the one gen gives for this design");
  ok(/alg [0-9a-f]{16}/.test(await page.textContent('[data-testid="flight-build-id"]')), "the build id names the algorithms");
  const checks = await rowsOf(page, "flight-checks");
  ok(checks.length >= 4, `the checks: ${JSON.stringify(checks)}`);
  ok(checks.every((r) => r[1] === "passed"), `every check passed: ${JSON.stringify(checks)}`);
  ok(Number(await page.textContent('[data-testid="flight-generated"]')) === E.generatedCount, "the generated files are the ones gen writes");
  ok(sealed().length === 0, "building to try seals nothing");
});

await test("(b) the seal keeps the image, and its identity and checks are shown", async () => {
  await page.click('[data-testid="flight-seal"]');
  await page.waitForSelector('[data-testid="flight-image-detail"] [data-testid="flight-image-build-id"]', { timeout: 300000 });
  ok(sealed().length === 1, `one image in the store: ${sealed()}`);
  ok((await page.textContent('[data-testid="flight-image-algorithms"]')).trim() === E.algorithms, "the image's algorithms hash");
  ok((await page.textContent('[data-testid="flight-image-build-id"]')).includes(`alg ${E.algorithms}`), "the image's build id");
  const files = (await rowsOf(page, "flight-image-files")).map((r) => r[0]);
  ok(files.some((f) => f.startsWith("fsw/alg/src/")) && files.includes("fsw/build/libadcs_fsw.a") && files.some((f) => f.startsWith("blob/")), `files: ${files.slice(0, 6)}`);
  const checks = await rowsOf(page, "flight-image-checks");
  ok(checks.length >= 4 && checks.every((r) => r[1] === "passed"), `checks: ${JSON.stringify(checks)}`);
  const listed = await rowsOf(page, "flight-images");
  ok(listed.length === 1 && listed[0][0] === "posix" && /not signed/.test(listed[0][listed[0].length - 1]), `the image is listed, unsigned: ${JSON.stringify(listed)}`);
  ok(/Not signed/.test(await page.textContent('[data-testid="flight-signatures"]')), "unsigned is said");
});

await test("(c) the page signs the image with the opened key; the app checks and records it; the library agrees", async () => {
  ok(verify().status !== 0, "an unsigned image does not verify");
  ok(await page.inputValue('[data-testid="flight-sign-role"]') === "subsystem engineer", "the role defaults to the registered one");
  await page.click('[data-testid="flight-sign"]');
  await page.waitForSelector('[data-testid="flight-signatures"] tbody tr', { timeout: 60000 });
  const sig = (await rowsOf(page, "flight-signatures"))[0];
  ok(sig[0] === E.owner.name && sig[1] === "subsystem engineer" && /holds/.test(sig[4]), `signed by the owner: ${JSON.stringify(sig)}`);
  const v = verify();
  ok(v.status === 0 && v.stdout.includes(E.owner.name), `tndb verify-image: ${v.stdout}${v.stderr}`);
  const listed = await rowsOf(page, "flight-images");
  ok(new RegExp(`signed by ${E.owner.name}`).test(listed[0][listed[0].length - 1]), `listed as signed: ${JSON.stringify(listed)}`);
  await page.close();
});

await test("with no key open, the view asks for one by name and signs nothing", async () => {
  const p = await openFlight(E.app.url + "/");
  await p.waitForSelector('[data-testid="flight-images"] tbody tr');
  await p.click('[data-testid="flight-images"] tbody tr');
  await p.waitForSelector('[data-testid="flight-need-key"]');
  ok(/Open your key/.test(await p.textContent('[data-testid="flight-need-key"]')), "asks for the key");
  ok((await p.$('[data-testid="flight-sign"]')) === null, "no signing without a key");
  await p.close();
});

await test("(d) a key the drive does not register is refused by name, and nothing more is recorded", async () => {
  const p = await openFlight(E.app.url + "/", { key: E.stranger });
  await p.waitForSelector('[data-testid="flight-images"] tbody tr');
  await p.click('[data-testid="flight-images"] tbody tr');
  await p.waitForSelector('[data-testid="flight-sign-role"]');
  await p.fill('[data-testid="flight-sign-role"]', "node engineer");
  await p.click('[data-testid="flight-sign"]');
  await p.waitForSelector('[data-testid="flight-sign-refused"]');
  const t = norm(await p.textContent('[data-testid="flight-sign-refused"]'));
  ok(t.includes(`${E.stranger.name} is not registered`), `refused by name: ${t}`);
  const v = verify();
  ok(v.status === 0 && !v.stdout.includes(E.stranger.name) && v.stdout.trim().split("\n").length === 1, `still one signature: ${v.stdout}`);
  await p.close();
});

await test("no request left the page or the app, and the page raised no error", async () => {
  ok(outside.length === 0, `requests outside: ${outside}`);
  ok(errors.length === 0, `page errors: ${errors}`);
});

await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
