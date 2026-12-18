//! A sealed flight image (.tnfsw) signed with a person's key (S8.9): the signature goes in the image's own `key_signature`
//! table, covers the image's content (flight_image, flight_file, flight_check), and is checked through the registry of the
//! drive's group files. Tests use the example group's test keys (tests/fixtures/example_group/README.md has their
//! passphrases); a key that is not registered anywhere is refused by name, and an image that changed after signing is named.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use std::path::{Path, PathBuf};
use std::process::Command;
use trinetra_design::chain::{self, Signing};
use trinetra_design::keys::{self, SealedKey};
use trinetra_design::{open, write, Cell, Schema};

fn example() -> PathBuf { Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../tests/fixtures/example_group") }

fn key(name: &str) -> SealedKey {
    keys::read_key(&std::fs::read_to_string(example().join("keys").join(format!("{name}.tnkey"))).unwrap()).unwrap()
}

fn t(x: &str) -> Cell { Cell::Text(x.into()) }

/// A small image: the three tables a seal writes.
fn image(dir: &Path, s: &Schema) -> PathBuf {
    let p = dir.join("design-today.posix.tnfsw");
    write::create(&p, "flight_image", "today.posix", s, |c| {
        write::insert(c, "flight_image", &[vec![t("posix"), t("today"), t("fp"), t("trinetra-fsw-c/1.0.0 (adcs-fswcfg/1) alg 0123456789abcdef"), t("gcc"), t("2026-12-07T00:00:00Z"), t("me"), t("ab")]], s)?;
        write::insert(c, "flight_file", &[vec![t("fsw/a.c"), t("cd"), Cell::Blob(b"int a;".to_vec())]], s)?;
        write::insert(c, "flight_check", &[vec![t("vectors"), Cell::Integer(1), t("ok")]], s)
    }).unwrap();
    p
}

fn registry(s: &Schema) -> Vec<keys::Registered> {
    let g = example().join("groups/fdir/fdir.group.tndb");
    chain::registry(&open(&g, Some("group"), s).unwrap(), s).unwrap()
}

fn tmp(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("flight-sign-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

#[test]
fn an_image_signed_by_a_registered_key_verifies_and_a_changed_one_is_named() {
    let s = Schema::embedded().unwrap();
    let d = tmp("ok");
    let p = image(&d, &s);
    let sk = keys::unlock(&key("test_owner"), "test-only owner passphrase").unwrap();
    chain::sign_file(&p, &sk, &Signing { signer: "Test Owner", role: "subsystem engineer", revision: 0, at: "2026-12-07T10:00:00Z", statement: "the flight image" }, &s).unwrap();
    let v = chain::verify_file(&open(&p, Some("flight_image"), &s).unwrap(), &registry(&s), &s).unwrap();
    assert_eq!(v.len(), 1);
    assert_eq!(v[0].problem, None, "{v:?}");
    // the image changes after it was signed: the signature no longer holds, by name
    let c = rusqlite::Connection::open(&p).unwrap();
    c.execute("UPDATE flight_check SET note = 'changed'", []).unwrap();
    drop(c);
    let v = chain::verify_file(&open(&p, Some("flight_image"), &s).unwrap(), &registry(&s), &s).unwrap();
    assert!(v[0].problem.as_ref().unwrap().contains("changed since"), "{v:?}");
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn a_signature_made_elsewhere_is_checked_before_it_is_recorded_and_a_stranger_is_refused_by_name() {
    let s = Schema::embedded().unwrap();
    let d = tmp("accept");
    let p = image(&d, &s);
    let reg = registry(&s);
    let hash = trinetra_design::content::content_hash(&open(&p, Some("flight_image"), &s).unwrap(), &s).unwrap();
    let st = |signer: &str, role: &str| keys::Statement { role: role.into(), signer: signer.into(), revision: 0, content_hash: hash.clone(), at: "2026-12-07T10:00:00Z".into(), statement: "the flight image".into() };
    // the page's way: the statement is signed by the person's key in the browser; the app checks it, then records it
    let owner = keys::unlock(&key("test_owner"), "test-only owner passphrase").unwrap();
    let a = st("Test Owner", "subsystem engineer");
    chain::accept_signature(&p, &reg, &a, &keys::fingerprint(&owner.verifying_key().to_bytes()), &keys::sign(&owner, &a), &s).unwrap();
    assert_eq!(chain::verify_file(&open(&p, Some("flight_image"), &s).unwrap(), &reg, &s).unwrap()[0].problem, None);
    // a key registered nowhere in the drive
    let stranger = keys::seal("Test Stranger", &[7u8; 32], "test-only stranger passphrase", 1000).unwrap();
    let sk = keys::unlock(&stranger, "test-only stranger passphrase").unwrap();
    let b = st("Test Stranger", "node engineer");
    let e = chain::accept_signature(&p, &reg, &b, &stranger.fingerprint, &keys::sign(&sk, &b), &s).unwrap_err();
    assert!(e.0.contains("Test Stranger is not registered"), "{e}");
    // a registered person who says a role they do not hold
    let c = st("Test Engineer", "subsystem engineer");
    let eng = keys::unlock(&key("test_engineer"), "test-only engineer passphrase").unwrap();
    let e = chain::accept_signature(&p, &reg, &c, &keys::fingerprint(&eng.verifying_key().to_bytes()), &keys::sign(&eng, &c), &s).unwrap_err();
    assert!(e.0.contains("registered as node engineer"), "{e}");
    // a signature over content the image does not hold
    let mut stale = st("Test Owner", "subsystem engineer");
    stale.content_hash = "00".repeat(32);
    let e = chain::accept_signature(&p, &reg, &stale, &keys::fingerprint(&owner.verifying_key().to_bytes()), &keys::sign(&owner, &stale), &s).unwrap_err();
    assert!(e.0.contains("not what the image holds"), "{e}");
    // only the one good signature was recorded
    assert_eq!(open(&p, Some("flight_image"), &s).unwrap().rows("key_signature", &s).unwrap().len(), 1);
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn tndb_signs_and_verifies_an_image() {
    let s = Schema::embedded().unwrap();
    let d = tmp("cli");
    let p = image(&d, &s);
    let tndb = env!("CARGO_BIN_EXE_tndb");
    let group = example().join("groups/fdir/fdir.group.tndb");
    let keyfile = example().join("keys/test_owner.tnkey");
    let unsigned = Command::new(tndb).args(["verify-image"]).arg(&p).arg("--group").arg(&group).output().unwrap();
    assert!(!unsigned.status.success(), "an unsigned image does not verify");
    assert!(String::from_utf8_lossy(&unsigned.stderr).contains("not signed"), "{}", String::from_utf8_lossy(&unsigned.stderr));
    // a wrong passphrase opens nothing
    let bad = Command::new(tndb).arg("sign-image").arg(&p).arg("--key").arg(&keyfile).args(["--role", "subsystem engineer", "--group"]).arg(&group)
        .env("TNDB_PASSPHRASE", "not the passphrase").output().unwrap();
    assert!(!bad.status.success());
    assert!(String::from_utf8_lossy(&bad.stderr).contains("does not open"), "{}", String::from_utf8_lossy(&bad.stderr));
    let ok = Command::new(tndb).arg("sign-image").arg(&p).arg("--key").arg(&keyfile).args(["--role", "subsystem engineer", "--group"]).arg(&group)
        .env("TNDB_PASSPHRASE", "test-only owner passphrase").output().unwrap();
    assert!(ok.status.success(), "{}", String::from_utf8_lossy(&ok.stderr));
    let v = Command::new(tndb).arg("verify-image").arg(&p).arg("--group").arg(&group).output().unwrap();
    assert!(v.status.success(), "{}", String::from_utf8_lossy(&v.stderr));
    assert!(String::from_utf8_lossy(&v.stdout).contains("Test Owner"), "{}", String::from_utf8_lossy(&v.stdout));
    // the same key as a role it does not hold is refused, and nothing more is recorded
    let wrong = Command::new(tndb).arg("sign-image").arg(&p).arg("--key").arg(&keyfile).args(["--role", "node engineer", "--group"]).arg(&group)
        .env("TNDB_PASSPHRASE", "test-only owner passphrase").output().unwrap();
    assert!(!wrong.status.success());
    assert_eq!(open(&p, Some("flight_image"), &s).unwrap().rows("key_signature", &s).unwrap().len(), 1);
    let _ = std::fs::remove_dir_all(&d);
}
