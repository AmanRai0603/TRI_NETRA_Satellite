// engine_wasm.test.mjs -- the engine in WebAssembly (S8.14 in docs/S8_INVENTORY.md), driven by the page's own code
// (design/js/engine_wasm.js) outside a browser: the open design read with sql.js into the engine's request, the engine
// instantiated from the wasm and each flight flown. Every request and what the engine answered are written out, so
// tests/test_engine_wasm.py holds them to the native engine (the same request flown by the native build, and `adcs run`).
//
//   node tests/js/engine_wasm.test.mjs ENGINE.wasm DESIGN.tndb FLIGHTS.json OUT.json
// FLIGHTS.json: [{scenario, case?, fsw, seed, duration_s?, set?, meta?}]; meta overrides the design's meta (a refusal test).
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const ROOT = new URL("../../", import.meta.url).pathname;
const require = createRequire(import.meta.url);
const SQL = await require(ROOT + "design/vendor/sqljs/sql-wasm.js")({ wasmBinary: readFileSync(ROOT + "design/vendor/sqljs/sql-wasm.wasm") });
const W = await import(ROOT + "design/js/engine_wasm.js");

const [wasmPath, designPath, flightsPath, outPath] = process.argv.slice(2);
const db = new SQL.Database(readFileSync(designPath));
const module = await W.compileEngine(new Uint8Array(readFileSync(wasmPath)));
const design = W.designInputs(db);
let passed = 0, failed = 0;
function ok(c, msg) { if (!c) throw new Error(msg); }
function test(name, fn) {
  try { fn(); passed++; console.log(`PASS ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
}

test("the design's engine inputs are every engine_input row and every case, line by line", () => {
  const n = db.exec("SELECT COUNT(*) FROM engine_input")[0].values[0][0];
  ok(design.inputs.length === n, `${design.inputs.length} inputs, the design holds ${n}`);
  const lines = db.exec("SELECT COUNT(*) FROM design_case")[0].values[0][0];
  ok(design.cases.length === lines, `${design.cases.length} case lines, the design holds ${lines}`);
  ok(design.meta.toolbox && design.meta.inputs_fingerprint, "the meta the engine checks the design against");
});

test("what the page cannot fly is named", () => {
  const names = W.CANNOT_IN_PAGE.map((x) => x.what).join("; ");
  for (const w of [/C flight software/, /soft OILS/i, /QEMU/, /campaign/i, /flight build/i]) ok(w.test(names), `${w} is named: ${names}`);
});

const out = [];
for (const f of JSON.parse(readFileSync(flightsPath, "utf8"))) {
  const req = W.flightRequest({ ...design, meta: { ...design.meta, ...(f.meta || {}) } }, f);
  const t0 = Date.now();
  const res = W.flyIn(module, req);
  out.push({ flight: f, request: req, result: res, wall_ms: Date.now() - t0 });
  console.log(`flown ${f.scenario} ${f.fsw} seed ${f.seed} ${f.duration_s ?? ""}: ${res.ok ? `${res.rows} rows, bits ${res.bits}` : `refused: ${res.error}`} (${Date.now() - t0} ms)`);
}
writeFileSync(outPath, JSON.stringify(out));
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
