// tnproposal_cli.mjs -- the page's proposals from the command line, for the cross-language test
// (engine/crates/trinetra-design/tests/proposal_cross.rs): a proposal written by the installed
// application reads here, one written here reads there, and a tampered one is refused by both.
//   node tnproposal_cli.mjs write OUT KEYJSON PASSPHRASE PROPOSALJSON  -> the content hash
//   node tnproposal_cli.mjs read FILE                                -> {"proposal":..., "hash":...}, or "refused: ..." (exit 1)
//   node tnproposal_cli.mjs fingerprint DESIGN                       -> the design's fingerprint
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import * as P from "./tnproposal.js";
import * as K from "./tnkeys.js";

const require = createRequire(import.meta.url);
const here = new URL(".", import.meta.url).pathname;
const SQL = await require(here + "../vendor/sqljs/sql-wasm.js")({ wasmBinary: readFileSync(here + "../vendor/sqljs/sql-wasm.wasm") });
const [cmd, ...a] = process.argv.slice(2);
try {
  if (cmd === "write") {
    const [out, keyJson, pass, pJson] = a;
    const { bytes, hash } = await P.write(SQL, JSON.parse(pJson), await K.unlock(JSON.parse(keyJson), pass));
    writeFileSync(out, bytes, { flag: "wx" });
    console.log(hash);
  } else if (cmd === "read") {
    console.log(JSON.stringify(await P.read(SQL, new Uint8Array(readFileSync(a[0])), { name: a[0] })));
  } else if (cmd === "fingerprint") {
    console.log(await P.designFingerprint(SQL, new Uint8Array(readFileSync(a[0]))));
  } else {
    throw new Error(`no command ${JSON.stringify(cmd)}: write, read or fingerprint`);
  }
} catch (e) {
  console.log(`refused: ${e.message}`);
  process.exit(1);
}
