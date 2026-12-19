//! Proposals (`.tnproposal`, docs/PROPOSALS.md; docs/PLAN_3_0.md D1): one version of a change anyone
//! may propose to the design, written whole and stamped with its author's key.
//!
//! - **What it holds**: one `proposal` row (who, their public key and its fingerprint, the design it
//!   is based on, its version n, the content hash of version n-1, the reviewer, when, a summary), its
//!   changes (`proposal_change`, one row each, kind from [`KINDS`]), and the impact summary
//!   (`proposal_impact`).
//! - **The stamp**: exactly one `key_signature` row, by the author as [`AUTHOR_ROLE`], over the
//!   file's content hash (`content::content_hash`), revision = the version. [`read`] refuses a file
//!   whose stamp is missing, is not the author's own key, or covers other content than the file
//!   holds: a proposal changed after it was stamped is refused, as a release is (R07). Whether the
//!   author may *seal* anything is another question (the reviewers list, D2); a proposal only says
//!   who wrote it.
//! - **The base**: [`design_fingerprint`], the trinetra-content/1 hash of a design file (the same
//!   hash in the page), so a reviewer sees when a proposal is behind today's design.
//! - **Where it goes**: saved locally anywhere the person chooses, and shared to
//!   `proposals/<id>/<author>_<title>_v<n>.tnproposal` ([`shared_path`]), beside the reviewer's
//!   notes `review_<n>.json` ([`ReviewNote`]) and the folder's `status.json` ([`Status`]). Nothing in
//!   a proposal folder is ever deleted: each version and each note is a new file, and the status
//!   keeps its history.
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::chain::{sign_file, Signing};
use crate::keys::{fingerprint, verify, Statement};
use crate::{content, open, write, Cell, DesignFile, FormatError, Schema};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use ed25519_dalek::SigningKey;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// The role a proposal's stamp is made in.
pub const AUTHOR_ROLE: &str = "proposal author";
/// What a change may be (docs/PLAN_3_0.md D1 and D3).
pub const KINDS: [&str; 8] = ["node_revision", "node_new", "contract", "case", "scenario", "learn", "requirement", "request"];
/// The folder on the drive every proposal is shared to.
pub const FOLDER: &str = "proposals";
/// What a proposal folder's status may be.
pub const STATUSES: [&str; 5] = ["draft", "shared", "changes_asked", "accepted", "declined"];
/// What a reviewer's note may say.
pub const VERDICTS: [&str; 3] = ["needs_change", "accept", "decline"];

/// One change.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Change {
    pub kind: String,
    /// what it changes: a node id, a contract id, a case name, a requirement id, ...
    pub target: String,
    /// the field changed (empty for a whole new item)
    pub field: String,
    /// the value before, as JSON text (empty for something new)
    pub before: String,
    /// the value after, as JSON text
    pub after: String,
    /// why
    pub note: String,
}

/// One line of the impact summary.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Impact {
    /// node, edge, contract, closure, case, ...
    pub aspect: String,
    pub target: String,
    pub detail: String,
}

/// One version of a proposal, as written and as read back.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Proposal {
    pub id: String,
    pub title: String,
    pub author: String,
    /// the author's public key, base64 of 32 bytes
    pub author_key: String,
    pub author_fingerprint: String,
    /// the trinetra-content/1 hash of the design.tndb the proposal is based on
    pub base_fingerprint: String,
    pub version: i64,
    /// the content hash of version n-1 (empty for version 1)
    pub previous: String,
    /// the reviewer it is shared with (empty while it is a local draft)
    pub reviewer: String,
    pub at: String,
    pub summary: String,
    pub changes: Vec<Change>,
    pub impact: Vec<Impact>,
}

fn refuse<T>(m: String) -> Result<T, FormatError> {
    Err(FormatError(m))
}

fn is_hex64(s: &str) -> bool {
    s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

/// A name as it may stand in a file name: lower case, letters and digits, runs of anything else one `-`.
pub fn slug(s: &str) -> String {
    let mut out = String::new();
    for c in s.to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else if !out.ends_with('-') {
            out.push('-');
        }
    }
    out.trim_matches('-').chars().take(60).collect::<String>().trim_matches('-').to_string()
}

/// A new proposal's id: `p-<yyyymmddhhmm>-<the author's fingerprint, 8 hex>` from an RFC 3339 time.
pub fn new_id(author_fingerprint: &str, at: &str) -> Result<String, FormatError> {
    let digits: String = at.chars().filter(|c| c.is_ascii_digit()).take(12).collect();
    if digits.len() < 12 || !is_hex64(author_fingerprint) {
        return refuse(format!("a proposal id needs a time to the minute (got {at:?}) and the author's fingerprint"));
    }
    Ok(format!("p-{digits}-{}", &author_fingerprint[..8]))
}

/// The file name of a version: `<author>_<title>_v<n>.tnproposal`.
pub fn file_name(p: &Proposal) -> String {
    format!("{}_{}_v{}.tnproposal", slug(&p.author), slug(&p.title), p.version)
}

/// Where a version is shared: `<drive>/proposals/<id>/<author>_<title>_v<n>.tnproposal`.
pub fn shared_path(drive: &Path, p: &Proposal) -> PathBuf {
    drive.join(FOLDER).join(&p.id).join(file_name(p))
}

/// Everything a proposal must be before it is written or after it is read, named.
pub fn problems(p: &Proposal) -> Vec<String> {
    let mut out = Vec::new();
    if p.id.is_empty() || slug(&p.id) != p.id {
        out.push(format!("the id {:?} is not a folder name (lower case, letters, digits and -)", p.id));
    }
    for (what, v) in [("title", &p.title), ("author", &p.author), ("at", &p.at)] {
        if v.trim().is_empty() {
            out.push(format!("a proposal has no {what}"));
        }
    }
    if slug(&p.author).is_empty() || slug(&p.title).is_empty() {
        out.push("the author and the title each need a letter or a digit (they name the file)".into());
    }
    match B64.decode(&p.author_key).ok().and_then(|v| <[u8; 32]>::try_from(v).ok()) {
        None => out.push("the author's key is not 32 bytes of base64".into()),
        Some(k) if fingerprint(&k) != p.author_fingerprint => out.push("the author's fingerprint is not their key's".into()),
        _ => {}
    }
    if !is_hex64(&p.base_fingerprint) {
        out.push("the base design's fingerprint is not a SHA-256 in hex".into());
    }
    if p.version < 1 {
        out.push(format!("version {} (versions count from 1)", p.version));
    } else if p.version == 1 && !p.previous.is_empty() {
        out.push("version 1 names a previous version".into());
    } else if p.version > 1 && !is_hex64(&p.previous) {
        out.push(format!("version {} does not name version {}'s content hash", p.version, p.version - 1));
    }
    if p.changes.is_empty() {
        out.push("a proposal that changes nothing".into());
    }
    for (i, c) in p.changes.iter().enumerate() {
        if !KINDS.contains(&c.kind.as_str()) {
            out.push(format!("change {}: kind {:?} is not one of {}", i + 1, c.kind, KINDS.join(", ")));
        }
        if c.target.trim().is_empty() {
            out.push(format!("change {}: it names nothing it changes", i + 1));
        }
        for (what, v) in [("before", &c.before), ("after", &c.after)] {
            if !v.is_empty() && serde_json::from_str::<serde_json::Value>(v).is_err() {
                out.push(format!("change {}: its {what} value is not JSON", i + 1));
            }
        }
    }
    out
}

fn t(s: &str) -> Cell {
    Cell::Text(s.into())
}

fn text(c: &Cell) -> String {
    match c {
        Cell::Text(t) => t.clone(),
        Cell::Integer(i) => i.to_string(),
        _ => String::new(),
    }
}

fn int(c: &Cell) -> i64 {
    match c {
        Cell::Integer(i) => *i,
        _ => 0,
    }
}

/// The statement an author's stamp says.
pub fn statement(p: &Proposal) -> String {
    format!("I propose {} version {}", p.id, p.version)
}

/// Write one version, whole, stamped with the author's key. Refuses a proposal with any problem, a key
/// that is not the one the proposal names, and an existing file. Returns the file's content hash
/// (what version n+1 names as `previous`).
pub fn write(path: &Path, p: &Proposal, key: &SigningKey, s: &Schema) -> Result<String, FormatError> {
    let pr = problems(p);
    if !pr.is_empty() {
        return refuse(format!("{}: not written: {}", path.display(), pr.join("; ")));
    }
    if B64.encode(key.verifying_key().to_bytes()) != p.author_key {
        return refuse(format!("{}: not written: the key given is not {}'s key the proposal names", path.display(), p.author));
    }
    if path.exists() {
        return refuse(format!("{} exists; a proposal version is never overwritten (write version {})", path.display(), p.version + 1));
    }
    let unsigned = path.with_file_name(format!("{}.unsigned", path.file_name().and_then(|n| n.to_str()).unwrap_or("proposal")));
    let _ = std::fs::remove_file(&unsigned);
    let made = (|| {
        write::create(&unsigned, "proposal", &p.id, s, |c| {
            write::insert(c, "proposal", &[vec![t(&p.id), t(&p.title), t(&p.author), t(&p.author_key), t(&p.author_fingerprint),
                t(&p.base_fingerprint), Cell::Integer(p.version), t(&p.previous), t(&p.reviewer), t(&p.at), t(&p.summary)]], s)?;
            write::insert(c, "proposal_change", &p.changes.iter().enumerate().map(|(i, x)| vec![Cell::Integer(i as i64 + 1),
                t(&x.kind), t(&x.target), t(&x.field), t(&x.before), t(&x.after), t(&x.note)]).collect::<Vec<_>>(), s)?;
            write::insert(c, "proposal_impact", &p.impact.iter().enumerate().map(|(i, x)| vec![Cell::Integer(i as i64 + 1),
                t(&x.aspect), t(&x.target), t(&x.detail)]).collect::<Vec<_>>(), s)
        })?;
        let st = sign_file(&unsigned, key, &Signing { signer: &p.author, role: AUTHOR_ROLE, revision: p.version, at: &p.at, statement: &statement(p) }, s)?;
        Ok::<String, FormatError>(st.content_hash)
    })();
    match made {
        Ok(h) => {
            std::fs::rename(&unsigned, path).map_err(|e| FormatError(format!("{}: {e}", path.display())))?;
            Ok(h)
        }
        Err(e) => {
            let _ = std::fs::remove_file(&unsigned);
            Err(e)
        }
    }
}

/// The proposal an open file holds, checked: its rows are a proposal with no problem, and its one
/// stamp is the author's own key over exactly what the file holds. Anything else is refused by name.
pub fn verified(f: &DesignFile, s: &Schema) -> Result<(Proposal, String), FormatError> {
    if f.kind != "proposal" {
        return refuse(format!("a {} file, not a proposal", f.kind));
    }
    let rows = f.rows("proposal", s)?;
    let [r] = rows.as_slice() else {
        return refuse(format!("a proposal holds one proposal row, this holds {}", rows.len()));
    };
    let mut changes: Vec<(i64, Change)> = f.rows("proposal_change", s)?.iter().map(|c| (int(&c[0]), Change {
        kind: text(&c[1]), target: text(&c[2]), field: text(&c[3]), before: text(&c[4]), after: text(&c[5]), note: text(&c[6]) })).collect();
    changes.sort_by_key(|x| x.0);
    let mut impact: Vec<(i64, Impact)> = f.rows("proposal_impact", s)?.iter().map(|c| (int(&c[0]), Impact {
        aspect: text(&c[1]), target: text(&c[2]), detail: text(&c[3]) })).collect();
    impact.sort_by_key(|x| x.0);
    let p = Proposal { id: text(&r[0]), title: text(&r[1]), author: text(&r[2]), author_key: text(&r[3]), author_fingerprint: text(&r[4]),
        base_fingerprint: text(&r[5]), version: int(&r[6]), previous: text(&r[7]), reviewer: text(&r[8]), at: text(&r[9]), summary: text(&r[10]),
        changes: changes.into_iter().map(|x| x.1).collect(), impact: impact.into_iter().map(|x| x.1).collect() };
    let pr = problems(&p);
    if !pr.is_empty() {
        return refuse(format!("refused: {}", pr.join("; ")));
    }
    if f.meta.get("id") != Some(&p.id) {
        return refuse(format!("refused: the file says it is {:?}, its proposal row says {:?}", f.meta.get("id"), p.id));
    }
    let sigs = f.rows("key_signature", s)?;
    let [g] = sigs.as_slice() else {
        return refuse(format!("refused: a proposal carries exactly one stamp, its author's; this carries {}", sigs.len()));
    };
    let st = Statement { role: text(&g[1]), signer: text(&g[2]), revision: int(&g[4]), content_hash: text(&g[5]), at: text(&g[6]), statement: text(&g[7]) };
    if st.role != AUTHOR_ROLE || st.signer != p.author || st.revision != p.version {
        return refuse(format!("refused: the stamp is {} as {} on version {}, not {} as {AUTHOR_ROLE} on version {}",
            st.signer, st.role, st.revision, p.author, p.version));
    }
    if text(&g[3]) != p.author_fingerprint {
        return refuse(format!("refused: the stamp is made with another key than {}'s the proposal names", p.author));
    }
    verify(&p.author_key, &st, &text(&g[8])).map_err(|e| FormatError(format!("refused: {}", e.0)))?;
    let now = content::content_hash(f, s)?;
    if st.content_hash != now {
        return refuse(format!("refused: {} stamped other content than this file holds (it was changed after it was stamped)", p.author));
    }
    Ok((p, now))
}

/// Read one version from a file, checked as [`verified`] checks it. Returns it and its content hash.
pub fn read(path: &Path, s: &Schema) -> Result<(Proposal, String), FormatError> {
    let f = open(path, Some("proposal"), s)?;
    verified(&f, s).map_err(|e| FormatError(format!("{}: {}", path.display(), e.0)))
}

/// Whether `next` follows `prev` (whose content hash is `prev_hash`): the same proposal, the next
/// version, naming the one before by its content hash.
pub fn follows(prev: &Proposal, prev_hash: &str, next: &Proposal) -> Result<(), FormatError> {
    if next.id != prev.id {
        return refuse(format!("{} is another proposal than {}", next.id, prev.id));
    }
    if next.version != prev.version + 1 {
        return refuse(format!("version {} does not follow version {}", next.version, prev.version));
    }
    if next.previous != prev_hash {
        return refuse(format!("version {} names another version {} than this one", next.version, prev.version));
    }
    Ok(())
}

/// The fingerprint a proposal is based on: the trinetra-content/1 hash of a design file.
pub fn design_fingerprint(path: &Path, s: &Schema) -> Result<String, FormatError> {
    content::content_hash(&open(path, Some("design"), s)?, s)
}

/// A reviewer's note on version n: `review_<n>.json` in the proposal's folder.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ReviewNote {
    pub id: String,
    pub version: i64,
    pub by: String,
    pub at: String,
    /// one of [`VERDICTS`]
    pub verdict: String,
    pub note: String,
}

/// A proposal folder's state: `status.json`, with every earlier state kept in `history`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Status {
    pub id: String,
    /// one of [`STATUSES`]
    pub status: String,
    pub version: i64,
    pub reviewer: String,
    pub at: String,
    #[serde(default)]
    pub history: Vec<StatusEntry>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StatusEntry {
    pub status: String,
    pub version: i64,
    pub at: String,
    pub by: String,
}

/// The name of version n's review note.
pub fn review_name(version: i64) -> String {
    format!("review_{version}.json")
}

/// Read a review note, refusing one that does not say what a note must.
pub fn read_review(text: &str) -> Result<ReviewNote, FormatError> {
    let n: ReviewNote = serde_json::from_str(text).map_err(|e| FormatError(format!("not a review note: {e}")))?;
    if !VERDICTS.contains(&n.verdict.as_str()) {
        return refuse(format!("a review note's verdict is one of {}, not {:?}", VERDICTS.join(", "), n.verdict));
    }
    if n.by.trim().is_empty() || n.version < 1 {
        return refuse("a review note names who wrote it and the version it is about".into());
    }
    if n.verdict != "accept" && n.note.trim().is_empty() {
        return refuse(format!("a {} note says why", n.verdict));
    }
    Ok(n)
}

/// Read a status file, refusing a state that is not one of [`STATUSES`].
pub fn read_status(text: &str) -> Result<Status, FormatError> {
    let st: Status = serde_json::from_str(text).map_err(|e| FormatError(format!("not a proposal status: {e}")))?;
    for s in std::iter::once(&st.status).chain(st.history.iter().map(|h| &h.status)) {
        if !STATUSES.contains(&s.as_str()) {
            return refuse(format!("a proposal's status is one of {}, not {s:?}", STATUSES.join(", ")));
        }
    }
    Ok(st)
}

/// The next status: the current one moved into the history, nothing dropped.
pub fn next_status(cur: Option<&Status>, id: &str, status: &str, version: i64, reviewer: &str, at: &str, by: &str) -> Result<Status, FormatError> {
    if !STATUSES.contains(&status) {
        return refuse(format!("a proposal's status is one of {}, not {status:?}", STATUSES.join(", ")));
    }
    let mut history = cur.map(|c| c.history.clone()).unwrap_or_default();
    history.push(StatusEntry { status: status.into(), version, at: at.into(), by: by.into() });
    Ok(Status { id: id.into(), status: status.into(), version, reviewer: reviewer.into(), at: at.into(), history })
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    fn key() -> SigningKey {
        SigningKey::from_bytes(&[5; 32])
    }

    pub(crate) fn example(k: &SigningKey) -> Proposal {
        let pk = k.verifying_key().to_bytes();
        Proposal {
            id: new_id(&fingerprint(&pk), "2026-12-19T10:30:00Z").unwrap(), title: "Wheel torque margin".into(), author: "Asha Rao".into(),
            author_key: B64.encode(pk), author_fingerprint: fingerprint(&pk), base_fingerprint: "ab".repeat(32), version: 1, previous: String::new(),
            reviewer: "Aman".into(), at: "2026-12-19T10:30:00Z".into(), summary: "Raise the wheel torque margin to 1.5".into(),
            changes: vec![
                Change { kind: "node_revision".into(), target: "act_rw_torque".into(), field: "value".into(), before: "1.2".into(), after: "1.5".into(), note: "the vendor's new sheet".into() },
                Change { kind: "learn".into(), target: "act_rw_torque".into(), field: "explain".into(), before: String::new(), after: "\"µ ≥ 0\"".into(), note: String::new() },
            ],
            impact: vec![Impact { aspect: "closure".into(), target: "req.torque".into(), detail: "margin rises".into() }],
        }
    }

    fn dir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("proposal-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn a_proposal_round_trips_and_names_its_shared_place() {
        let s = Schema::embedded().unwrap();
        let d = dir("rt");
        let k = key();
        let p = example(&k);
        let path = shared_path(&d, &p);
        assert!(path.ends_with(format!("proposals/{}/asha-rao_wheel-torque-margin_v1.tnproposal", p.id)));
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let h = write(&path, &p, &k, &s).unwrap();
        let (back, h2) = read(&path, &s).unwrap();
        assert_eq!(back, p);
        assert_eq!(h, h2);
        // never overwritten
        assert!(write(&path, &p, &k, &s).unwrap_err().0.contains("never overwritten"));
        // version 2 names version 1
        let mut v2 = p.clone();
        v2.version = 2;
        v2.previous = h.clone();
        let p2 = shared_path(&d, &v2);
        write(&p2, &v2, &k, &s).unwrap();
        let (b2, _) = read(&p2, &s).unwrap();
        follows(&back, &h, &b2).unwrap();
        assert!(follows(&back, &"00".repeat(32), &b2).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn a_tampered_proposal_is_refused() {
        let s = Schema::embedded().unwrap();
        let d = dir("tamper");
        let k = key();
        let p = example(&k);
        let path = d.join(file_name(&p));
        write(&path, &p, &k, &s).unwrap();
        let copy = |tag: &str| { let c = d.join(format!("{tag}.tnproposal")); std::fs::copy(&path, &c).unwrap(); c };
        // a value changed after the stamp
        let c = copy("value");
        Connection::open(&c).unwrap().execute("UPDATE proposal_change SET \"after\" = '2.0' WHERE n = 1", []).unwrap();
        assert!(read(&c, &s).unwrap_err().0.contains("changed after it was stamped"), "{:?}", read(&c, &s));
        // the stamp's statement changed (the signature no longer matches)
        let c = copy("stamp");
        Connection::open(&c).unwrap().execute("UPDATE key_signature SET \"at\" = '2027-01-01T00:00:00Z'", []).unwrap();
        assert!(read(&c, &s).unwrap_err().0.contains("does not match"));
        // the author swapped for someone else, re-stamped with another key
        let c = copy("other");
        let other = SigningKey::from_bytes(&[6; 32]);
        Connection::open(&c).unwrap().execute("DELETE FROM key_signature", []).unwrap();
        sign_file(&c, &other, &Signing { signer: "Asha Rao", role: AUTHOR_ROLE, revision: 1, at: "t", statement: "x" }, &s).unwrap();
        assert!(read(&c, &s).unwrap_err().0.contains("another key"));
        // no stamp at all
        let c = copy("none");
        Connection::open(&c).unwrap().execute("DELETE FROM key_signature", []).unwrap();
        assert!(read(&c, &s).unwrap_err().0.contains("exactly one stamp"));
        // a second stamp added
        let c = copy("two");
        sign_file(&c, &k, &Signing { signer: "Asha Rao", role: AUTHOR_ROLE, revision: 1, at: "t", statement: "again" }, &s).unwrap();
        assert!(read(&c, &s).unwrap_err().0.contains("exactly one stamp"));
        // the untouched original still reads
        read(&path, &s).unwrap();
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn what_is_not_a_proposal_is_not_written() {
        let s = Schema::embedded().unwrap();
        let d = dir("bad");
        let k = key();
        let mut p = example(&k);
        p.changes[0].kind = "rewrite".into();
        p.changes[1].after = "not json".into();
        p.base_fingerprint = "x".into();
        let e = write(&d.join("x.tnproposal"), &p, &k, &s).unwrap_err().0;
        assert!(e.contains("kind \"rewrite\"") && e.contains("not JSON") && e.contains("base design"), "{e}");
        let p = example(&k);
        assert!(write(&d.join("y.tnproposal"), &p, &SigningKey::from_bytes(&[9; 32]), &s).unwrap_err().0.contains("not Asha Rao's key"));
        let mut p = example(&k);
        p.version = 2;
        assert!(problems(&p).iter().any(|x| x.contains("does not name version 1")));
        assert!(!d.join("x.tnproposal").exists() && !d.join("y.tnproposal").exists());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn notes_and_status_keep_everything() {
        let n = read_review(r#"{"id":"p-1","version":1,"by":"Aman","at":"t","verdict":"needs_change","note":"cite the sheet"}"#).unwrap();
        assert_eq!(review_name(n.version), "review_1.json");
        assert!(read_review(r#"{"id":"p-1","version":1,"by":"Aman","at":"t","verdict":"decline","note":""}"#).is_err());
        assert!(read_review(r#"{"id":"p-1","version":1,"by":"Aman","at":"t","verdict":"maybe","note":"x"}"#).is_err());
        let a = next_status(None, "p-1", "shared", 1, "Aman", "t1", "Asha").unwrap();
        let b = next_status(Some(&a), "p-1", "changes_asked", 1, "Aman", "t2", "Aman").unwrap();
        assert_eq!(b.history.len(), 2);
        let back = read_status(&serde_json::to_string(&b).unwrap()).unwrap();
        assert_eq!(back, b);
        assert!(next_status(Some(&b), "p-1", "deleted", 1, "Aman", "t3", "Aman").is_err());
        assert_eq!(slug("Asha  Rao / ADCS!"), "asha-rao-adcs");
    }
}
