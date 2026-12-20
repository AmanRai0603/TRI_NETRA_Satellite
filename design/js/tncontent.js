// tncontent.js -- a design file's content as canonical bytes (trinetra-content/1) and the hash a
// signature covers, in the page; the same encoding as engine/crates/trinetra-design/src/content.rs,
// held to it by a test on a real file (engine/crates/trinetra-design/tests/content_cross.rs).
//   cell: n null | i<decimal> integer | r<16 hex> real (its IEEE-754 bits) | t<hex> text (UTF-8) | b<hex> blob
//   one "T <table>" line per signed table in the schema's order, then its rows (cells joined by "|"), sorted
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { TNDB_SCHEMA } from "./tndb_schema.js";

export const ENCODING = "trinetra-content/1";
export const NOT_SIGNED = ["meta", "revision", "comment", "change_request", "signature", "key_signature"];
const hex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, "0")).join("");

/** One cell, from SQLite's typeof() and its value. */
export function cell(type, v) {
  if (type === "null") return "n";
  if (type === "integer") return "i" + String(v);
  if (type === "real") { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, v); return "r" + hex(new Uint8Array(d.buffer)); }
  if (type === "text") return "t" + hex(new TextEncoder().encode(v));
  return "b" + hex(v);
}

/** The tables of a kind a signature covers, in the schema's order. */
export const signedTables = (kind, schema = TNDB_SCHEMA) => schema.formats[kind].tables.filter((t) => !NOT_SIGNED.includes(t));

/** The canonical text of the tables named, from an open sql.js database. */
export function encode(db, tables, schema = TNDB_SCHEMA) {
  let out = `${ENCODING}\n`;
  for (const t of tables) {
    const cols = schema.tables[t].map((c) => c[0]);
    const sel = cols.map((c) => `typeof("${c}"), "${c}"`).join(", ");
    const lines = [];
    const st = db.prepare(`SELECT ${sel} FROM "${t}"`);
    while (st.step()) {
      const r = st.get();
      const cells = [];
      for (let i = 0; i < r.length; i += 2) cells.push(cell(r[i], r[i + 1]));
      lines.push(cells.join("|"));
    }
    st.free();
    lines.sort();
    out += `T ${t}\n` + lines.map((l) => l + "\n").join("");
  }
  return out;
}

/** SHA-256 of the canonical bytes of what a signature covers, as hex. */
export async function contentHash(db, kind, schema = TNDB_SCHEMA) {
  const bytes = new TextEncoder().encode(encode(db, signedTables(kind, schema), schema));
  return hex(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes)));
}

// ------------------------------------------------------------------ 3.0.0: the Learn rows (docs/PLAN_3_0.md D5)
// Every field of a node the Learn screen (learn.js, C4) shows, from design/schema.toml [[learn]] (TNDB_SCHEMA.learn), in its
// order; the same as content.rs learn_of. A row not written is a gap the screen names ("not written yet: propose it").

/** The section and field a Learn key names in a node's content table ("assumptions" is its section, with an empty field). */
export function learnPlace(key) {
  const i = key.indexOf(".");
  return i < 0 ? [key, ""] : [key.slice(0, i), key.slice(i + 1)];
}

/** Whether nothing is written for a value: none, blank text, or an empty JSON list or object. */
export function isGap(value) {
  if (value === null || value === undefined) return true;
  const v = String(value).trim();
  return v === "" || v === "[]" || v === "{}" || v === "null";
}

/** Every Learn row with what a node holds for it: [{ row, value, gap }]. content: the node's content rows, [section, field,
 *  value] or { section, field, value } (a node file's table, or a design node's body.content); fixtures: the fixture table as
 *  JSON text, or null when it has none. */
export function learnOf(content, fixtures = null, schema = TNDB_SCHEMA) {
  const rows = (content || []).map((r) => (Array.isArray(r) ? r : [r.section, r.field, r.value]));
  return (schema.learn || []).map((row) => {
    let value = null;
    if (row.type === "fixtures") value = fixtures;
    else {
      const [sec, fld] = learnPlace(row.key);
      for (const [a, b, v] of rows) if (a === sec && (b || "") === fld) value = v;   // the last written holds
    }
    return { row, value, gap: isGap(value) };
  });
}

/** The Learn rows of an open node file (sql.js): its content rows and its fixture table, as content.rs learn_of_node reads them. */
export function learnOfNode(db, schema = TNDB_SCHEMA) {
  const q = (sql) => { const r = db.exec(sql); return r.length ? r[0].values : []; };
  const names = q('SELECT "name" FROM fixture ORDER BY rowid').map((r) => String(r[0] ?? ""));
  return learnOf(q('SELECT "section", "field", "value" FROM content ORDER BY rowid'), names.length ? JSON.stringify(names) : null, schema);
}
