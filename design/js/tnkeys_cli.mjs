// tnkeys_cli.mjs -- the page's key scheme from the command line, for the cross-language test
// (engine/crates/trinetra-design/tests/keys_cross.rs): the installed application and the page must
// open each other's keys and check each other's signatures.
//   node tnkeys_cli.mjs make NAME PASSPHRASE ITERATIONS        -> {key, statement, signature}
//   node tnkeys_cli.mjs check KEYJSON PASSPHRASE STATEMENTJSON SIGNATURE   -> "ok" or the refusal
//   node tnkeys_cli.mjs unlock KEYJSON PASSPHRASE             -> the key's fingerprint, or "refused: ..."
//   node tnkeys_cli.mjs sign KEYJSON PASSPHRASE STATEMENTJSON -> the signature
//   node tnkeys_cli.mjs make-key NAME PASSPHRASE ITERATIONS   -> the sealed key alone (tools/example_group.py)
//   node tnkeys_cli.mjs sign KEYJSON PASSPHRASE STATEMENTJSON -> the signature of the statement (a test drive's prepared signatures)
//   node tnkeys_cli.mjs sign-reviewer KEYJSON PASSPHRASE ROWJSON -> the reviewer row, signed by the key (tools/example_group.py)
//   node tnkeys_cli.mjs reviewers ROWSJSON MANAGERSJSON         -> each row's problem, or null when it holds
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import * as K from "./tnkeys.js";

const [cmd, ...a] = process.argv.slice(2);
try {
  if (cmd === "make") {
    const [name, pass, it] = a;
    const key = await K.seal(name, crypto.getRandomValues(new Uint8Array(32)), pass, Number(it));
    const statement = { role: "node engineer", signer: name, revision: 3, content_hash: "ef".repeat(32), at: "2026-10-06T10:00:00Z", statement: "the day's work" };
    const signature = await K.sign(await K.unlock(key, pass), statement);
    console.log(JSON.stringify({ key, statement, signature }));
  } else if (cmd === "check") {
    const [keyJson, pass, stJson, sig] = a;
    const key = JSON.parse(keyJson), st = JSON.parse(stJson);
    await K.unlock(key, pass);                      // the page opens the application's key
    await K.verify(key.public_key, st, sig);        // and checks its signature
    await K.checkChain([{ name: key.name, role: st.role, public_key: key.public_key }], st, sig, key.fingerprint);
    console.log("ok");
  } else if (cmd === "unlock") {                    // a key opens with its passphrase: prints its fingerprint
    const [keyJson, pass] = a;
    const key = JSON.parse(keyJson);
    await K.unlock(key, pass);
    console.log(key.fingerprint);
  } else if (cmd === "sign") {                      // sign a statement with a key file (the flight image's test, S8.9)
    const [keyJson, pass, stJson] = a;
    console.log(await K.sign(await K.unlock(JSON.parse(keyJson), pass), JSON.parse(stJson)));
  } else if (cmd === "make-key") {                  // only the key: a person's key for the example group
    const [name, pass, it] = a;
    console.log(JSON.stringify(await K.seal(name, crypto.getRandomValues(new Uint8Array(32)), pass, Number(it))));
  } else if (cmd === "sign") {                      // a statement signed with a person's key: the signature alone
    const [keyJson, pass, stJson] = a;
    console.log(await K.sign(await K.unlock(JSON.parse(keyJson), pass), JSON.parse(stJson)));
  } else if (cmd === "sign-reviewer") {             // a reviewer row signed by who adds it (3.0.0)
    const [keyJson, pass, rowJson] = a;
    console.log(JSON.stringify(await K.signReviewer(await K.unlock(JSON.parse(keyJson), pass), JSON.parse(rowJson))));
  } else if (cmd === "reviewers") {                 // the list checked: each row's problem (null: it holds)
    const [rowsJson, managersJson] = a;
    console.log(JSON.stringify((await K.verifyReviewers(JSON.parse(rowsJson), JSON.parse(managersJson))).map((v) => v.problem)));
  } else {
    throw new Error(`no command ${cmd}`);
  }
} catch (e) { console.log(`refused: ${e.message}`); process.exitCode = 1; }
