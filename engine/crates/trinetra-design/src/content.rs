//! A design file's content as canonical bytes (`trinetra-content/1`), and the hash a signature
//! covers.
//!
//! The encoding is the same in every program that signs or checks (this library, the page, the
//! tools), so it avoids anything a language might print differently: a real is written as the hex
//! of its IEEE-754 bits, never as decimal text.
//!
//! ```text
//! trinetra-content/1
//! T <table>                     one block per signed table, in the schema's order for the kind
//! <cell>|<cell>|...             one line per row, the rows sorted by their bytes
//! cell: n            null
//!       i<decimal>   integer
//!       r<16 hex>    real (its 64 bits, big-endian)
//!       t<hex>       text (its UTF-8 bytes, as hex)
//!       b<hex>       blob
//! ```
//!
//! What a signature covers is the file's own content: every table of its kind except `meta` and the
//! record of work around it (revisions, comments, change requests, signatures).
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::{Cell, DesignFile, FormatError, LearnRow, Schema};
use sha2::{Digest, Sha256};

pub const ENCODING: &str = "trinetra-content/1";

/// The tables a signature never covers: the file's description and the record of work around it.
pub const NOT_SIGNED: [&str; 6] = ["meta", "revision", "comment", "change_request", "signature", "key_signature"];

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// One cell, encoded.
pub fn cell(c: &Cell) -> String {
    match c {
        Cell::Null => "n".into(),
        Cell::Integer(v) => format!("i{v}"),
        Cell::Real(v) => format!("r{:016x}", v.to_bits()),
        Cell::Text(v) => format!("t{}", hex(v.as_bytes())),
        Cell::Blob(v) => format!("b{}", hex(v)),
    }
}

/// The tables of a kind a signature covers, in the schema's order.
pub fn signed_tables(kind: &str, s: &Schema) -> Vec<String> {
    s.formats[kind].tables.iter().filter(|t| !NOT_SIGNED.contains(&t.as_str())).cloned().collect()
}

/// The canonical bytes of the tables named, from an open file.
pub fn encode(f: &DesignFile, tables: &[String], s: &Schema) -> Result<Vec<u8>, FormatError> {
    let mut out = format!("{ENCODING}\n");
    for t in tables {
        let mut lines: Vec<String> = f.rows(t, s)?.iter().map(|r| r.iter().map(cell).collect::<Vec<_>>().join("|")).collect();
        lines.sort();
        out.push_str(&format!("T {t}\n"));
        for l in lines {
            out.push_str(&l);
            out.push('\n');
        }
    }
    Ok(out.into_bytes())
}

/// SHA-256 of the canonical bytes of what a signature covers, as hex.
pub fn content_hash(f: &DesignFile, s: &Schema) -> Result<String, FormatError> {
    Ok(hex(&Sha256::digest(encode(f, &signed_tables(&f.kind, s), s)?)))
}

/// One Learn row of a node and what the node holds for it (3.0.0, D5): `value` is None, or the empty text or list, when
/// it is not written: a gap, which the Learn screen shows as one ("not written yet: propose it").
#[derive(Debug, Clone, PartialEq)]
pub struct Learned {
    pub row: LearnRow,
    pub value: Option<String>,
}

impl Learned {
    /// Whether nothing is written for it.
    pub fn is_gap(&self) -> bool {
        self.value.as_deref().map(str::trim).is_none_or(|v| v.is_empty() || v == "[]" || v == "{}" || v == "null")
    }
}

/// The section and field a Learn key names in a node's content table: "explain.simply" is (explain, simply), a key with
/// no dot is its section with an empty field, as the node app writes it.
pub fn learn_place(key: &str) -> (&str, &str) {
    key.split_once('.').unwrap_or((key, ""))
}

/// Every Learn row of the schema, in its order, with what a node's content rows `(section, field, value)` hold for it.
/// `fixtures` is the node's fixture table: give its rows as JSON text in `fixtures` (None or "[]" when it has none).
pub fn learn_of(content: &[(String, String, String)], fixtures: Option<&str>, s: &Schema) -> Vec<Learned> {
    s.learn.iter().map(|r| {
        let value = if r.kind == "fixtures" { fixtures.map(String::from) } else {
            let (sec, fld) = learn_place(&r.key);
            content.iter().rev().find(|(a, b, _)| a == sec && b == fld).map(|x| x.2.clone())
        };
        Learned { row: r.clone(), value }
    }).collect()
}

/// The Learn rows of a node file: its content rows and its fixture table, read as [`learn_of`] reads them.
pub fn learn_of_node(f: &DesignFile, s: &Schema) -> Result<Vec<Learned>, FormatError> {
    if f.kind != "node" {
        return Err(FormatError(format!("a {} file, not a node file: Learn rows are a node's", f.kind)));
    }
    let content: Vec<(String, String, String)> = f.rows("content", s)?.iter().map(|r| {
        let t = |c: &Cell| match c { Cell::Text(x) => x.clone(), Cell::Integer(i) => i.to_string(), Cell::Real(x) => x.to_string(), _ => String::new() };
        (t(&r[0]), t(&r[1]), t(&r[2]))
    }).collect();
    // the fixture table, as the JSON list of its vectors' names (the Learn screen reads the vectors themselves from the design)
    let names: Vec<String> = f.rows("fixture", s)?.iter().map(|r| match &r[0] { Cell::Text(x) => x.clone(), _ => String::new() }).collect();
    let fx = (!names.is_empty()).then(|| serde_json::to_string(&names).unwrap_or_default());
    Ok(learn_of(&content, fx.as_deref(), s))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_cell_is_written_the_same_whatever_prints_it() {
        assert_eq!(cell(&Cell::Null), "n");
        assert_eq!(cell(&Cell::Integer(-3)), "i-3");
        assert_eq!(cell(&Cell::Real(0.1)), "r3fb999999999999a");
        assert_eq!(cell(&Cell::Real(-0.0)), "r8000000000000000");
        assert_eq!(cell(&Cell::Text("µ|\n".into())), "tc2b57c0a");
        assert_eq!(cell(&Cell::Blob(vec![0, 255])), "b00ff");
    }

    #[test]
    fn a_node_holds_every_learn_row_and_its_gaps_are_named() {
        let s = Schema::embedded().unwrap();
        let keys: Vec<&str> = s.learn.iter().map(|r| r.key.as_str()).collect();
        for k in ["explain.simply", "assumptions", "relation.expression", "sources.cited", "explain.worked_example", "validity", "relation.latex", "code.pseudocode", "fixtures"] {
            assert!(keys.contains(&k), "{k} is a Learn row");
        }
        assert_eq!(learn_place("assumptions"), ("assumptions", ""));
        assert_eq!(learn_place("relation.latex"), ("relation", "latex"));
        let row = |a: &str, b: &str, v: &str| (a.to_string(), b.to_string(), v.to_string());
        let content = vec![row("explain", "simply", "Each coil pushes on the field."), row("relation", "latex", "m = N I A"),
            row("assumptions", "", "[]"), row("explain", "worked_example", "  ")];
        let l = learn_of(&content, Some("[{\"name\":\"v1\"}]"), &s);
        assert_eq!(l.len(), s.learn.len());
        let get = |k: &str| l.iter().find(|x| x.row.key == k).unwrap();
        assert!(!get("explain.simply").is_gap() && !get("relation.latex").is_gap() && !get("fixtures").is_gap());
        // an empty list, blank text and a field never written are each a gap
        assert!(get("assumptions").is_gap() && get("explain.worked_example").is_gap() && get("validity").is_gap());
        assert!(learn_of(&content, None, &s).iter().find(|x| x.row.key == "fixtures").unwrap().is_gap());
    }

    #[test]
    fn a_bad_learn_row_is_refused_by_name() {
        let twice = format!("{}\n[[learn]]\nkey = \"explain.simply\"\npart = \"learn\"\ntype = \"long\"\nlabel = \"x\"\nabout = \"x\"\n", crate::SCHEMA_TOML);
        assert!(Schema::parse(&twice).unwrap_err().0.contains("there twice"));
        let odd = format!("{}\n[[learn]]\nkey = \"explain.new\"\npart = \"gossip\"\ntype = \"long\"\nlabel = \"x\"\nabout = \"x\"\n", crate::SCHEMA_TOML);
        assert!(Schema::parse(&odd).unwrap_err().0.contains("part \"gossip\""));
    }
}
