//! Signatures on files, checked through the chain (docs/OPERATING_2_0.md §14; rules R01, R02).
//!
//! - [`registry`] reads who may sign from a group file (its `member_key` table): the programme
//!   file registers the system engineer, the subsystem engineers and the deputies; each group file
//!   registers its node engineers and checkers.
//! - [`sign_file`] adds a signature to a file's `key_signature` table: the content hash of what the
//!   file holds now, signed with the person's key.
//! - [`verify_file`] checks every signature on a file: the signer is registered in the role they
//!   signed as (R01, one writer per file: only the assigned writer's role may sign it), the key is
//!   the registered one, the signature is theirs (R02), and the content is still what was signed.
//! - [`reviewers`], [`add_reviewer`] and [`verify_seal`] (3.0.0, docs/PLAN_3_0.md D2): the
//!   programme file's reviewers list, checked from the programme manager it registers; a reviewer
//!   added only by the programme manager or a reviewer already on it; and a seal of a group, or the
//!   release of a design, refused unless a design reviewer on the list made it (R01, R09).
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::keys::{check_chain, check_reviewer_seal, fingerprint, sign, sign_reviewer, verify_reviewers, KeyError, Registered, Reviewer, ReviewerVerdict, Statement};
use crate::{content, open, write, Cell, DesignFile, FormatError, Schema};
use ed25519_dalek::SigningKey;
use rusqlite::Connection;
use std::path::Path;

fn text(c: &Cell) -> String {
    match c { Cell::Text(t) => t.clone(), Cell::Integer(i) => i.to_string(), Cell::Real(r) => r.to_string(), _ => String::new() }
}

/// Who a group file registers, from its `member_key` table.
pub fn registry(group: &DesignFile, s: &Schema) -> Result<Vec<Registered>, FormatError> {
    Ok(group.rows("member_key", s)?.iter().map(|r| Registered {
        name: text(&r[0]), role: text(&r[1]), public_key: text(&r[2]),
        deputy_of: Some(text(&r[4])).filter(|d| !d.is_empty()),
    }).collect())
}

/// Who signs, as what, and what they say: everything of a signature but the content it covers.
#[derive(Debug, Clone)]
pub struct Signing<'a> {
    pub signer: &'a str,
    pub role: &'a str,
    /// the file's revision the person signs (0 for a file that keeps none)
    pub revision: i64,
    pub at: &'a str,
    pub statement: &'a str,
}

/// Sign what a file holds now: a row in its `key_signature` table.
pub fn sign_file(path: &Path, key: &SigningKey, w: &Signing, s: &Schema) -> Result<Statement, FormatError> {
    let f = open(path, None, s)?;
    let revision = w.revision;
    let st = Statement { role: w.role.into(), signer: w.signer.into(), revision, content_hash: content::content_hash(&f, s)?, at: w.at.into(), statement: w.statement.into() };
    drop(f);
    record(path, &st, &fingerprint(&key.verifying_key().to_bytes()), &sign(key, &st), s)?;
    Ok(st)
}

/// Add a signature row to a file's `key_signature` table, as it is: nothing is checked here.
fn record(path: &Path, st: &Statement, key_fingerprint: &str, signature: &str, s: &Schema) -> Result<(), FormatError> {
    let f = open(path, None, s)?;
    let n = f.rows("key_signature", s)?.len() as i64 + 1;
    drop(f);
    let c = Connection::open(path).map_err(|e| FormatError(format!("{}: {e}", path.display())))?;
    write::insert(&c, "key_signature", &[vec![Cell::Integer(n), Cell::Text(st.role.clone()), Cell::Text(st.signer.clone()),
        Cell::Text(key_fingerprint.into()), Cell::Integer(st.revision), Cell::Text(st.content_hash.clone()),
        Cell::Text(st.at.clone()), Cell::Text(st.statement.clone()), Cell::Text(signature.into())]], s)
}

/// A signature made elsewhere (the page signs with the person's key in the browser) on a file: recorded only when it holds.
/// The statement's content hash is what the file holds now, the signer is registered in `reg` in the role they say (or as
/// that role's deputy), and the signature is theirs; otherwise it is refused by name and nothing is written.
pub fn accept_signature(path: &Path, reg: &[Registered], st: &Statement, key_fingerprint: &str, signature: &str, s: &Schema) -> Result<(), FormatError> {
    let now = content::content_hash(&open(path, None, s)?, s)?;
    if st.content_hash != now {
        return Err(FormatError(format!("{} signed content that is not what the image holds now (the image changed, or the signature is of another file)", st.signer)));
    }
    check_chain(reg, st, signature, key_fingerprint).map_err(|e| FormatError(e.0))?;
    record(path, st, key_fingerprint, signature, s)
}

/// Who a drive registers: the `member_key` rows of every group file given, together.
pub fn registry_of(groups: &[std::path::PathBuf], s: &Schema) -> Result<Vec<Registered>, FormatError> {
    let mut all: Vec<Registered> = Vec::new();
    for g in groups {
        all.extend(registry(&open(g, Some("group"), s)?, s)?);
    }
    Ok(all)
}

/// One signature's verdict.
#[derive(Debug, PartialEq)]
pub struct Verdict {
    pub n: i64,
    pub signer: String,
    pub role: String,
    /// None: it holds; Some(why): it does not
    pub problem: Option<String>,
}

/// Check every signature on a file against a registry. A signature over content the file no longer
/// holds is named as such: the file changed after it was signed.
pub fn verify_file(f: &DesignFile, reg: &[Registered], s: &Schema) -> Result<Vec<Verdict>, FormatError> {
    let now = content::content_hash(f, s)?;
    Ok(f.rows("key_signature", s)?.iter().map(|r| {
        let n = match r[0] { Cell::Integer(i) => i, _ => 0 };
        let st = Statement { role: text(&r[1]), signer: text(&r[2]), revision: match r[4] { Cell::Integer(i) => i, _ => 0 },
            content_hash: text(&r[5]), at: text(&r[6]), statement: text(&r[7]) };
        let problem = match check_chain(reg, &st, &text(&r[8]), &text(&r[3])) {
            Err(KeyError(e)) => Some(e),
            Ok(_) if st.content_hash != now => Some(format!("{} signed revision {}; the file has changed since (its content is not what was signed)", st.signer, st.revision)),
            Ok(_) => None,
        };
        Verdict { n, signer: st.signer, role: st.role, problem }
    }).collect())
}

/// What `tndb verify-signature FILE REGISTRY` says: the signatures on FILE, checked through the registry
/// the group file REGISTRY keeps (its `member_key` table). One line each, "<n> <signer> (<role>): holds" or
/// "<n> <signer> (<role>): <why not>"; a file with no signature says so, as one line that is not a "holds".
pub fn verify_report(file: &Path, registry_file: &Path, s: &Schema) -> Result<Vec<String>, FormatError> {
    let reg = registry(&open(registry_file, Some("group"), s)?, s)?;
    let verdicts = verify_file(&open(file, None, s)?, &reg, s)?;
    if verdicts.is_empty() { return Ok(vec![format!("{}: no signature", file.display())]); }
    Ok(verdicts.iter().map(|v| format!("{} {} ({}): {}", v.n, v.signer, v.role, v.problem.as_deref().unwrap_or("holds"))).collect())
}

/// The group whose file is the programme file: it registers the programme manager and keeps the reviewers list.
pub const PROGRAMME: &str = "programme";

fn group_id(f: &DesignFile, s: &Schema) -> Result<String, FormatError> {
    Ok(f.rows("group_info", s)?.first().map(|r| text(&r[0])).unwrap_or_default())
}

/// The reviewers list of the programme file, each row checked ([`verify_reviewers`]). A group file that is not the
/// programme's is refused: only the programme file's list counts.
pub fn reviewers(programme: &DesignFile, s: &Schema) -> Result<Vec<ReviewerVerdict>, FormatError> {
    if programme.kind != "group" || group_id(programme, s)? != PROGRAMME {
        return Err(FormatError(format!("the reviewers list is the programme file's ({PROGRAMME}.group.tndb); this is {} {}", programme.kind, group_id(programme, s).unwrap_or_default())));
    }
    let rows: Vec<Reviewer> = programme.rows("reviewer", s)?.iter().map(|r| Reviewer { name: text(&r[0]), kind: text(&r[1]), public_key: text(&r[2]),
        fingerprint: text(&r[3]), added_at: text(&r[4]), added_by: text(&r[5]), signature: text(&r[6]) }).collect();
    Ok(verify_reviewers(&rows, &registry(programme, s)?))
}

/// Add a reviewer to the programme file's list, signed with the key of the person who adds them: refused unless that
/// key is the programme manager's the file registers or a reviewer's whose row holds, and refused when the person is
/// already listed for that kind (nothing on the list is ever changed or taken off).
pub fn add_reviewer(programme: &Path, key: &SigningKey, r: Reviewer, s: &Schema) -> Result<Reviewer, FormatError> {
    let f = open(programme, Some("group"), s)?;
    let mut all = reviewers(&f, s)?;
    if all.iter().any(|v| v.reviewer.name == r.name && v.reviewer.kind == r.kind) {
        return Err(FormatError(format!("{} is already on the list as a {} reviewer; nothing is written over a row", r.name, r.kind)));
    }
    let row = sign_reviewer(key, r);
    let managers = registry(&f, s)?;
    drop(f);
    all.push(ReviewerVerdict { reviewer: row.clone(), problem: None });
    let rows: Vec<Reviewer> = all.iter().map(|v| v.reviewer.clone()).collect();
    if let Some(p) = verify_reviewers(&rows, &managers).last().and_then(|v| v.problem.clone()) {
        return Err(FormatError(format!("not added: {p}")));
    }
    let c = Connection::open(programme).map_err(|e| FormatError(format!("{}: {e}", programme.display())))?;
    let t = |v: &str| Cell::Text(v.into());
    write::insert(&c, "reviewer", &[vec![t(&row.name), t(&row.kind), t(&row.public_key), t(&row.fingerprint), t(&row.added_at), t(&row.added_by), t(&row.signature)]], s)?;
    Ok(row)
}

/// Check the seal on a release of a group, or a released design: its last signature is a design reviewer's on the list
/// (R01, R09), with the key listed, over what the file holds now. Returns the reviewer who sealed it; anyone else, or a
/// file changed since, is refused by name.
pub fn verify_seal(f: &DesignFile, list: &[ReviewerVerdict], s: &Schema) -> Result<String, FormatError> {
    let sigs = f.rows("key_signature", s)?;
    let Some(r) = sigs.last() else { return Err(FormatError("not sealed: no signature".into())) };
    let st = Statement { role: text(&r[1]), signer: text(&r[2]), revision: match r[4] { Cell::Integer(i) => i, _ => 0 },
        content_hash: text(&r[5]), at: text(&r[6]), statement: text(&r[7]) };
    let who = check_reviewer_seal(list, &st, &text(&r[8]), &text(&r[3])).map_err(|e| FormatError(e.0))?;
    if st.content_hash != content::content_hash(f, s)? {
        return Err(FormatError(format!("{} sealed it; it has changed since (its content is not what was sealed)", st.signer)));
    }
    Ok(who.name.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::{engine::general_purpose::STANDARD as B64, Engine};

    #[test]
    fn a_node_signed_by_its_registered_engineer_holds_until_it_changes() {
        let s = Schema::embedded().unwrap();
        let d = std::env::temp_dir().join(format!("chain-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let (asha, ravi, kiran) = (SigningKey::from_bytes(&[1; 32]), SigningKey::from_bytes(&[2; 32]), SigningKey::from_bytes(&[3; 32]));
        let pk = |k: &SigningKey| B64.encode(k.verifying_key().to_bytes());
        // the group file registers its node engineer and its subsystem engineer
        let g = d.join("env.group.tndb");
        write::create(&g, "group", "env", &s, |c| write::insert(c, "member_key", &[
            vec![Cell::Text("Asha".into()), Cell::Text("node engineer".into()), Cell::Text(pk(&asha)), Cell::Text(fingerprint(&asha.verifying_key().to_bytes())), Cell::Null, Cell::Text("2026-10-06".into()), Cell::Text("Ravi".into())],
            vec![Cell::Text("Ravi".into()), Cell::Text("subsystem engineer".into()), Cell::Text(pk(&ravi)), Cell::Text(fingerprint(&ravi.verifying_key().to_bytes())), Cell::Null, Cell::Text("2026-10-06".into()), Cell::Text("programme manager".into())],
        ], &s)).unwrap();
        let reg = registry(&open(&g, Some("group"), &s).unwrap(), &s).unwrap();
        assert_eq!(reg.len(), 2);
        // a node, signed by its engineer
        let n = d.join("gd_1.node.tndb");
        write::create(&n, "node", "gd_1", &s, |c| write::insert(c, "output", &[vec![Cell::Text("tau".into()), Cell::Text("N m".into()), Cell::Real(0.0), Cell::Real(1e-3), Cell::Null, Cell::Null]], &s)).unwrap();
        sign_file(&n, &asha, &Signing { signer: "Asha", role: "node engineer", revision: 3, at: "2026-10-06T10:00:00Z", statement: "the day's work" }, &s).unwrap();
        let v = verify_file(&open(&n, None, &s).unwrap(), &reg, &s).unwrap();
        assert_eq!(v, vec![Verdict { n: 1, signer: "Asha".into(), role: "node engineer".into(), problem: None }]);
        // someone not registered signs: named; the engineer's own signature still holds
        sign_file(&n, &kiran, &Signing { signer: "Kiran", role: "node engineer", revision: 3, at: "2026-10-06T10:05:00Z", statement: "me too" }, &s).unwrap();
        let v = verify_file(&open(&n, None, &s).unwrap(), &reg, &s).unwrap();
        assert!(v[0].problem.is_none());
        assert!(v[1].problem.as_ref().unwrap().contains("Kiran is not registered"));
        // the node engineer may not seal as the subsystem engineer
        let n2 = d.join("gd_2.node.tndb");
        write::create(&n2, "node", "gd_2", &s, |_| Ok(())).unwrap();
        sign_file(&n2, &asha, &Signing { signer: "Asha", role: "subsystem engineer", revision: 1, at: "t", statement: "sealed" }, &s).unwrap();
        assert!(verify_file(&open(&n2, None, &s).unwrap(), &reg, &s).unwrap()[0].problem.as_ref().unwrap().contains("registered as node engineer"));
        // the content changes after signing: the signature no longer holds, by name
        let c = Connection::open(&n).unwrap();
        c.execute("UPDATE output SET upper = 2e-3", []).unwrap();
        drop(c);
        let v = verify_file(&open(&n, None, &s).unwrap(), &reg, &s).unwrap();
        assert!(v[0].problem.as_ref().unwrap().contains("changed since"));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn the_report_says_each_signature_holds_or_why_not() {
        let s = Schema::embedded().unwrap();
        let d = std::env::temp_dir().join(format!("chain-report-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let (asha, kiran) = (SigningKey::from_bytes(&[1; 32]), SigningKey::from_bytes(&[3; 32]));
        let g = d.join("env.group.tndb");
        write::create(&g, "group", "env", &s, |c| write::insert(c, "member_key", &[
            vec![Cell::Text("Asha".into()), Cell::Text("node engineer".into()), Cell::Text(B64.encode(asha.verifying_key().to_bytes())),
                 Cell::Text(fingerprint(&asha.verifying_key().to_bytes())), Cell::Null, Cell::Text("t".into()), Cell::Text("Asha".into())],
        ], &s)).unwrap();
        let n = d.join("gd_1.node.tndb");
        write::create(&n, "node", "gd_1", &s, |_| Ok(())).unwrap();
        // no signature yet: said, not passed
        assert_eq!(verify_report(&n, &g, &s).unwrap(), vec![format!("{}: no signature", n.display())]);
        let w = |who: &'static str| Signing { signer: who, role: "node engineer", revision: 2, at: "2026-12-07T10:00:00Z", statement: "the day's work" };
        sign_file(&n, &asha, &w("Asha"), &s).unwrap();
        sign_file(&n, &kiran, &w("Kiran"), &s).unwrap();
        let r = verify_report(&n, &g, &s).unwrap();
        assert_eq!(r[0], "1 Asha (node engineer): holds");
        assert!(r[1].starts_with("2 Kiran (node engineer): Kiran is not registered"), "{}", r[1]);
        // a file that is not a group file is refused by name, not read as a registry
        assert!(verify_report(&n, &n, &s).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn a_non_reviewer_seal_is_refused_and_a_reviewer_seal_accepted() {
        use crate::keys::{DESIGN_REVIEWER, PROGRAMME_MANAGER};
        let s = Schema::embedded().unwrap();
        let d = std::env::temp_dir().join(format!("chain-reviewers-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let (pm, ravi, kiran) = (SigningKey::from_bytes(&[1; 32]), SigningKey::from_bytes(&[2; 32]), SigningKey::from_bytes(&[3; 32]));
        let pk = |k: &SigningKey| B64.encode(k.verifying_key().to_bytes());
        let fp = |k: &SigningKey| fingerprint(&k.verifying_key().to_bytes());
        let p = d.join("programme.group.tndb");
        write::create(&p, "group", PROGRAMME, &s, |c| {
            write::insert(c, "group_info", &[vec![Cell::Text(PROGRAMME.into()), Cell::Text("Programme".into()), Cell::Null, Cell::Null]], &s)?;
            write::insert(c, "member_key", &[vec![Cell::Text("Aman".into()), Cell::Text(PROGRAMME_MANAGER.into()), Cell::Text(pk(&pm)), Cell::Text(fp(&pm)), Cell::Null, Cell::Text("t".into()), Cell::Text("Aman".into())]], &s)
        }).unwrap();
        let row = |name: &str, kind: &str, k: &SigningKey, by: &str| Reviewer { name: name.into(), kind: kind.into(), public_key: pk(k), fingerprint: fp(k),
            added_at: "2026-12-19T12:00:00Z".into(), added_by: by.into(), signature: String::new() };
        // Ravi cannot start the list; the programme manager can; then Aman adds Ravi
        assert!(add_reviewer(&p, &ravi, row("Ravi", "design", &ravi, "Ravi"), &s).unwrap_err().0.contains("not added"));
        add_reviewer(&p, &pm, row("Aman", "design", &pm, "Aman"), &s).unwrap();
        add_reviewer(&p, &pm, row("Ravi", "design", &ravi, "Aman"), &s).unwrap();
        assert!(add_reviewer(&p, &pm, row("Ravi", "design", &ravi, "Aman"), &s).unwrap_err().0.contains("already on the list"));
        let list = reviewers(&open(&p, Some("group"), &s).unwrap(), &s).unwrap();
        assert_eq!(list.iter().filter(|v| v.problem.is_none()).count(), 2);
        // a release sealed by Ravi (a design reviewer) holds; by Kiran (not on the list) it is refused
        let seal = |k: &SigningKey, who: &'static str| {
            let r = d.join(format!("env-1.0-{who}.tnrel"));
            write::create(&r, "release", "env-1.0", &s, |c| write::insert(c, "release", &[vec![Cell::Text("env".into()), Cell::Text("1.0".into()), Cell::Text("t".into()), Cell::Text(who.into()), Cell::Text("ab".into())]], &s)).unwrap();
            sign_file(&r, k, &Signing { signer: who, role: DESIGN_REVIEWER, revision: 0, at: "t", statement: "sealed 1.0" }, &s).unwrap();
            r
        };
        let good = seal(&ravi, "Ravi");
        assert_eq!(verify_seal(&open(&good, None, &s).unwrap(), &list, &s).unwrap(), "Ravi");
        let bad = seal(&kiran, "Kiran");
        assert!(verify_seal(&open(&bad, None, &s).unwrap(), &list, &s).unwrap_err().0.contains("not a design reviewer"));
        // changed after it was sealed
        Connection::open(&good).unwrap().execute("UPDATE release SET sealed_by = 'x'", []).unwrap();
        assert!(verify_seal(&open(&good, None, &s).unwrap(), &list, &s).unwrap_err().0.contains("changed since"));
        // another group's file is not the programme file
        let g = d.join("env.group.tndb");
        write::create(&g, "group", "env", &s, |c| write::insert(c, "group_info", &[vec![Cell::Text("env".into()), Cell::Null, Cell::Null, Cell::Null]], &s)).unwrap();
        assert!(reviewers(&open(&g, Some("group"), &s).unwrap(), &s).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }
}
