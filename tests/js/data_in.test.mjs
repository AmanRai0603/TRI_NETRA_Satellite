// data_in.test.mjs -- bringing data in (docs/OPERATING_2_0.md section 7) and the ease-of-use logic (section 8), S8.13 in
// docs/S8_INVENTORY.md: design/js/data_in.js and design/js/ease.js, the logic without the screens.
//
//   node tests/js/data_in.test.mjs EXAMPLE_DESIGN.tndb CUSTOMER.csv OUT.tncase REGRESSION_DESIGN.tndb
// tests/test_pages.py (class DataIn) builds the example design, writes the customer CSV from the example drive's own case (a new id and
// title, nothing else changed), and judges OUT.tncase with the repository's own tools (tndb check, tools/design_build.py).
// Every expected value here is worked by hand or comes from the file the test is given, never from the code under test.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const ROOT = new URL("../../", import.meta.url).pathname;
const require = createRequire(import.meta.url);
const SQL = await require(ROOT + "design/vendor/sqljs/sql-wasm.js")({ wasmBinary: readFileSync(ROOT + "design/vendor/sqljs/sql-wasm.wasm") });
const D = await import(ROOT + "design/js/data_in.js");
const E = await import(ROOT + "design/js/ease.js");
const { loadDesign } = await import(ROOT + "design/js/see.js");
const { pcodeCheck, tryIt, STEPS } = await import(ROOT + "design/js/node_model.js");
const { checkBytes } = await import(ROOT + "design/js/tnfile.js");

const [designPath, csvPath, outPath, regressionPath] = process.argv.slice(2);
let passed = 0, failed = 0;
async function t(name, fn) { try { await fn(); passed++; } catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e.message}`); } }
function ok(c, m) { if (!c) throw new Error(m); }
const near = (a, b, rel = 1e-12) => Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b));
function refused(fn, re) {
  try { fn(); } catch (e) { ok(e instanceof D.DataRefused, `not a DataRefused: ${e.stack}`); ok(re.test(e.message), `"${e.message}" does not say ${re}`); return; }
  throw new Error(`not refused (wanted ${re})`);
}
function model(path) {
  const db = new SQL.Database(readFileSync(path));
  const meta = {};
  const st = db.prepare('SELECT "key", "value" FROM meta');
  while (st.step()) { const [k, v] = st.get(); meta[k] = v; }
  st.free();
  return loadDesign(db, meta);
}
const ex = model(designPath);

// ------------------------------------------------------------------ a single number with its unit (section 7, row 5)
await t("a number with its unit is converted to the node's unit", () => {
  const q = D.readQuantity("550 km", { unit: "Metre" });
  ok(q.value === 550000 && q.lo === null && q.hi === null && !q.open, JSON.stringify(q));
  ok(q.written === "km", q.written);
});
await t("a compound unit as people write it: 30 mN m s", () => {
  ok(near(D.readQuantity("30 mN m s", { unit: "NewtonMetreSecond" }).value, 0.03), "0.03 N m s");
  ok(near(D.readQuantity("30 mN m s", { unit: "MillinewtonMetreSecond" }).value, 30), "30 mN m s");
  ok(near(D.readQuantity("30 mN·m·s", { unit: "NewtonMetreSecond" }).value, 0.03), "with middle dots");
});
await t("an angle: 0.01 deg in radians and in degrees", () => {
  ok(near(D.readQuantity("0.01 deg", { unit: "Radian" }).value, 0.01 * Math.PI / 180), "radians");
  ok(near(D.readQuantity("0.01 deg", { unit: "Degree" }).value, 0.01), "degrees");
  ok(near(D.readQuantity("2 arcsec", { unit: "Degree" }).value, 2 / 3600), "arcseconds");
});
await t("units the catalogue writes that the language spells otherwise: kW, d, %, mg/s", () => {
  ok(near(D.readQuantity("1.5 kW", { unit: "Watt" }).value, 1500), "kW");
  ok(near(D.readQuantity("2 d", { unit: "Hour" }).value, 48), "days in hours");
  ok(near(D.readQuantity("15 %", { unit: "One" }).value, 0.15), "percent as a ratio");
  ok(near(D.readQuantity("3 mg/s", { unit: "KgPerSecond" }).value, 3e-6), "mg/s");
});
await t("a bare number is in the node's own unit, untouched", () => {
  const q = D.readQuantity("550", { unit: "Kilometre" });
  ok(q.value === 550 && q.written === "", JSON.stringify(q));
});
await t("a unit of another kind is refused by name, never converted", () => {
  refused(() => D.readQuantity("550 km", { unit: "Second" }), /km.*length.*Second.*time|km is a length/);
  refused(() => D.readQuantity("5 deg", { unit: "One" }), /deg.*angle/);
  refused(() => D.readQuantity("5", { unit: "Wobble" }), /Wobble/);
});
await t("a unit nobody knows, or a number that is not one, is refused by name", () => {
  refused(() => D.readQuantity("550 furlongs", { unit: "Metre" }), /furlongs/);
  refused(() => D.readQuantity("abc km", { unit: "Metre" }), /abc.*not a number/);
  refused(() => D.readQuantity("", { unit: "Metre" }), /nothing/i);
});
await t("a unit the application cannot convert is refused unless the number is in the node's unit", () => {
  refused(() => D.readQuantity("3 kUSD", { unit: "UsDollar" }), /UsDollar|USD/);
  ok(D.readQuantity("3 USD", { unit: "UsDollar" }).value === 3, "the node's own symbol is taken as written");
});
await t("a number with its source", () => {
  const q = D.readQuantity("550 km; Wertz 1978, p. 41", { unit: "Metre" });
  ok(q.value === 550000 && q.source === "Wertz 1978, p. 41", JSON.stringify(q));
});

// ------------------------------------------------------------------ a number they are unsure of (row 6)
await t("a range: 2e-13 to 9e-12 is an open value with its range", () => {
  const q = D.readQuantity("2e-13 to 9e-12", { unit: "One" });
  ok(q.open && q.value === null && q.lo === 2e-13 && q.hi === 9e-12, JSON.stringify(q));
});
await t("a spread: 0.8 ± 10% and 0.8 +/- 0.1", () => {
  const a = D.readQuantity("0.8 ± 10%", { unit: "One" });
  ok(a.open && a.value === 0.8 && near(a.lo, 0.72) && near(a.hi, 0.88), JSON.stringify(a));
  const b = D.readQuantity("0.8 +/- 0.1", { unit: "One" });
  ok(near(b.lo, 0.7) && near(b.hi, 0.9) && b.value === 0.8, JSON.stringify(b));
});
await t("a range with its unit, once or on both ends", () => {
  const a = D.readQuantity("500 to 600 km", { unit: "Metre" });
  ok(a.lo === 500000 && a.hi === 600000, JSON.stringify(a));
});
await t("a range whose ends are in different units of one kind", () => {
  const b = D.readQuantity("500 km to 600000 m", { unit: "Metre" });
  ok(b.lo === 500000 && b.hi === 600000, JSON.stringify(b));
});
await t("a range upside down, or a spread below zero, is refused by name", () => {
  refused(() => D.readQuantity("9 to 2", { unit: "One" }), /low end 9.*above.*high end 2/);
  refused(() => D.readQuantity("0.8 ± -10%", { unit: "One" }), /spread/);
});

// ------------------------------------------------------------------ a formula as written (row 1)
const DRAG = "T = 0.5 * rho * v^2 * Cd * A * d";
await t("a formula: its answer and its inputs found, in order", () => {
  const f = D.readFormula(DRAG);
  ok(f.symbol === "T" && f.expression === "0.5 * rho * v^2 * Cd * A * d", JSON.stringify(f));
  ok(JSON.stringify(f.inputs) === JSON.stringify(["rho", "v", "Cd", "A", "d"]), JSON.stringify(f.inputs));
});
await t("a formula's functions and constants are not inputs", () => {
  const f = D.readFormula("w = sqrt(mu / r^3) * cos(pi * x)");
  ok(JSON.stringify(f.inputs) === JSON.stringify(["mu", "r", "x"]), JSON.stringify(f.inputs));
});
await t("a formula that is not one is refused by name", () => {
  refused(() => D.readFormula("0.5 * rho * v^2"), /=/);
  refused(() => D.readFormula("T = rho * T"), /T.*itself/);
  refused(() => D.readFormula("T = foo(x)"), /foo/);
  refused(() => D.readFormula("T = (rho * v"), /bracket|parenthes/);
  refused(() => D.readFormula("2T = v"), /answer/);
});
await t("a formula becomes the method once each unit is given; the language's own checker holds the units", () => {
  const f = D.readFormula(DRAG);
  const units = { rho: "kg/m^3", v: "m/s", Cd: "1", A: "m^2", d: "m" };
  const code = D.formulaCode(f, { units, unit: "NewtonMetre", name: "drag_torque" });
  const p = pcodeCheck(code, "T", f.inputs.map((n) => ({ name: n })));
  ok(p.problems.length === 0, `${p.problems} in\n${code}`);
  // the same formula answering in newtons is wrong by a length, and the checker says so
  const bad = pcodeCheck(D.formulaCode(f, { units, unit: "Newton", name: "drag_torque" }), "T", []);
  ok(bad.problems.length === 1 && /T/.test(bad.problems[0]), JSON.stringify(bad.problems));
  // and the method runs: 0.5 * 1e-12 * 7600^2 * 2.2 * 0.03 * 0.05, worked by hand: 9.5304e-8
  const doc = { content: { "code.pseudocode": code, "output.symbol": "T" }, inputs: [],
    fixtures: [{ name: "v1", inputs: { rho: 1e-12, v: 7600, Cd: 2.2, A: 0.03, d: 0.05 }, expected: 9.5304e-8, tolerance: 1e-9 }] };
  ok(tryIt(doc).ok, JSON.stringify(tryIt(doc)));
});
await t("a formula with an input whose unit is not given is refused by its name", () => {
  const f = D.readFormula(DRAG);
  refused(() => D.formulaCode(f, { units: { rho: "kg/m^3", v: "m/s", Cd: "1", A: "m^2" }, unit: "NewtonMetre" }), /\bd\b.*unit/);
  refused(() => D.formulaCode(f, { units: { rho: "kg/m^3", v: "m/s", Cd: "1", A: "m^2", d: "furlong" }, unit: "NewtonMetre" }), /furlong/);
});
await t("the equation drawn: names, numbers, operators and powers as parts", () => {
  const parts = D.drawParts("T = 0.5 * rho * v^2");
  ok(parts.some((p) => p.k === "sup" && p.t === "2"), JSON.stringify(parts));
  ok(parts.some((p) => p.k === "name" && p.t === "rho"), JSON.stringify(parts));
});

// ------------------------------------------------------------------ a table pasted, a CSV dropped (rows 2 to 4)
await t("a table from Excel (tabs) and one written as CSV (quotes) read the same", () => {
  const a = D.readTable("rho\tv\tT\nkg/m^3\tkm/s\tN m\n1e-12\t7.6\t9.5e-8\n");
  const b = D.readTable('rho,v,T\nkg/m^3,km/s,"N m"\n1e-12,7.6,9.5e-8\n');
  ok(JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
  ok(a.columns[1].unit === "km/s" && a.rows.length === 1, JSON.stringify(a));
});
await t("a table with a row wider than its headings is refused by the row", () => {
  refused(() => D.readTable("a,b\n1,2,3\n"), /row 1.*3 cells.*2 headings|2 headings/);
});
const method = D.formulaCode(D.readFormula(DRAG), { units: { rho: "kg/m^3", v: "m/s", Cd: "1", A: "m^2", d: "m" }, unit: "NewtonMetre", name: "drag_torque" });
const methodDoc = { content: { "code.pseudocode": method, "output.symbol": "T", "output.unit": "NewtonMetre" }, inputs: ["rho", "v", "Cd", "A", "d"].map((n) => ({ name: n })), fixtures: [] };
await t("a worked example's numbers become a test vector marked as from its source, in SI", () => {
  const tab = D.readTable("rho,v,Cd,A,d,T\nkg/m^3,km/s,1,cm^2,mm,uN m\n1e-12,7.6,2.2,300,50,0.095304\n");
  const fx = D.fixturesFrom(tab, methodDoc, { how: "example", source: "wertz1978", where: "p. 573, example 17-1", tolerance: "1e-6" });
  ok(fx.length === 1, JSON.stringify(fx));
  const x = fx[0];
  ok(near(x.inputs.v, 7600) && near(x.inputs.A, 0.03) && near(x.inputs.d, 0.05) && near(x.expected, 9.5304e-8), JSON.stringify(x));
  ok(x.provenance === "published-source" && x.source === "wertz1978" && x.where === "p. 573, example 17-1" && x.tolerance === 1e-6, JSON.stringify(x));
  ok(tryIt({ ...methodDoc, fixtures: fx }).ok, "the method reproduces the source's numbers");
});
await t("results from someone's own tool, without a units row, are read in the method's own units", () => {
  const tab = D.readTable("rho,v,Cd,A,d,T\n1e-12,7600,2.2,0.03,0.05,9.5304e-8\n2e-12,7600,2.2,0.03,0.05,1.90608e-7\n");
  const fx = D.fixturesFrom(tab, methodDoc, { how: "results", source: "matlab_drag_check", where: "drag_check.m, run of 3 Dec", tolerance: "1e-6" });
  ok(fx.length === 2 && fx.every((x) => x.provenance === "independent-tool"), JSON.stringify(fx));
  ok(tryIt({ ...methodDoc, fixtures: fx }).ok, JSON.stringify(tryIt({ ...methodDoc, fixtures: fx })));
});
await t("a table that does not fit the method is refused by name", () => {
  const go = (text, o = {}) => D.fixturesFrom(D.readTable(text), methodDoc, { how: "example", source: "wertz1978", where: "p. 1", tolerance: "1e-6", ...o });
  refused(() => go("rho,v,Cd,A,T\n1,2,3,4,5\n"), /\bd\b.*no column|column.*\bd\b/);
  refused(() => go("rho,v,Cd,A,d,T,q\n1,2,3,4,5,6,7\n"), /q.*neither/);
  refused(() => go("rho,v,Cd,A,d\n1,2,3,4,5\n"), /T.*answer/);
  refused(() => go("rho,v,Cd,A,d,T\n1,x,3,4,5,6\n"), /row 1.*v.*x.*not a number/);
  refused(() => go("rho,v,Cd,A,d,T\nkg,m/s,1,m^2,m,N m\n1,2,3,4,5,6\n"), /rho.*kg.*kg\/m\^3|rho/);
  refused(() => go("rho,v,Cd,A,d,T\n1,2,3,4,5,6\n", { source: "" }), /source/);
  refused(() => go("rho,v,Cd,A,d,T\n1,2,3,4,5,6\n", { where: "" }), /page|where/);
  refused(() => go("rho,v,Cd,A,d,T\n1,2,3,4,5,6\n", { tolerance: "0" }), /tolerance/);
});

// ------------------------------------------------------------------ a customer's requirements, the case CSV (row 10)
const csv = readFileSync(csvPath, "utf8");
await t("a customer's case CSV in the fixed format is read against the design's case format", () => {
  const c = D.readCaseCsv(csv, ex, { name: "customer.csv" });
  ok(c.problems.length === 0, c.problems.join("\n"));
  ok(c.id === "ais_customer" && /customer/i.test(c.title), `${c.id} ${c.title}`);
  ok(c.lines.length === ex.cases.get("ais_3u").length, `${c.lines.length} lines`);
  ok(c.lines.every((l, i) => l.key === ex.cases.get("ais_3u")[i].key && l.node === (ex.cases.get("ais_3u")[i].node || "")), "each line in the format's order, with the node its row states");
});
const mutate = (fn) => { const ls = csv.split("\n"); fn(ls); return ls.join("\n"); };
const problemsOf = (text, o = {}) => D.readCaseCsv(text, ex, { name: "customer.csv", ...o }).problems.join("\n");
await t("a case CSV that is not the format is refused, each problem by line and key", () => {
  ok(/header/.test(problemsOf(mutate((l) => { l[0] = "key,section,label,unit,value,lo,hi,level,note"; }))), "header");
  ok(/req\.ape.*twice/.test(problemsOf(mutate((l) => { l.splice(7, 0, l[6]); }))), "a key twice");
  ok(/req\.nonsense.*not a key/.test(problemsOf(mutate((l) => { l[6] = l[6].replace("req.ape", "req.nonsense"); }))), "an unknown key");
  const k = csv.split("\n")[8].split(",")[1];
  ok(new RegExp(`${k.replace(".", "\\.")}.*missing`).test(problemsOf(mutate((l) => { l.splice(8, 1); }))), "a missing key");
  ok(/line 7.*req\.ape.*unit.*Degree.*Radian|req\.ape.*Radian.*Degree/.test(problemsOf(mutate((l) => { l[6] = l[6].replace(",Degree,", ",Radian,"); }))), "a unit changed");
  ok(/req\.ape.*label/.test(problemsOf(mutate((l) => { l[6] = l[6].replace("Absolute pointing error (APE)", "APE"); }))), "a label changed");
  ok(/line 7.*req\.ape.*ten.*not a number/.test(problemsOf(mutate((l) => { l[6] = l[6].replace(",10.0,", ",ten,"); }))), "a value that is not a number");
  ok(/req\.ape.*both or neither/.test(problemsOf(mutate((l) => { l[6] = l[6].replace(",10.0,,,", ",10.0,5,,"); }))), "lo without hi");
  ok(/req\.ape.*low end 20.*above.*high end 5/.test(problemsOf(mutate((l) => { l[6] = l[6].replace(",10.0,,,", ",10.0,20,5,"); }))), "lo above hi");
  ok(/adcs-case\/1/.test(problemsOf(mutate((l) => { l[1] = l[1].replace("adcs-case/1", "adcs-case/2"); }))), "the schema");
  ok(/ais_3u.*already/.test(problemsOf(mutate((l) => { l[2] = l[2].replace("ais_customer", "ais_3u"); }))), "a case that exists is never rewritten");
  ok(/case id/.test(problemsOf(mutate((l) => { l[2] = l[2].replace("ais_customer", "ais customer!"); }))), "an id that is not one");
  ok(/ais_customer.*already/.test(problemsOf(csv, { taken: ["ais_customer"] })), "a case already on the drive");
});
await t("a CSV saved by Excel (CRLF, no final newline) is the same case, with its lines as the format writes them", () => {
  const c = D.readCaseCsv(csv.replace(/\n/g, "\r\n").replace(/\r\n$/, ""), ex, { name: "customer.csv" });
  ok(c.problems.length === 0, c.problems.join("\n"));
  ok(c.text === csv, "normalised to the bytes the format keeps");
});
await t("the case file: a .tncase in the drive's format, its lines and its CSV kept whole", () => {
  const c = D.readCaseCsv(csv, ex, { name: "customer.csv" });
  const bytes = D.caseBytes(SQL, c, { by: "Test Engineer", at: "2026-12-07T00:00:00Z", file: "customer.csv" });
  const r = checkBytes(SQL, bytes, { name: "ais_customer.tncase", expectKind: "case" });
  ok(r.problems.length === 0, r.problems.join("; "));
  const q = (sql) => { const st = r.db.prepare(sql); const out = []; while (st.step()) out.push(st.get()); st.free(); return out; };
  ok(q('SELECT "text" FROM case_source')[0][0] === csv, "the CSV kept whole");
  ok(q("SELECT count(*) FROM case_line")[0][0] === c.lines.length, "a line a row");
  ok(q('SELECT "base" FROM case_info')[0][0] === null, "a base case, not a variation");
  r.db.close();
  writeFileSync(outPath, bytes);
});

// ------------------------------------------------------------------ something close to what they need (row 9)
await t("start from a similar node: the nodes of the same kind, and what is copied", () => {
  const sim = D.similarNodes(ex, "fdir_sensor_health");
  ok(sim.includes("fdir_rotor_health") && sim.includes("fdir_safe_mode") && !sim.includes("fdir_sensor_health") && !sim.includes("gq_2"), JSON.stringify(sim));
  const fields = D.copyFields(ex, "fdir_rotor_health");
  const keys = fields.map(([k]) => k);
  ok(keys.includes("code.pseudocode") && !keys.some((k) => k.startsWith("identity.") || k.startsWith("sign")), JSON.stringify(keys));
  refused(() => D.copyFields(ex, "no_such_node"), /no_such_node/);
});
await t("a template for a computed node's kind: its method's frame from its ports", () => {
  const code = D.methodTemplate({ content: { "output.symbol": "T", "output.unit": "NewtonMetre" }, inputs: [{ name: "rho", unit: "KgPerCubicMetre" }, { name: "v", unit: "MetrePerSecond" }] }, "drag");
  ok(/fn drag\(rho: real\[kg\/m\^3\], v: real\[m\/s\]\) -> T: real\[N m\]/.test(code), code);
});

// ------------------------------------------------------------------ a PDF, a picture, a datasheet (row 7)
await t("a source file dropped beside the node: what it becomes, and what is refused", () => {
  const a = D.sourceFile({ name: "datasheet.pdf", type: "application/pdf", size: 1000 }, { cap: 512000 });
  ok(a.name === "datasheet.pdf" && a.mime === "application/pdf", JSON.stringify(a));
  refused(() => D.sourceFile({ name: "huge.pdf", type: "application/pdf", size: 600000 }, { cap: 512000 }), /huge\.pdf.*600 KB|500 KB/);
  refused(() => D.sourceFile({ name: "run.exe", type: "application/x-msdownload", size: 10 }, { cap: 512000 }), /run\.exe/);
  const m = D.sourceFile({ name: "drag_check.m", type: "", size: 10 }, { cap: 512000 });
  ok(m.mime === "text/plain" && m.code, "a script kept as the record");
});

// ------------------------------------------------------------------ section 8
await t("8.3 a check in plain words, with the fix: no rule code", () => {
  const text = E.plainProblem({ level: "!", code: "O03", step: "io", text: "Give the answer's unit" }, STEPS);
  ok(text === "Inputs and output: Give the answer's unit", text);
  ok(!/\b[A-Z]\d\d\b/.test(text), text);
});
await t("8.3 a test vector that disagrees, said in words with both numbers and their unit", () => {
  const w = E.vectorWords({ name: "v3", expected: 2.1e-6, got: 1.9e-6, pass: false, tolerance: 0.01 }, "N m");
  ok(w === "Test vector v3 expects 2.1e-6 N m and the method gives 1.9e-6 N m: they differ by 9.5%, more than its tolerance of 1%.", w);
  ok(/agrees/.test(E.vectorWords({ name: "v1", expected: 2, got: 2, pass: true, tolerance: 1e-9 }, "m")), "a vector that holds");
});
await t("8.2 one next step, named, for a node being written", () => {
  ok(E.nodeNextStep({ bad: 3, dirty: false, saved: 4, signedAt: null }) === "Fix 3 checks", "checks first");
  ok(E.nodeNextStep({ bad: 0, dirty: true, saved: 4, signedAt: null }) === "Save revision 5", "then save");
  ok(E.nodeNextStep({ bad: 0, dirty: false, saved: 4, signedAt: 3 }) === "Sign revision 4", "then sign what is saved");
  ok(E.nodeNextStep({ bad: 0, dirty: false, saved: 4, signedAt: 4 }) === "Nothing to do: revision 4 is signed", "then nothing");
  ok(E.nodeNextStep({ bad: 1, dirty: false, saved: 0, signedAt: null }) === "Fix 1 check", "one check");
});
await t("8.1 and 8.2 My work leads with the one thing that needs you", () => {
  const w = { behind: [{ id: "b", next: "Fix b: a closure it decides does not hold", health: "fails" }], unsigned: [{ id: "u", next: "Sign u: its release is unconfirmed" }] };
  ok(E.firstWork(w).id === "b" && E.firstWork(w).text === "Fix b: a closure it decides does not hold", JSON.stringify(E.firstWork(w)));
  ok(E.firstWork({ behind: [], unsigned: w.unsigned }).id === "u", "then what is unsigned");
  ok(E.firstWork({ behind: [], unsigned: [] }) === null, "nothing");
});
await t("8.7 the guide for the screen is one click away: every screen the shell names has its page", async () => {
  const { MANUAL } = await import(ROOT + "design/js/manual.js");
  const ids = new Set(MANUAL.pages.map((p) => p.id));
  for (const s of ["shell-start", "shell-open", "see", "health", "mywork-key", "mywork", "system", "system-edit", "node-edit", "variation", "run", "data-in"]) {
    ok(ids.has(E.pageFor(s)), `${s}: ${E.pageFor(s)} is not a page of the manual`);
    ok(MANUAL.tours[s], `${s} has no tour`);
  }
});
if (regressionPath) {
  const reg = model(regressionPath);
  await t("8.4 live: a stated value typed moves the node and every node downstream, against today's design", () => {
    const live = E.liveImpact(reg, "gr_1", { "value.number": "10" }, "ais_3u");
    ok(live.node && live.node.before !== live.node.after, JSON.stringify(live.node));
    ok(live.nodes.some((x) => x.id === "gr_3"), JSON.stringify(live.nodes.map((x) => x.id)));
    ok(Array.isArray(live.closures), "the closures it moves (none is said as none)");
    const same = E.liveImpact(reg, "gr_1", {}, "ais_3u");
    ok(same.nodes.length === 0 && same.closures.length === 0, "nothing typed, nothing moves");
  });
}

console.log(`data_in: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
