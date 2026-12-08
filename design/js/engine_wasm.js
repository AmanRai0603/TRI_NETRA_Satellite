// engine_wasm.js -- TRI-NETRA, the engine in the page (S8.14 in docs/S8_INVENTORY.md; decision D2): the time engine with the Rust
// flight software, built for WebAssembly (engine/crates/adcs-web, carried in apps/TRI-NETRA.html by tools/engine_wasm.py page),
// flying a case of the design open in the page. No screen here (design/js/run_page.js is the screen); the same code runs in
// node for tests/js/engine_wasm.test.mjs, which holds what it flies to the native engine.
//   designInputs(db)                 the open design's rows the engine reads: meta, engine_input (base64), design_case lines
//   flightRequest(design, flight)    the request the engine takes: the design and {scenario, case?, fsw, seed, duration_s?, set?}
//   engineBytes(doc)                 the engine the page carries (gzip, base64, in <script id="tn-engine-wasm">), or null
//   compileEngine(bytes)             a WebAssembly.Module of the engine
//   flyIn(module, request)           one flight, here and now (a fresh instance each time): the engine's answer
//   flyInWorker(module, request)     the same flight in a worker, so the page stays live while it flies
//   CANNOT_IN_PAGE                   what the page cannot fly, by name, and where it flies
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

/** What a page cannot run, each with why and where it runs instead (decision D2). */
export const CANNOT_IN_PAGE = [
  { what: "the C flight software", why: "it is compiled C; the engine in a page carries the Rust flight software only (the two give the same bytes)", where: "the installed application" },
  { what: "soft OILS (the flight software firmware on the emulated flight computer, QEMU)", why: "a page cannot start QEMU or load the firmware", where: "the installed application, with QEMU and the firmware" },
  { what: "campaigns (Monte Carlo and edge runs) and sweeps of a run setting", why: "they fly many runs and keep their summaries in a store; a page keeps no store", where: "the installed application" },
  { what: "the flight build (generating, compiling, sealing and signing the flight images)", why: "it needs the bundled compilers", where: "the installed application" },
  { what: "a precision-orbit flight outside 1 Dec 2026 to 1 Feb 2028 (TDB)", why: "the page reads the Sun and the Moon from the DE440 records the design carries for that span, not from the whole DE440 kernel", where: "the installed application, or the fast orbit (engine.orbit = fast)" },
];

function rows(db, sql) {
  const st = db.prepare(sql);
  const out = [];
  try { while (st.step()) out.push(st.get()); } finally { st.free(); }
  return out;
}

const utf8 = new TextEncoder();
function base64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The open design's rows the engine reads, as the native engine reads them from the same database (Design::open). */
export function designInputs(db, file) {
  const meta = {};
  for (const [k, v] of rows(db, 'SELECT "key", "value" FROM meta')) meta[k] = v === null || v === undefined ? "" : String(v);
  const inputs = rows(db, 'SELECT "path", "fingerprint", "body" FROM engine_input ORDER BY "path"').map(([p, fp, body]) => {
    const b = body === null || body === undefined ? new Uint8Array(0) : typeof body === "string" ? utf8.encode(body) : body;
    return [p, fp || "", base64(b)];
  });
  const cases = rows(db, 'SELECT "case_id", "line" FROM design_case ORDER BY "case_id", "ord"').map(([c, l]) => [c, l || ""]);
  return { file: file || "the design opened in the page", meta, inputs, cases };
}

/** The engine's request: the design and one flight, as `adcs run SCENARIO --case C --fsw F --seed N --set K=V --set engine.duration_s=D` takes it. */
export function flightRequest(design, f) {
  const req = { design, scenario: f.scenario, fsw: f.fsw || "rust", seed: f.seed ?? 1 };
  if (f.case) req.case = f.case;
  if (f.duration_s !== undefined && f.duration_s !== null && f.duration_s !== "") req.duration_s = String(f.duration_s);
  if (f.set) req.set = Object.fromEntries(Object.entries(f.set).map(([k, v]) => [k, String(v)]));
  return req;
}

/** The engine the page carries (tools/engine_wasm.py page: gzip, then base64), or null when this copy of the page has none. */
export async function engineBytes(doc) {
  const el = doc && doc.getElementById("tn-engine-wasm");
  const text = el ? el.textContent.trim() : "";
  if (!text) return null;
  const gz = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const stream = new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function compileEngine(bytes) { return WebAssembly.compile(bytes); }

// one flight on a fresh instance: self-contained (it is also the worker's code, sent as its own text)
function flyOnce(module, reqText) {
  const inst = new WebAssembly.Instance(module, {});
  const x = inst.exports;
  const enc = new TextEncoder().encode(reqText);
  try {
    const p = x.tn_alloc(enc.length);
    new Uint8Array(x.memory.buffer, p, enc.length).set(enc);
    const n = x.tn_fly(p, enc.length);
    return JSON.parse(new TextDecoder().decode(new Uint8Array(x.memory.buffer, x.tn_out(), n)));
  } catch (e) {
    let why = "";
    try { why = new TextDecoder().decode(new Uint8Array(x.memory.buffer, x.tn_panic(), x.tn_panic_len())); } catch (e2) { why = ""; }
    return { ok: false, kind: "Internal", error: `the engine stopped on an internal error: ${why || e.message}` };
  }
}

/** One flight, here and now. */
export function flyIn(module, request) { return flyOnce(module, JSON.stringify(request)); }

/** One flight in a worker made from this file's own flight code (no file is fetched), so the page stays live; the answer. */
export function flyInWorker(module, request) {
  const code = `${flyOnce.toString()}\nonmessage = (e) => postMessage(flyOnce(e.data.module, e.data.req));`;
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  const w = new Worker(url);
  return new Promise((resolve) => {
    const done = (r) => { w.terminate(); URL.revokeObjectURL(url); resolve(r); };
    w.onmessage = (e) => done(e.data);
    w.onerror = (e) => { e.preventDefault(); done({ ok: false, kind: "Internal", error: `the engine's worker stopped: ${e.message}` }); };
    w.postMessage({ module, req: JSON.stringify(request) });
  });
}
