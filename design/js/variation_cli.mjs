// variation_cli.mjs -- variation.js under Node, for tests/test_variation.py: the same module the page runs, on files read with sql.js.
//   node variation_cli.mjs make DB OUT --id ID --base CASE [--scenario S] [--label L] [--note N] [--by NAME] [--at ISO] --lines JSON
//   node variation_cli.mjs read FILE                                                 the variation, as JSON
//   node variation_cli.mjs impact DB FILE [--evidence F] [--scenario S] [--runs F]   its impact, as JSON (runs: {base, variation}: {run, manifest})
// A refusal is written to stderr, by name, and the exit status is 2; nothing is written.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { loadDesign } from "./see.js";
import { variationBytes, readVariation, impact, VariationRefused } from "./variation.js";

const require = createRequire(import.meta.url);
const initSqlJs = require("../vendor/sqljs/sql-wasm.js");
const SQL = await initSqlJs({ wasmBinary: readFileSync(new URL("../vendor/sqljs/sql-wasm.wasm", import.meta.url)) });

const [cmd, ...rest] = process.argv.slice(2);
const pos = [], opt = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith("--")) opt[rest[i].slice(2)] = rest[++i];
  else pos.push(rest[i]);
}

function model(path) {
  const db = new SQL.Database(readFileSync(path));
  const meta = {};
  const st = db.prepare('SELECT "key", "value" FROM meta');
  while (st.step()) { const [k, v] = st.get(); meta[k] = v; }
  st.free();
  return loadDesign(db, meta);
}

try {
  if (cmd === "make") {
    const [db, out] = pos;
    const v = { id: opt.id, base: opt.base, scenario: opt.scenario || "", label: opt.label || "", note: opt.note || "", lines: JSON.parse(opt.lines || "[]") };
    const bytes = variationBytes(SQL, model(db), v, { by: opt.by || "", at: opt.at || null });
    writeFileSync(out, bytes);
  } else if (cmd === "read") {
    process.stdout.write(JSON.stringify(readVariation(SQL, readFileSync(pos[0]), pos[0])) + "\n");
  } else if (cmd === "impact") {
    const [db, file] = pos;
    const v = readVariation(SQL, readFileSync(file), file);
    const bundle = opt.evidence ? JSON.parse(readFileSync(opt.evidence, "utf8")) : null;
    const runs = opt.runs ? JSON.parse(readFileSync(opt.runs, "utf8")) : null;
    process.stdout.write(JSON.stringify(impact(model(db), v, { bundle, scenario: opt.scenario || "", runs })) + "\n");
  } else {
    process.stderr.write("usage: variation_cli.mjs make|read|impact ...\n");
    process.exit(2);
  }
} catch (e) {
  if (e instanceof VariationRefused) { process.stderr.write(`refused: ${e.message}\n`); process.exit(2); }
  throw e;
}
