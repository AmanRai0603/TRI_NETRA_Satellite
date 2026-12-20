//! The design files (`design/schema.toml`): the one library that reads, makes, upgrades, checks,
//! signs and compares them (docs/PLAN_2_0.md S2; docs/CODE_ARCHITECTURE.md, part 2).
//!
//! The schema is compiled in. [`open`] opens a file read-only: its `meta` names its format and
//! format version; a file of this version opens, an older one is named, a newer one is refused (this
//! program cannot know what it holds). [`write::upgrade`] brings an older file up in place, keeping
//! a copy (`<file>.v<N>.bak`), losslessly: every step only adds tables. [`write::create`] makes a new
//! file whole. [`check`] names every table and column that is not what the schema says, as
//! tools/tndb.py does; `ddl` is the SQL that makes a file of a kind, and the tests hold it to
//! design/ddl.sql, which tools/tndb.py writes. [`content`] is the canonical content a signature
//! covers, [`keys`] the people's keys and the signature chain, [`compare`] two files side by side,
//! [`node_rules`] the node app's live checks on a node file, [`proposal`] a proposed change and its author's stamp (3.0.0), [`twin`] what the MATLAB twin reads of a design database
//! (its inputs, its health, every MATLAB function it flies: `tndb read`, `health`, `build-matlab`).
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use std::collections::BTreeMap;
use std::fmt;
use std::path::Path;

use rusqlite::{types::ValueRef, Connection, OpenFlags};
use serde::Deserialize;

pub mod chain;
pub mod checks;
pub mod compare;
pub mod content;
pub mod keys;
pub mod node_rules;
pub mod proposal;
pub mod twin;
pub mod write;

/// design/schema.toml as this program was built with it.
pub const SCHEMA_TOML: &str = include_str!("../../../../design/schema.toml");
pub const SCHEMA_ID: &str = "trinetra-design-schema/1";

#[derive(Debug, Clone, Deserialize)]
pub struct Table {
    pub about: String,
    /// [name, "type" or "type key"]
    pub columns: Vec<[String; 2]>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Format {
    pub extension: String,
    pub version: u32,
    pub tables: Vec<String>,
    pub max_bytes: Option<u64>,
    pub max_attachment_bytes: Option<u64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Schema {
    pub schema: String,
    pub tables: BTreeMap<String, Table>,
    pub formats: BTreeMap<String, Format>,
    /// what a block's behaviour may be, and what each means (docs/SYSTEM_MODEL.md §2)
    #[serde(default)]
    pub behaviours: BTreeMap<String, String>,
    /// the Learn rows (3.0.0, D5): every field of a node the Learn screen shows, in its order ([`content::learn_of`])
    #[serde(default)]
    pub learn: Vec<LearnRow>,
}

/// One Learn row: a field of a node's content (key "section.field", or "section"), the part of the Learn screen it is
/// shown in, how its value is read, and what it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct LearnRow {
    pub key: String,
    pub part: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub label: String,
    pub about: String,
}

/// The parts of the Learn screen a row may belong to (the fourth, simulate, is found in the design, not written in a node).
pub const LEARN_PARTS: [&str; 3] = ["learn", "algorithm", "validate"];
/// How a Learn row's value may be read.
pub const LEARN_TYPES: [&str; 11] = ["text", "long", "list", "pairs", "equation", "latex", "code", "source", "sources", "fixtures", "table"];

/// A file this program cannot take, said by name.
#[derive(Debug, Clone, PartialEq)]
pub struct FormatError(pub String);

impl fmt::Display for FormatError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for FormatError {}

fn err<T>(msg: String) -> Result<T, FormatError> {
    Err(FormatError(msg))
}

impl Schema {
    /// The compiled-in schema.
    pub fn embedded() -> Result<Schema, FormatError> {
        Schema::parse(SCHEMA_TOML)
    }

    pub fn parse(text: &str) -> Result<Schema, FormatError> {
        let s: Schema = toml::from_str(text).map_err(|e| FormatError(format!("design/schema.toml: {e}")))?;
        if s.schema != SCHEMA_ID {
            return err(format!("the schema is {:?}, not {SCHEMA_ID}", s.schema));
        }
        let mut seen = std::collections::BTreeSet::new();
        for r in &s.learn {
            if !seen.insert(r.key.as_str()) {
                return err(format!("the Learn row {} is there twice", r.key));
            }
            if !LEARN_PARTS.contains(&r.part.as_str()) || !LEARN_TYPES.contains(&r.kind.as_str()) {
                return err(format!("the Learn row {}: part {:?} (one of {}), type {:?} (one of {})", r.key, r.part, LEARN_PARTS.join(", "), r.kind, LEARN_TYPES.join(", ")));
            }
        }
        for (kind, f) in &s.formats {
            let missing: Vec<&str> = f.tables.iter().filter(|t| !s.tables.contains_key(*t)).map(|t| t.as_str()).collect();
            if !missing.is_empty() {
                return err(format!("format {kind} names tables the schema does not define: {}", missing.join(", ")));
            }
        }
        Ok(s)
    }

    /// (name, SQLite type upper-case, is key) of one table.
    pub fn columns(&self, table: &str) -> Vec<(String, String, bool)> {
        self.tables[table]
            .columns
            .iter()
            .map(|[name, decl]| {
                let mut parts = decl.split_whitespace();
                let ty = parts.next().unwrap_or("").to_uppercase();
                (name.clone(), ty, parts.any(|p| p == "key"))
            })
            .collect()
    }

    /// The SQL that makes a file of this kind: the same statements tools/tndb.py makes.
    pub fn ddl(&self, kind: &str) -> Result<Vec<String>, FormatError> {
        let f = self.formats.get(kind).ok_or_else(|| FormatError(format!("no format {kind:?}")))?;
        Ok(f.tables
            .iter()
            .map(|t| {
                let cols = self.columns(t);
                let mut body = cols.iter().map(|(c, ty, _)| format!("\"{c}\" {ty}")).collect::<Vec<_>>().join(", ");
                let keys: Vec<String> = cols.iter().filter(|c| c.2).map(|c| format!("\"{}\"", c.0)).collect();
                if !keys.is_empty() {
                    body += &format!(", PRIMARY KEY ({})", keys.join(", "));
                }
                format!("CREATE TABLE \"{t}\" ({body})")
            })
            .collect())
    }

    /// design/ddl.sql as tools/tndb.py writes it.
    pub fn ddl_sql(&self) -> String {
        let mut out = vec!["-- Generated by tools/tndb.py gen from design/schema.toml; do not edit.".to_string()];
        // tools/tndb.py writes the formats in the file's order: node, group, release, design
        for kind in self.kinds_in_file_order() {
            out.push(format!("-- {kind} version {}", self.formats[&kind].version));
            out.extend(self.ddl(&kind).unwrap().into_iter().map(|s| s + ";"));
        }
        out.join("\n") + "\n"
    }

    fn kinds_in_file_order(&self) -> Vec<String> {
        let mut at: Vec<(usize, String)> = self
            .formats
            .keys()
            .map(|k| (SCHEMA_TOML.find(&format!("[formats.{k}]")).unwrap_or(usize::MAX), k.clone()))
            .collect();
        at.sort();
        at.into_iter().map(|(_, k)| k).collect()
    }
}

/// An open design file: its kind, its meta, its connection (read-only).
#[derive(Debug)]
pub struct DesignFile {
    pub kind: String,
    pub meta: BTreeMap<String, String>,
    pub conn: Connection,
}

pub(crate) fn meta(conn: &Connection) -> Result<BTreeMap<String, String>, FormatError> {
    let mut st = conn
        .prepare("SELECT \"key\", \"value\" FROM meta")
        .map_err(|e| FormatError(format!("no meta table: not a design file ({e})")))?;
    let rows = st
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .and_then(|it| it.collect::<Result<BTreeMap<_, _>, _>>())
        .map_err(|e| FormatError(format!("meta unreadable: {e}")))?;
    Ok(rows)
}

/// Open a design file read-only, of this kind when one is named.
pub fn open(path: &Path, kind: Option<&str>, s: &Schema) -> Result<DesignFile, FormatError> {
    let p = path.display();
    if !path.is_file() {
        return err(format!("{p}: no such file"));
    }
    let conn = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|e| FormatError(format!("{p}: {e}")))?;
    let m = meta(&conn)?;
    let got = m.get("format").cloned().unwrap_or_default();
    let Some(f) = s.formats.get(&got) else {
        return err(format!("{p}: format {got:?} is not a design-file format"));
    };
    if let Some(k) = kind {
        if k != got {
            return err(format!("{p}: a {got} file, not a {k} file"));
        }
    }
    let have: u32 = m.get("format_version").and_then(|v| v.parse().ok()).unwrap_or(0);
    if have > f.version {
        return err(format!("{p}: {got} format version {have} is newer than this program's {}; open it with a newer TRI-NETRA", f.version));
    }
    if have < f.version {
        return err(format!("{p}: {got} format version {have} is older than this program's {}; upgrade it first (python3 tools/tndb.py check {p})", f.version));
    }
    Ok(DesignFile { kind: got, meta: m, conn })
}

/// Every problem with one file: its format, every table and column against the schema, its size, and every
/// block's behaviour against the schema's behaviours.
pub fn check(path: &Path, s: &Schema) -> Vec<String> {
    let f = match open(path, None, s) {
        Ok(f) => f,
        Err(e) => return vec![e.0],
    };
    let p = path.display();
    let fmt = &s.formats[&f.kind];
    let mut errs = Vec::new();
    let have: Vec<String> = f
        .conn
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .and_then(|mut st| st.query_map([], |r| r.get(0))?.collect())
        .unwrap_or_default();
    let mut want = fmt.tables.clone();
    want.sort();
    for t in want.iter().filter(|t| !have.contains(t)) {
        errs.push(format!("{p}: table {t} missing"));
    }
    for t in have.iter().filter(|t| !want.contains(t)) {
        errs.push(format!("{p}: table {t} is not in the {} format", f.kind));
    }
    for t in want.iter().filter(|t| have.contains(t)) {
        let got: Vec<(String, String)> = f
            .conn
            .prepare(&format!("PRAGMA table_info(\"{t}\")"))
            .and_then(|mut st| st.query_map([], |r| Ok((r.get::<_, String>(1)?, r.get::<_, String>(2)?.to_uppercase())))?.collect())
            .unwrap_or_default();
        let exp: Vec<(String, String)> = s.columns(t).into_iter().map(|(c, ty, _)| (c, ty)).collect();
        if got != exp {
            errs.push(format!("{p}: table {t} has columns {got:?}, the schema says {exp:?}"));
        }
    }
    if let (Some(max), Ok(md)) = (fmt.max_bytes, std::fs::metadata(path)) {
        if md.len() > max {
            errs.push(format!("{p}: {} bytes, over the {max} a {} file may hold", md.len(), f.kind));
        }
    }
    if let (Some(max), true) = (fmt.max_attachment_bytes, have.iter().any(|t| t == "attachment")) {
        let big: Vec<(String, i64)> = f
            .conn
            .prepare("SELECT name, size FROM attachment WHERE size > ?1")
            .and_then(|mut st| st.query_map([max as i64], |r| Ok((r.get(0)?, r.get(1)?)))?.collect())
            .unwrap_or_default();
        errs.extend(big.into_iter().map(|(n, z)| format!("{p}: attachment {n} is {z} bytes, over {max}")));
    }
    if errs.is_empty() && !s.behaviours.is_empty() {
        let known = s.behaviours.keys().cloned().collect::<Vec<_>>().join(", ");
        for (nid, b) in behaviours_of(&f) {
            if !s.behaviours.contains_key(&b) {
                errs.push(format!("{p}: {nid}: behaviour {b:?} is none the schema knows ({known})"));
            }
        }
    }
    errs
}

/// (node, behaviour) of every block a file holds: a node file's block table, and the block of every node body a
/// release (release_node) or a design (design_node) holds; as tools/tndb.py behaviours_of.
pub fn behaviours_of(f: &DesignFile) -> Vec<(String, String)> {
    let rows = |sql: &str| -> Vec<(String, Option<String>)> {
        f.conn
            .prepare(sql)
            .and_then(|mut st| st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?)))?.collect())
            .unwrap_or_default()
    };
    match f.kind.as_str() {
        "node" => rows(r#"SELECT "id", "behaviour" FROM block"#).into_iter().filter_map(|(n, b)| b.map(|b| (n, b))).collect(),
        "release" | "design" => {
            let sql = if f.kind == "release" { r#"SELECT "id", "content" FROM release_node"# } else { r#"SELECT "id", "content" FROM design_node"# };
            let mut out = Vec::new();
            for (nid, content) in rows(sql) {
                let Some(x) = content.and_then(|c| serde_json::from_str::<serde_json::Value>(&c).ok()) else { continue };
                let body = match &x["body"] {
                    serde_json::Value::String(t) => serde_json::from_str::<serde_json::Value>(t).unwrap_or_default(),
                    v => v.clone(),
                };
                for b in body["block"].as_array().into_iter().flatten() {
                    if let Some(beh) = b.get(3).and_then(|v| v.as_str()) {
                        out.push((nid.clone(), beh.to_string()));
                    }
                }
            }
            out
        }
        _ => Vec::new(),
    }
}

/// One cell, as the reader hands it on.
#[derive(Debug, Clone, PartialEq)]
pub enum Cell {
    Null,
    Integer(i64),
    Real(f64),
    Text(String),
    Blob(Vec<u8>),
}

impl DesignFile {
    /// Every row of one of the file's tables, in the schema's column order.
    pub fn rows(&self, table: &str, s: &Schema) -> Result<Vec<Vec<Cell>>, FormatError> {
        if !s.formats[&self.kind].tables.iter().any(|t| t == table) {
            return err(format!("a {} file has no table {table}", self.kind));
        }
        let cols = s.columns(table);
        let sql = format!(
            "SELECT {} FROM \"{table}\"",
            cols.iter().map(|c| format!("\"{}\"", c.0)).collect::<Vec<_>>().join(", ")
        );
        let mut st = self.conn.prepare(&sql).map_err(|e| FormatError(format!("{table}: {e}")))?;
        let n = cols.len();
        let rows = st
            .query_map([], |r| {
                (0..n)
                    .map(|i| {
                        Ok(match r.get_ref(i)? {
                            ValueRef::Null => Cell::Null,
                            ValueRef::Integer(v) => Cell::Integer(v),
                            ValueRef::Real(v) => Cell::Real(v),
                            ValueRef::Text(v) => Cell::Text(String::from_utf8_lossy(v).into_owned()),
                            ValueRef::Blob(v) => Cell::Blob(v.to_vec()),
                        })
                    })
                    .collect::<Result<Vec<_>, _>>()
            })
            .and_then(|it| it.collect::<Result<Vec<_>, _>>())
            .map_err(|e| FormatError(format!("{table}: {e}")))?;
        Ok(rows)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("trinetra-design-{}-{name}", std::process::id()));
        let _ = std::fs::remove_file(&d);
        d
    }

    fn make(path: &Path, kind: &str, version: &str, s: &Schema) -> Connection {
        let c = Connection::open(path).unwrap();
        for st in s.ddl(kind).unwrap() {
            c.execute(&st, []).unwrap();
        }
        for (k, v) in [("format", kind), ("format_version", version), ("id", "t"), ("written_by", "test")] {
            c.execute("INSERT INTO meta VALUES (?1, ?2)", [k, v]).unwrap();
        }
        c
    }

    #[test]
    fn the_sql_is_what_tools_tndb_py_writes() {
        let s = Schema::embedded().unwrap();
        let committed = include_str!("../../../../design/ddl.sql");
        assert_eq!(s.ddl_sql(), committed, "design/ddl.sql is not what this reader makes: run tools/tndb.py gen");
    }

    #[test]
    fn a_file_of_every_kind_checks_clean_and_reads_back() {
        let s = Schema::embedded().unwrap();
        for kind in s.formats.keys() {
            let p = tmp(&format!("{kind}.tndb"));
            drop(make(&p, kind, &s.formats[kind].version.to_string(), &s));
            assert_eq!(check(&p, &s), Vec::<String>::new(), "{kind}");
            let f = open(&p, Some(kind), &s).unwrap();
            assert_eq!(f.meta["id"], "t");
            std::fs::remove_file(&p).unwrap();
        }
    }

    #[test]
    fn a_node_reads_its_rows_and_a_big_picture_is_named() {
        let s = Schema::embedded().unwrap();
        let p = tmp("pic.node.tndb");
        let c = make(&p, "node", &s.formats["node"].version.to_string(), &s);
        c.execute("INSERT INTO content VALUES ('spec', 'symbol', 't_epoch', 'spec:seed_content.toml')", []).unwrap();
        c.execute("INSERT INTO attachment VALUES ('big.png', 'image/png', 600000, x'00')", []).unwrap();
        drop(c);
        let f = open(&p, Some("node"), &s).unwrap();
        let rows = f.rows("content", &s).unwrap();
        assert_eq!(rows[0][2], Cell::Text("t_epoch".into()));
        assert!(f.rows("group_info", &s).is_err());
        drop(f);
        assert!(check(&p, &s).iter().any(|e| e.contains("attachment big.png is 600000 bytes")));
        std::fs::remove_file(&p).unwrap();
    }

    #[test]
    fn a_wrong_kind_an_older_and_a_newer_file_are_named() {
        let s = Schema::embedded().unwrap();
        let p = tmp("v.node.tndb");
        let v = s.formats["node"].version;
        drop(make(&p, "node", &v.to_string(), &s));
        assert!(open(&p, Some("group"), &s).unwrap_err().0.contains("a node file, not a group file"));
        let mut newer = s.clone();
        newer.formats.get_mut("node").unwrap().version = v + 1;
        assert!(open(&p, None, &newer).unwrap_err().0.contains(&format!("older than this program's {}", v + 1)));
        let mut older = s.clone();
        older.formats.get_mut("node").unwrap().version = 0;
        assert!(open(&p, None, &older).unwrap_err().0.contains("newer than this program's 0"));
        std::fs::remove_file(&p).unwrap();
    }

    #[test]
    fn a_behaviour_the_schema_does_not_know_is_named() {
        let s = Schema::embedded().unwrap();
        for b in ["method", "children", "stated", "lookup", "open", "evidence", "closure", "built-in"] {
            assert!(s.behaviours.contains_key(b), "{b}");
        }
        let p = tmp("beh.node.tndb");
        let c = make(&p, "node", &s.formats["node"].version.to_string(), &s);
        c.execute("INSERT INTO block VALUES ('n', 'p', 'subsystem', 'evidence', NULL, NULL)", []).unwrap();
        drop(c);
        assert_eq!(check(&p, &s), Vec::<String>::new());
        Connection::open(&p).unwrap().execute("UPDATE block SET behaviour = 'magic'", []).unwrap();
        assert!(check(&p, &s).iter().any(|e| e.contains("n: behaviour \"magic\" is none the schema knows")));
        std::fs::remove_file(&p).unwrap();
        let d = tmp("beh.design.tndb");
        let c = make(&d, "design", &s.formats["design"].version.to_string(), &s);
        let body = r#"{"body":{"block":[["n","p","system","closure",null,null]]}}"#;
        c.execute("INSERT INTO design_node VALUES ('n', 'g', NULL, '2', 'leaf', 'N', ?1, 'g 0.1')", [body]).unwrap();
        drop(c);
        assert_eq!(check(&d, &s), Vec::<String>::new());
        Connection::open(&d).unwrap().execute("UPDATE design_node SET content = replace(content, 'closure', 'magic')", []).unwrap();
        assert!(check(&d, &s).iter().any(|e| e.contains("behaviour \"magic\"")));
        std::fs::remove_file(&d).unwrap();
    }

    #[test]
    fn a_missing_table_and_a_stray_one_are_named() {
        let s = Schema::embedded().unwrap();
        let p = tmp("torn.node.tndb");
        let c = make(&p, "node", &s.formats["node"].version.to_string(), &s);
        c.execute("DROP TABLE fixture", []).unwrap();
        c.execute("CREATE TABLE extra (x TEXT)", []).unwrap();
        drop(c);
        let e = check(&p, &s);
        assert!(e.iter().any(|x| x.contains("table fixture missing")));
        assert!(e.iter().any(|x| x.contains("table extra is not in the node format")));
        std::fs::remove_file(&p).unwrap();
    }

    /// A format-1 file as 1.0.0 wrote it: today's tables less those format 2 added.
    fn old_node(p: &Path, s: &Schema) -> Connection {
        let c = make(p, "node", "1", s);
        for t in ["block", "port", "loop", "closure", "key_signature"] {
            c.execute(&format!("DROP TABLE \"{t}\""), []).unwrap();
        }
        c.execute("INSERT INTO node VALUES ('gd_1', 'sheet', 'env', 's', '2', 'leaf', 'Aerodynamic torque', 'draft', 'Asha', 1)", []).unwrap();
        c.execute("INSERT INTO content VALUES ('code', 'pseudocode', 'fn f(x: real) -> y: real\n  y = x\nend', 'spec')", []).unwrap();
        c.execute("INSERT INTO output VALUES ('tau', 'N m', 0.0, 1e-3, 'none', 'cap')", []).unwrap();
        c.execute("INSERT INTO signature VALUES ('author', 'Asha', '2026-10-01', 'ready')", []).unwrap();
        c
    }

    #[test]
    fn an_old_file_upgrades_with_nothing_dropped_and_a_copy_kept() {
        let s = Schema::embedded().unwrap();
        let p = tmp("old.node.tndb");
        let _ = std::fs::remove_file(p.with_file_name("trinetra-design-old.bak"));
        drop(old_node(&p, &s));
        assert!(open(&p, None, &s).unwrap_err().0.contains("older than this program's"));
        let before: Vec<String> = ["node", "content", "output", "signature"].iter().map(|t| {
            let c = Connection::open(&p).unwrap();
            let n: i64 = c.query_row(&format!("SELECT count(*) FROM \"{t}\""), [], |r| r.get(0)).unwrap();
            format!("{t}:{n}")
        }).collect();
        let u = write::upgrade(&p, Some("node"), &s).unwrap();
        assert_eq!(u.from, Some(1));
        let backup = u.backup.unwrap();
        assert!(backup.is_file() && backup.to_string_lossy().ends_with(".v1.bak"));
        assert_eq!(check(&p, &s), Vec::<String>::new());
        let f = open(&p, Some("node"), &s).unwrap();
        let after: Vec<String> = ["node", "content", "output", "signature"].iter().map(|t| format!("{t}:{}", f.rows(t, &s).unwrap().len())).collect();
        assert_eq!(before, after);
        assert_eq!(f.rows("output", &s).unwrap()[0][3], Cell::Real(1e-3));
        // the copy is the file as it was, and the two differ only by what was added
        let mut s1 = s.clone();
        s1.formats.get_mut("node").unwrap().version = 1;
        s1.formats.get_mut("node").unwrap().tables.retain(|t| !["block", "port", "loop", "closure", "key_signature"].contains(&t.as_str()));
        let old = open(&backup, Some("node"), &s1).unwrap();
        let mut f1 = open(&p, Some("node"), &s).unwrap();
        f1.kind = "node".into();
        assert_eq!(compare::compare(&old, &DesignFile { kind: "node".into(), meta: f1.meta.clone(), conn: Connection::open(&p).unwrap() }, &s1, true).unwrap(), vec![]);
        assert_eq!(write::upgrade(&p, None, &s).unwrap(), write::Upgraded { from: None, backup: None }, "a current file is left alone");
        let _ = std::fs::remove_file(&p);
        let _ = std::fs::remove_file(&backup);
    }

    #[test]
    fn a_new_file_is_made_whole_and_its_content_hash_moves_with_its_content() {
        let s = Schema::embedded().unwrap();
        let p = tmp("made.node.tndb");
        write::create(&p, "node", "gd_1", &s, |c| {
            write::insert(c, "block", &[vec![Cell::Text("gd_1".into()), Cell::Text("gd".into()), Cell::Text("system".into()),
                Cell::Text("method".into()), Cell::Text("Asha".into()), Cell::Null]], &s)
        }).unwrap();
        assert!(write::create(&p, "node", "gd_1", &s, |_| Ok(())).unwrap_err().0.contains("never overwritten"));
        assert_eq!(check(&p, &s), Vec::<String>::new());
        let f = open(&p, Some("node"), &s).unwrap();
        assert_eq!(f.meta["written_by"], write::PROGRAM);
        let h1 = content::content_hash(&f, &s).unwrap();
        drop(f);
        // a comment is not content; a port is
        let c = Connection::open(&p).unwrap();
        c.execute("INSERT INTO comment VALUES ('1', 'now', 'Ravi', 'gd_1', NULL, 'why?', 0)", []).unwrap();
        assert_eq!(content::content_hash(&open(&p, None, &s).unwrap(), &s).unwrap(), h1);
        c.execute("INSERT INTO port VALUES ('tau', 'out', 'number', 'achieved', 'estimated', NULL, NULL, NULL, NULL)", []).unwrap();
        assert_ne!(content::content_hash(&open(&p, None, &s).unwrap(), &s).unwrap(), h1);
        let _ = std::fs::remove_file(&p);
    }
}
