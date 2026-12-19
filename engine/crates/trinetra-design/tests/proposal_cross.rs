//! The page (design/js/tnproposal.js, with sql.js and Web Crypto) and this library write and read the
//! same proposals: one written here reads in the page as it was written, one written in the page
//! reads here, a tampered one is refused by both, and both take the same fingerprint of a design.
//! Skipped when Node is not installed.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use rusqlite::Connection;
use std::process::Command;
use trinetra_design::keys::{seal, unlock};
use trinetra_design::proposal::{self, Change, Impact, Proposal};
use trinetra_design::{write, Cell, Schema};

fn node(args: &[&str]) -> Option<(bool, String)> {
    let cli = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../design/js/tnproposal_cli.mjs");
    let o = Command::new("node").arg(cli).args(args).output().ok()?;
    Some((o.status.success(), String::from_utf8_lossy(&o.stdout).trim().to_string()))
}

fn example(public_b64: &str, fp: &str, author: &str) -> Proposal {
    Proposal {
        id: proposal::new_id(fp, "2026-12-19T11:05:00Z").unwrap(), title: "Sun sensor noise".into(), author: author.into(),
        author_key: public_b64.into(), author_fingerprint: fp.into(), base_fingerprint: "cd".repeat(32), version: 1, previous: String::new(),
        reviewer: "Aman".into(), at: "2026-12-19T11:05:00Z".into(), summary: "A measured noise, with its source ≥ 2026".into(),
        changes: vec![
            Change { kind: "node_revision".into(), target: "sen_css_noise".into(), field: "value".into(), before: "0.5".into(), after: "0.35".into(), note: "bench test".into() },
            Change { kind: "case".into(), target: "detumble_low_sun".into(), field: String::new(), before: String::new(), after: r#"{"base":"detumble"}"#.into(), note: String::new() },
        ],
        impact: vec![Impact { aspect: "node".into(), target: "est_ekf".into(), detail: "reads the noise".into() }],
    }
}

#[test]
fn the_page_and_the_application_write_and_read_the_same_proposals() {
    let s = Schema::embedded().unwrap();
    let d = std::env::temp_dir().join(format!("proposal-cross-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    let k = seal("Asha Rao", &[11u8; 32], "a long enough passphrase", 2000).unwrap();
    let sk = unlock(&k, "a long enough passphrase").unwrap();
    let p = example(&k.public_key, &k.fingerprint, "Asha Rao");
    // written here, read in the page
    let mine = d.join("here.tnproposal");
    let h = proposal::write(&mine, &p, &sk, &s).unwrap();
    let Some((ok, out)) = node(&["read", mine.to_str().unwrap()]) else {
        eprintln!("node is not installed: skipped");
        return;
    };
    assert!(ok, "{out}");
    let v: serde_json::Value = serde_json::from_str(&out).unwrap();
    assert_eq!(v["hash"], h);
    let back: Proposal = serde_json::from_value(v["proposal"].clone()).unwrap();
    assert_eq!(back, p);
    // written in the page, read here
    let kj = serde_json::json!({"name": k.name, "public_key": k.public_key, "fingerprint": k.fingerprint, "kdf_iterations": k.kdf_iterations,
        "salt": k.salt, "nonce": k.nonce, "sealed_private": k.sealed_private}).to_string();
    let mut v2 = p.clone();
    v2.version = 2;
    v2.previous = h.clone();
    let theirs = d.join("page.tnproposal");
    let (ok, h2) = node(&["write", theirs.to_str().unwrap(), &kj, "a long enough passphrase", &serde_json::to_string(&v2).unwrap()]).unwrap();
    assert!(ok, "{h2}");
    let (b2, h2r) = proposal::read(&theirs, &s).unwrap();
    assert_eq!(b2, v2);
    assert_eq!(h2, h2r);
    proposal::follows(&back, &h, &b2).unwrap();
    // tampered after the stamp: refused by both
    let bad = d.join("bad.tnproposal");
    std::fs::copy(&theirs, &bad).unwrap();
    Connection::open(&bad).unwrap().execute("UPDATE proposal SET \"reviewer\" = 'Someone else'", []).unwrap();
    assert!(proposal::read(&bad, &s).unwrap_err().0.contains("changed after it was stamped"));
    let (ok, why) = node(&["read", bad.to_str().unwrap()]).unwrap();
    assert!(!ok && why.contains("changed after it was stamped"), "{why}");
    // the page refuses to stamp with a key that is not the author's
    let other = seal("Kiran", &[12u8; 32], "a long enough passphrase", 2000).unwrap();
    let oj = serde_json::json!({"name": other.name, "public_key": other.public_key, "fingerprint": other.fingerprint, "kdf_iterations": other.kdf_iterations,
        "salt": other.salt, "nonce": other.nonce, "sealed_private": other.sealed_private}).to_string();
    let (ok, why) = node(&["write", d.join("x.tnproposal").to_str().unwrap(), &oj, "a long enough passphrase", &serde_json::to_string(&p).unwrap()]).unwrap();
    assert!(!ok && why.contains("not Asha Rao's key"), "{why}");
    // the same design fingerprint in both
    let des = d.join("design.tndb");
    let n = s.columns("edge").len();
    let row: Vec<Cell> = [Cell::Text("a".into()), Cell::Text("b".into()), Cell::Real(0.1)].into_iter().chain(std::iter::repeat(Cell::Null)).take(n).collect();
    write::create(&des, "design", "test", &s, |c| write::insert(c, "edge", &[row], &s)).unwrap();
    let (ok, fp) = node(&["fingerprint", des.to_str().unwrap()]).unwrap();
    assert!(ok, "{fp}");
    assert_eq!(fp, proposal::design_fingerprint(&des, &s).unwrap());
    let _ = std::fs::remove_dir_all(&d);
}
