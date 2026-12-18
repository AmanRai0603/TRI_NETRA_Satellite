// health_cli.mjs -- health.js under Node, for the test that holds it equal to tools/evaluate.py and tools/health.py
// (tests/test_health_js.py): the same module the page runs, on a design database read with sql.js.
//   node health_cli.mjs DB [--evidence FILE] [CASE ...]    {case: {evaluate, health}} as JSON
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { readDesign, caseIds, evaluate, health } from "./health.js";

const require = createRequire(import.meta.url);
const argv = process.argv.slice(2);
const db = argv.shift();
let evidence = null;
const cases = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--evidence") evidence = JSON.parse(readFileSync(argv[++i], "utf8"));
  else cases.push(argv[i]);
}
const initSqlJs = require("../vendor/sqljs/sql-wasm.js");
const SQL = await initSqlJs({ wasmBinary: readFileSync(new URL("../vendor/sqljs/sql-wasm.wasm", import.meta.url)) });
const d = new SQL.Database(readFileSync(db));
const design = readDesign(d);
const out = {};
for (const c of cases.length ? cases : caseIds(design)) {
  const { _evidence, ...ev } = evaluate(design, c, evidence);
  out[c] = { evaluate: ev, health: health(design, c, evidence) };
}
process.stdout.write(JSON.stringify(out) + "\n");
