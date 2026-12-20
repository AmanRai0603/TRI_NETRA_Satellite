//! The page (design/js/tncontent.js, with sql.js) and this library compute the same content hash of
//! the same file, whatever its cells hold: reals that print alike in no two languages, a negative
//! zero, text beyond ASCII, a blob, a null. Skipped when Node is not installed.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use std::process::Command;
use trinetra_design::{content, open, write, Cell, Schema};

#[test]
fn the_page_and_the_application_hash_a_file_alike() {
    let s = Schema::embedded().unwrap();
    let p = std::env::temp_dir().join(format!("content-cross-{}.node.tndb", std::process::id()));
    let _ = std::fs::remove_file(&p);
    write::create(&p, "node", "gd_1", &s, |c| {
        write::insert(c, "output", &[vec![Cell::Text("tau".into()), Cell::Text("N m".into()), Cell::Real(0.1), Cell::Real(-0.0),
            Cell::Text("µ-limit ≥ 0".into()), Cell::Null]], &s)?;
        write::insert(c, "attachment", &[vec![Cell::Text("a.png".into()), Cell::Text("image/png".into()), Cell::Integer(3), Cell::Blob(vec![0, 7, 255])]], &s)?;
        write::insert(c, "port", &[vec![Cell::Text("tau".into()), Cell::Text("out".into()), Cell::Text("number".into()), Cell::Text("open".into()),
            Cell::Text("estimated".into()), Cell::Text("<=".into()), Cell::Null, Cell::Null, Cell::Null]], &s)?;
        write::insert(c, "fixture", &[vec![Cell::Text("c1".into()), Cell::Text("{}".into()), Cell::Text("1e-300".into()), Cell::Real(1e-300),
            Cell::Text("Wertz 1978".into()), Cell::Integer(1)]], &s)
    }).unwrap();
    let mine = content::content_hash(&open(&p, Some("node"), &s).unwrap(), &s).unwrap();
    let cli = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../design/js/tncontent_cli.mjs");
    let Ok(o) = Command::new("node").arg(cli).arg(&p).output() else {
        eprintln!("node is not installed: skipped");
        return;
    };
    assert!(o.status.success(), "{}", String::from_utf8_lossy(&o.stderr));
    assert_eq!(String::from_utf8_lossy(&o.stdout).trim(), mine);
    let _ = std::fs::remove_file(&p);
}

#[test]
fn the_page_and_the_application_read_a_nodes_learn_rows_alike() {
    let s = Schema::embedded().unwrap();
    let p = std::env::temp_dir().join(format!("learn-cross-{}.node.tndb", std::process::id()));
    let _ = std::fs::remove_file(&p);
    let t = |x: &str| Cell::Text(x.into());
    write::create(&p, "node", "gm_0", &s, |c| {
        write::insert(c, "content", &[
            vec![t("explain"), t("simply"), t("Each coil pushes on Earth's field ≥ so hard."), t("typed")],
            vec![t("relation"), t("latex"), t("m = N \\, I \\, A"), t("typed")],
            vec![t("assumptions"), t(""), t("[]"), t("typed")],
            vec![t("validity"), t(""), t("[{\"input\":\"current\",\"from\":\"0\",\"to\":\"0.3\"}]"), t("typed")],
            vec![t("explain"), t("worked_example"), t("  "), t("typed")],
            vec![t("explain"), t("simply"), t("Written again: the last one holds."), t("typed")],
        ], &s)?;
        write::insert(c, "fixture", &[vec![t("v1"), t("{}"), t("1"), Cell::Real(1e-9), t("by hand"), Cell::Integer(1)]], &s)
    }).unwrap();
    let mine: Vec<(String, Option<String>, bool)> = content::learn_of_node(&open(&p, Some("node"), &s).unwrap(), &s).unwrap()
        .into_iter().map(|l| { let g = l.is_gap(); (l.row.key, l.value, g) }).collect();
    let cli = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../design/js/tncontent_cli.mjs");
    let Ok(o) = Command::new("node").arg(cli).arg("learn").arg(&p).output() else {
        eprintln!("node is not installed: skipped");
        return;
    };
    assert!(o.status.success(), "{}", String::from_utf8_lossy(&o.stderr));
    let theirs: Vec<(String, Option<String>, bool)> = serde_json::from_slice(&o.stdout).unwrap();
    assert_eq!(mine, theirs);
    let gap = |k: &str| mine.iter().find(|x| x.0 == k).unwrap().2;
    assert!(!gap("explain.simply") && !gap("relation.latex") && !gap("validity") && !gap("fixtures"));
    assert!(gap("assumptions") && gap("explain.worked_example") && gap("code.pseudocode"));
    assert_eq!(mine.iter().find(|x| x.0 == "explain.simply").unwrap().1.as_deref(), Some("Written again: the last one holds."));
    let _ = std::fs::remove_file(&p);
}
