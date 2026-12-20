// tncontent_cli.mjs -- the page's content hash of a design file, from the command line, for the
// cross-language test: node tncontent_cli.mjs FILE  ->  the hex hash;
//   node tncontent_cli.mjs learn NODEFILE  ->  its Learn rows as JSON [[key, value, gap]] (3.0.0, D5).
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { contentHash, learnOfNode } from "./tncontent.js";

const require = createRequire(import.meta.url);
const here = new URL(".", import.meta.url).pathname;
const SQL = await require(here + "../vendor/sqljs/sql-wasm.js")({ wasmBinary: readFileSync(here + "../vendor/sqljs/sql-wasm.wasm") });
if (process.argv[2] === "learn") {
  const node = new SQL.Database(readFileSync(process.argv[3]));
  console.log(JSON.stringify(learnOfNode(node).map((l) => [l.row.key, l.value, l.gap])));
  process.exit(0);
}
const db = new SQL.Database(readFileSync(process.argv[2]));
const kind = db.exec(`SELECT "value" FROM meta WHERE "key" = 'format'`)[0].values[0][0];
console.log(await contentHash(db, kind));
