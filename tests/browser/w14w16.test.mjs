// w14w16.test.mjs -- what a person asks of others, and what goes wrong (S8.15b in docs/S8_INVENTORY.md; docs/OPERATING_2_0.md section 4,
// My work and Programme; section 11, W14 and W16), in Chromium, on drives prepared by tests/test_pages.py (RecoverBrowser), driven with
// test keys:
//   W14        a request for the developer, with its example, written into the node it holds up; refused without its example; every
//              request on the drive listed; the node's page says what it waits for
//   My work    the contract requests addressed to you: one to answer (asked of a contract your group owns), one you asked, one to
//              acknowledge (a contract a node you write reads has changed)
//   W16        someone is away: their deputy writes and signs their node, in their role; a node saved by downloading: the file in the
//              engineer's Downloads, named, and the subsystem engineer's view naming the node unchanged since its last signature; the
//              drive cannot be reached: a save says so by name, nothing is lost, and the save goes through once it is back; a released
//              design is wrong: the last good one released again from design/archive/ under a new version, saying why (installed:
//              the flight images built; a page: refused by name, the flight build being the installed application's)
//   Programme  mission health per case (each KPI as the health map gives it), per customer, gates, risks, the organisation; what the
//              drive does not hold yet named as absent
// With EXPECT.installed every test runs in the installed app (tests/browser/app_drive.mjs). What was written is taken out into
// EXPECT.out/<scenario>/ for tests/test_pages.py to hold to the repository's own checks; this file judges only what the screens say.
//
//   node tests/browser/w14w16.test.mjs PAGE.html EXPECT.json
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { appDrive } from "./app_drive.mjs";

const [pagePath, expectPath] = process.argv.slice(2);
const E = JSON.parse(readFileSync(expectPath, "utf8"));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let passed = 0, failed = 0, lastPage = null;
const opened = [];
async function test(name, fn) {
  if (process.env.W14W16_ONLY && !name.includes(process.env.W14W16_ONLY)) return;
  try { await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("did not finish in 600 s")), 600000))]); passed++; console.log(`PASS ${E.installed ? "[installed] " : ""}${name}`); }
  catch (e) {
    failed++; console.log(`FAIL ${E.installed ? "[installed] " : ""}${name}: ${e.stack || e}`);
    if (process.env.W14W16_DEBUG && lastPage) console.log((await lastPage.evaluate(() => document.querySelector('[data-testid="workspace"]')?.innerText || document.body.innerText).catch(() => "")).slice(-3000), "ERRORS:", JSON.stringify(errors));
  }
  finally { for (const p of opened.splice(0)) await p.close().catch(() => {}); }
}
function ok(c, msg) { if (!c) throw new Error(msg); }
const errors = [], outside = [];
const url = pathToFileURL(pagePath).href;
const ctxA = await browser.newContext({ viewport: { width: 1400, height: 1100 }, acceptDownloads: true });
ctxA.setDefaultTimeout(Number(process.env.W14W16_TIMEOUT || 90000));
await ctxA.addInitScript(() => { try { for (const k of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork", "system", "system-edit", "node-edit", "data-in", "contract", "seal", "integrate", "release", "programme"]) localStorage.setItem(`trinetra.tour.${k}`, "seen"); } catch (e) { /* none */ } });

function walk(dir, base = dir, out = {}) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, base, out); else out[path.relative(base, p).split(path.sep).join("/")] = readFileSync(p).toString("base64");
  }
  return out;
}

// The drive as a picked folder offers it, writable; window.__drive.away = true makes every handle of it fail, as a drive that cannot be
// reached does (the network, Drive for desktop, a disk taken away).
const putDrive = (page, name, files) => page.evaluate(([name, files]) => {
  const err = (n, kind) => { const e = new Error(`${n}: not found`); e.name = kind || "NotFoundError"; return e; };
  const gone = () => { if (window.__drive && window.__drive.away) { const e = new Error("the drive cannot be reached (test)"); e.name = "NotReadableError"; throw e; } };
  const dir = (nm) => ({ kind: "directory", name: nm, kids: new Map(),
    async *entries() { gone(); for (const [k, v] of [...this.kids.entries()]) yield [k, v]; },
    async getDirectoryHandle(n, { create = false } = {}) {
      gone();
      let k = this.kids.get(n);
      if (!k && create) { k = dir(n); this.kids.set(n, k); }
      if (!k || k.kind !== "directory") throw err(n);
      return k;
    },
    async getFileHandle(n, { create = false } = {}) {
      gone();
      let k = this.kids.get(n);
      if (!k && create) { k = file(n, new Uint8Array(0)); this.kids.set(n, k); }
      if (!k || k.kind !== "file") throw err(n);
      return k;
    },
    async removeEntry(n) { gone(); this.kids.delete(n); } });
  const file = (nm, bytes) => ({ kind: "file", name: nm, bytes, mtime: Date.now(),
    async getFile() { gone(); const f = this; return { name: nm, size: f.bytes.length, lastModified: f.mtime, async arrayBuffer() { return f.bytes.slice().buffer; }, async text() { return new TextDecoder().decode(f.bytes); } }; },
    async createWritable() {
      gone();
      const parts = [], f = this;
      return {
        async write(d) { parts.push(typeof d === "string" ? new TextEncoder().encode(d) : new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d)); },
        async close() {
          gone();
          const len = parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(len);
          let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
          f.bytes = out; f.mtime = Math.max(Date.now(), f.mtime + 1);
        },
        async abort() { parts.length = 0; },
      };
    } });
  const top = dir(name);
  top.away = false;
  for (const [rel, b64] of Object.entries(files)) {
    let d = top;
    const parts = rel.split("/");
    for (const p of parts.slice(0, -1)) { if (!d.kids.has(p)) d.kids.set(p, dir(p)); d = d.kids.get(p); }
    d.kids.set(parts.at(-1), file(parts.at(-1), Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  }
  window.__drive = top;
  const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  window.__dump = () => { const out = {}; const walkIt = (d, p) => { for (const [k, v] of d.kids) { if (v.kind === "directory") walkIt(v, p + k + "/"); else out[p + k] = b64(v.bytes); } }; walkIt(top, ""); return out; };
}, [name, files]);

const A = E.installed ? appDrive(E) : null;
async function openPage(files, who) {
  const page = await ctxA.newPage();
  lastPage = page;
  opened.push(page);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (!/^(data:|blob:|file:)/.test(r.url()) && !(A && r.url().startsWith(E.app.url))) outside.push(r.url()); });
  if (A) {
    await A.open(page, A.put(files));
    if (who) await unlock(page, who);
    return page;
  }
  await page.goto(url);
  await page.evaluate(() => window.tnShell.ready);
  await putDrive(page, "the-drive", files);
  await page.evaluate(() => window.tnShell.openDrive(window.__drive));
  await page.waitForSelector('[data-testid="design-header"]');
  if (who) await unlock(page, who);
  return page;
}
async function unlock(page, who) {
  await page.click('[data-tab="My work"]');
  await page.setInputFiles('input[data-testid="open-key"]', who.key);
  await page.fill('[data-testid="key-passphrase"]', who.passphrase);
  await page.click('[data-testid="key-unlock"]');
  await page.waitForSelector('[data-testid="who"]');
}
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, " ").trim();
const dumpOf = (page) => (A ? A.dump(A.dir(page)) : page.evaluate(() => window.__dump()));
async function save(page, scenario) {
  const files = await dumpOf(page);
  const dir = path.join(E.out, scenario);
  for (const [rel, b64] of Object.entries(files)) { const p = path.join(dir, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, Buffer.from(b64, "base64")); }
}
let STATE = {};
const kept = async (page) => { STATE = await dumpOf(page); return STATE; };
const goSystem = async (page) => { await page.click('[data-tab="System"]'); await page.waitForSelector('[data-testid="sys-group"]'); };
const goMyWork = async (page) => { await page.click('[data-tab="My work"]'); await page.waitForSelector('[data-testid="mywork-next"]'); };
const goProgramme = async (page) => { await page.click('[data-tab="Programme"]'); await page.waitForSelector('[data-testid="programme"]'); };
const goNode = async (page, id) => { await page.evaluate((id) => { window.location.hash = `#node=${encodeURIComponent(id)}`; }, id); await page.waitForSelector('[data-testid="node-edit"]'); };
const waitText = (page, sel, re) => page.waitForFunction(([sel, src, flags]) => new RegExp(src, flags).test((document.querySelector(sel)?.textContent || "").replace(/\s+/g, " ")), [sel, re.source, re.flags]);
async function editField(page, [tab, id, how, value]) {
  await page.click(`[data-testid="node-steps"] [data-tab="${tab}"]`);
  if (how === "select") await page.selectOption(`[data-testid="${id}"]`, value); else { await page.fill(`[data-testid="${id}"]`, value); await page.press(`[data-testid="${id}"]`, "Tab"); }
  await page.waitForFunction(() => !document.querySelector('[data-testid="node-edit-refused"]'));
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const [OWNER, ENG, SECOND, SYSTEMS, PM] = [E.keys.owner, E.keys.engineer, E.keys.second, E.keys.systems, E.keys.pm];
const CONTRACTS = walk(E.contracts);
const N = E.node;

// ------------------------------------------------------------------ W14: a request for the developer
await test("W14: the node engineer asks the developer for what the code needs, with its example; refused without one; the node says what it waits for", async () => {
  const page = await openPage(CONTRACTS, ENG);
  await goMyWork(page);
  await page.waitForSelector('[data-testid="dev-kind"]');
  await page.selectOption('[data-testid="dev-node"]', `fdir/${N}`);
  await page.selectOption('[data-testid="dev-kind"]', E.dev.kind);
  await page.fill('[data-testid="dev-what"]', E.dev.what);
  await waitText(page, '[data-testid="dev-impact"]', /Give its example/);
  ok(await page.isDisabled('[data-testid="dev-apply"]'), "a request without its example is not written");
  await page.fill('[data-testid="dev-example"]', E.dev.example);
  await waitText(page, '[data-testid="dev-impact"]', new RegExp(`Writes the request into groups/fdir/nodes/${N}\\.node\\.tndb`));
  ok(!/Stops it/.test(await txt(page, '[data-testid="dev-impact"]')), await txt(page, '[data-testid="dev-impact"]'));
  await page.click('[data-testid="dev-apply"]');
  await page.waitForSelector('[data-testid="dev-done"]');
  await waitText(page, '[data-testid="dev-table"]', new RegExp(`${N}.*${esc(E.dev.kind)}.*${esc(E.dev.what.slice(0, 30))}.*Test Engineer.*asked`));
  await goNode(page, N);
  await waitText(page, '[data-testid="node-waits"]', new RegExp(`${N} waits for the developer\\. ${esc(E.dev.kind)}: ${esc(E.dev.what.slice(0, 30))}`));
  await kept(page);
  await save(page, "w14_asked");
  // the subsystem engineer writes no node: the request is the node engineer's to write; every request is listed for everyone
  const owner = await openPage(STATE, OWNER);
  await goMyWork(owner);
  await owner.waitForSelector('[data-testid="dev-none"]');
  await waitText(owner, '[data-testid="dev-table"]', new RegExp(`${N}.*${esc(E.dev.kind)}`));
});

// ------------------------------------------------------------------ My work: the contract requests addressed to you
await test("My work: the contract requests addressed to you: asked of a contract you own, asked by you, and to acknowledge after it changed", async () => {
  const eng = await openPage(CONTRACTS, ENG);
  await goNode(eng, E.reader);
  await eng.click('[data-testid="node-edit-open"]');
  await eng.waitForSelector('[data-testid="contract-ask-node"]');
  await eng.selectOption('[data-testid="contract-ask-node"]', N);
  await eng.fill('[data-testid="contract-ask-text"]', E.ask);
  await eng.click('[data-testid="contract-ask"]');
  await waitText(eng, '[data-testid="node-contracts"]', new RegExp(`Asked: ${N}`));
  await eng.click('[data-testid="node-close"]');
  await eng.waitForSelector('[data-testid="node-edit-open"]');
  await kept(eng);
  const owner = await openPage(STATE, OWNER);
  await goMyWork(owner);
  await waitText(owner, '[data-testid="mywork-contracts"]', new RegExp(`to answer${N}.*${E.reader}.*Test Engineer.*${esc(E.ask.slice(0, 30))}.*Answer Test Engineer's request on ${E.reader}`));
  const eng2 = await openPage(STATE, ENG);
  await goMyWork(eng2);
  await waitText(eng2, '[data-testid="mywork-contracts"]', new RegExp(`asked by you${N}.*Asked of fdir's subsystem engineer, Test Owner`));
  // the owner changes the contract (W4): the reader's engineer is asked to acknowledge it, in My work
  const owner2 = await openPage(STATE, OWNER);
  await goSystem(owner2);
  await owner2.waitForSelector('[data-testid="contract-impact"]');
  await owner2.selectOption('[data-testid="contract-node"]', N);
  await owner2.selectOption('[data-testid="contract-output"]', E.contract.output);
  await owner2.fill('[data-testid="contract-lower"]', E.contract.lower);
  await owner2.fill('[data-testid="contract-upper"]', E.contract.upper);
  await owner2.fill('[data-testid="contract-reason-lower"]', "A ratio is not below nothing.");
  await owner2.fill('[data-testid="contract-reason-upper"]', "A ratio of one is the whole band.");
  await owner2.fill('[data-testid="contract-why"]', E.contract.why);
  await owner2.click('[data-testid="contract-apply"]');
  await waitText(owner2, '[data-testid="system-done"]', /is at version 2/);
  await kept(owner2);
  const eng3 = await openPage(STATE, ENG);
  await goMyWork(eng3);
  await waitText(eng3, '[data-testid="mywork-contracts"]', new RegExp(`to acknowledge${N}\\.${E.contract.output} \\(version 2\\).*${E.reader}.*Test Owner.*Acknowledge the contract of ${N}\\.${E.contract.output} \\(version 2\\) on ${E.reader}`));
  await save(eng3, "contracts");
});

// ------------------------------------------------------------------ W16: someone is away, their deputy signs
await test("W16: someone is away: their deputy writes their node and signs it, in their role; the signature says so and holds", async () => {
  const page = await openPage(CONTRACTS, SECOND);
  await goNode(page, N);
  await waitText(page, '[data-testid="node-deputy"]', new RegExp(`Test Engineer writes ${N}, and is away: Test Second, Test Engineer's deputy in fdir`));
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
  for (const f of E.fills) await editField(page, f);
  await page.waitForFunction(() => /every check passes/.test(document.querySelector('[data-testid="node-problems"]').textContent));
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  await page.fill('[data-testid="node-sign-statement"]', E.statement);
  await page.click('[data-testid="node-sign"]');
  await waitText(page, '[data-testid="node-signature-table"]', /Test Second \(deputy of Test Engineer\)node engineer.*holds/);
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await kept(page);
  await save(page, "w16_deputy");
});

// ------------------------------------------------------------------ W16: a node saved by downloading, left in Downloads
await test("W16: a node saved by downloading: one file in Downloads, named, with the change; the subsystem engineer sees it unchanged since its signature", async () => {
  const page = await openPage(STATE, ENG);
  await goNode(page, N);
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
  await editField(page, E.change);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="node-download"]')]);
  ok(dl.suggestedFilename() === `${N}.node.tndb`, dl.suggestedFilename());
  mkdirSync(path.join(E.out, "w16_downloads"), { recursive: true });
  await dl.saveAs(path.join(E.out, "w16_downloads", dl.suggestedFilename()));
  await waitText(page, '[data-testid="node-downloaded"]', new RegExp(`Saved by downloading: ${N}\\.node\\.tndb\\..*in your Downloads folder, named ${N}\\.node\\.tndb, and not on the drive.*groups/fdir/nodes/${N}\\.node\\.tndb`));
  await page.click('[data-testid="node-close"]');      // the changes stay in this browser; the drive's file is as it was signed
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await save(page, "w16_drive");
  const owner = await openPage(STATE, OWNER);
  await goSystem(owner);
  await waitText(owner, '[data-testid="sys-unchanged"]', new RegExp(`${N}Test Engineerunchanged since signedunchanged since its last signature \\(Test Second.*Downloads folder, named ${N}\\.node\\.tndb`));
});

// ------------------------------------------------------------------ W16: the drive cannot be reached
await test("W16: the drive cannot be reached: the save says so by name with what to do, nothing is lost, and it goes through once the drive is back", async () => {
  const page = await openPage(STATE, ENG);
  await goNode(page, N);
  await page.click('[data-testid="node-edit-open"]');
  await page.waitForSelector('[data-testid="node-save"]');
  await editField(page, E.change);
  const where = A ? A.dir(page) : null;
  if (A) renameSync(where, `${where}.away`); else await page.evaluate(() => { window.__drive.away = true; });
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-drive-unreachable"]');
  const t = await txt(page, '[data-testid="node-drive-unreachable"]');
  ok(new RegExp(`The drive cannot be reached: ${A ? `the drive ${esc(where)}` : "the drive folder the-drive"} does not answer`).test(t), t);
  ok(/Nothing is lost, only delayed/.test(t) && /save again/.test(t), t);
  ok(/change\(s\) not saved yet, kept in this browser/.test(await txt(page, '[data-testid="node-status"]')), await txt(page, '[data-testid="node-status"]'));
  if (A) renameSync(`${where}.away`, where); else await page.evaluate(() => { window.__drive.away = false; });
  await page.click('[data-testid="node-save"]');
  await page.waitForSelector('[data-testid="node-done"]');
  await page.click('[data-testid="node-close"]');
  await page.waitForSelector('[data-testid="node-edit-open"]');
  await save(page, "w16_unreachable");
});

// ------------------------------------------------------------------ W16: a released design is wrong, the last good one released again
await test("W16: a released design is wrong: the system engineer releases the last good one again from design/archive/, under a new version, saying why", async () => {
  const page = await openPage(walk(E.released), SYSTEMS);
  await page.click('[data-tab="System"]');
  await page.waitForSelector('[data-testid="rerelease-from"]');
  await waitText(page, '[data-testid="released-table"]', new RegExp(`${esc(E.again.current)} \\(the one released last\\).*${esc(E.again.from)} \\(archived\\)`));
  await page.selectOption('[data-testid="rerelease-from"]', E.again.from);
  await page.fill('[data-testid="rerelease-version"]', E.again.version);
  await waitText(page, '[data-testid="rerelease-impact"]', /Say why/);
  await page.fill('[data-testid="rerelease-why"]', E.again.why);
  await waitText(page, '[data-testid="rerelease-impact"]', new RegExp(`Design ${esc(E.again.current)}, released last, is the one taken back`));
  ok(new RegExp(`Design ${esc(E.again.from)} \\(signature holds: Test Systems \\(system engineer\\).*the same nodes go out again, unchanged`).test(await txt(page, '[data-testid="rerelease-impact"]')), await txt(page, '[data-testid="rerelease-impact"]'));
  if (!A) {
    ok(/flight images are built and checked by the flight build of the installed application/.test(await txt(page, '[data-testid="rerelease-impact"]')), await txt(page, '[data-testid="rerelease-impact"]'));
    ok(await page.isDisabled('[data-testid="rerelease-apply"]'), "a page does not release");
    return;
  }
  ok(!/Stops it/.test(await txt(page, '[data-testid="rerelease-impact"]')), await txt(page, '[data-testid="rerelease-impact"]'));
  await page.click('[data-testid="rerelease-apply"]');
  await page.waitForSelector('[data-testid="system-done"]', { timeout: 900000 });
  ok(new RegExp(`Design ${esc(E.again.from)} is released again as ${esc(E.again.version)}`).test(await txt(page, '[data-testid="system-done"]')), await txt(page, '[data-testid="system-done"]'));
  await waitText(page, '[data-testid="released-table"]', new RegExp(`${esc(E.again.version)} \\(the one released last\\), released again from design ${esc(E.again.from)}.*signature holds`));
  await save(page, "w16_rereleased");
});

// ------------------------------------------------------------------ Programme: mission health, customers, gates, risks, the organisation
await test("Programme: mission health per case as the health map gives it, per customer, gates, risks and the organisation; what the drive does not hold, named", async () => {
  const page = await openPage(walk(E.released), PM);
  await goProgramme(page);
  await page.waitForSelector('[data-testid="programme-health"]');
  const hl = await txt(page, '[data-testid="programme-health"]');
  for (const [cs, kpi, answer] of E.programme.closures) ok(new RegExp(`${esc(cs)}${esc(kpi)}${esc(answer)}`).test(hl), `${cs} ${kpi} ${answer}: ${hl.slice(0, 1500)}`);
  ok(new RegExp(`The design released last is ${esc(E.again.current)}`).test(hl), hl.slice(0, 400));
  ok(/absent Cost and price against target: the design holds no cost or price target/.test(hl), hl.slice(-400));
  ok(new RegExp(`absent The customer: ${E.programme.cases.join(", ")} names? no customer \\(no meta\\.customer line in the case\\)`).test(await txt(page, '[data-testid="programme-customers"]')), await txt(page, '[data-testid="programme-customers"]'));
  const g = await txt(page, '[data-testid="programme-gates"]');
  ok(/No gate is decided on this drive yet/.test(g) && /absent The order lifecycle \(enquiry → quote → PO → built → calibrated → OILS → HILS → certificate → delivery\)/.test(g), g);
  const r = await txt(page, '[data-testid="programme-risks"]');
  ok(/The programme has decided on no risk yet/.test(r) && /absent The risk register/.test(r), r);
  for (const [node, status] of E.programme.beliefs) ok(new RegExp(`${esc(node)} .*${esc(status)}`).test(r), `${node} ${status}: ${r.slice(0, 800)}`);
  const o = await txt(page, '[data-testid="programme-org"]');
  for (const [name, gid, role] of E.programme.people) ok(new RegExp(`${esc(name)}${esc(gid)}${esc(role)}`).test(o), `${name} ${gid} ${role}: ${o.slice(0, 800)}`);
  ok(/absent The programme file/.test(o), o.slice(-300));
});

await ctxA.close();
await browser.close();
const bad = outside.filter(Boolean);
if (errors.length || bad.length) { failed++; console.log(`FAIL page errors / outside requests: ${JSON.stringify([...errors, ...bad].slice(0, 5))}`); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
