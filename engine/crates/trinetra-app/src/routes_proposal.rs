//! The Edit screen's routes (docs/PLAN_3_0.md D3, design/js/edit.js): a person's own proposals, kept on this computer.
//!
//!   GET  /v1/proposal/local                 the proposals saved here: each one's file, id, title, author, version, and
//!                                           whether it reads (a tampered one is listed with why it is refused)
//!   GET  /v1/proposal/local/file?name=F     one saved proposal's bytes, to open it again (version n+1 starts from it)
//!   POST /v1/proposal/local?name=F          save a version (the body is the .tnproposal): read back and checked by the
//!                                           library (trinetra_design::proposal::read: the author's stamp over exactly
//!                                           what it holds) before it is put in place; never written over
//!
//! The folder is `<store>/proposals/` (TRINETRA_STORE). Sharing a version for review is a write to the drive's
//! `proposals/` (the drive's file routes, crate::drive_fs), not here.
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::http::{Request, Response};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use trinetra_design::{proposal, Schema};

/// A file name the Edit screen writes: `<author>_<title>_v<n>.tnproposal`, lower case, letters, digits and `-`.
fn name_ok(n: &str) -> bool {
    let Some(stem) = n.strip_suffix(".tnproposal") else { return false };
    let parts: Vec<&str> = stem.split('_').collect();
    parts.len() == 3 && parts[..2].iter().all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-'))
        && parts[2].strip_prefix('v').is_some_and(|v| !v.is_empty() && v.chars().all(|c| c.is_ascii_digit()))
}

fn named(r: &Request) -> Result<String, Response> {
    let n = r.param("name").unwrap_or_default();
    if !name_ok(&n) {
        return Err(Response::error(400, &format!("{n:?} is not a proposal's file name (<author>_<title>_v<n>.tnproposal, lower case)")));
    }
    Ok(n)
}

fn summary(p: &proposal::Proposal, hash: &str) -> Value {
    json!({"id": p.id, "title": p.title, "author": p.author, "version": p.version, "reviewer": p.reviewer, "at": p.at, "hash": hash,
           "changes": p.changes.len()})
}

/// The routes under /v1/proposal, on the folder `dir` (the store's proposals/ folder).
pub fn route(r: &Request, dir: &Path) -> Response {
    let s = match Schema::embedded() { Ok(s) => s, Err(e) => return Response::error(500, &e.0) };
    match (r.method.as_str(), r.path.as_str()) {
        ("GET", "/v1/proposal/local") => list(dir, &s),
        ("GET", "/v1/proposal/local/file") => match named(r) {
            Err(e) => e,
            Ok(n) => match std::fs::read(dir.join(&n)) {
                Ok(b) => Response { status: 200, kind: "application/octet-stream", body: b, extra: vec![] },
                Err(_) => Response::error(404, &format!("{n} is not saved on this computer")),
            },
        },
        ("POST", "/v1/proposal/local") => match named(r) { Err(e) => e, Ok(n) => save(dir, &n, &r.body, &s) },
        _ => Response::error(404, "no such proposal route"),
    }
}

fn list(dir: &Path, s: &Schema) -> Response {
    let mut names: Vec<String> = std::fs::read_dir(dir).map(|d| d.filter_map(|e| e.ok()).filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| name_ok(n)).collect()).unwrap_or_default();
    names.sort();
    let items: Vec<Value> = names.iter().map(|n| match proposal::read(&dir.join(n), s) {
        Ok((p, h)) => { let mut v = summary(&p, &h); v["file"] = json!(n); v["ok"] = json!(true); v }
        Err(e) => json!({"file": n, "ok": false, "refused": e.0}),
    }).collect();
    Response::json(200, &json!({"folder": dir.display().to_string(), "proposals": items}))
}

fn save(dir: &Path, name: &str, body: &[u8], s: &Schema) -> Response {
    if body.is_empty() { return Response::error(400, "the proposal's bytes are the request's body; it is empty"); }
    if let Err(e) = std::fs::create_dir_all(dir) { return Response::error(500, &format!("{} could not be made: {e}", dir.display())); }
    let path = dir.join(name);
    if path.exists() { return Response::error(409, &format!("{name} is saved already: a version is never written over (save version n+1)")); }
    let tmp: PathBuf = dir.join(format!(".{name}.{}.saving", std::process::id()));
    if let Err(e) = std::fs::write(&tmp, body) { return Response::error(500, &format!("{} could not be written: {e}", tmp.display())); }
    let checked = proposal::read(&tmp, s);
    let out = match checked {
        Err(e) => Response::error(400, &format!("not saved: {}", e.0.replace(&tmp.display().to_string(), name))),
        Ok((p, _)) if proposal::file_name(&p) != name => Response::error(400, &format!("not saved: the proposal is {}, not {name}", proposal::file_name(&p))),
        Ok((p, h)) => match std::fs::rename(&tmp, &path) {
            Ok(()) => { let mut v = summary(&p, &h); v["ok"] = json!(true); v["file"] = json!(name); v["path"] = json!(path.display().to_string()); return Response::json(200, &v); }
            Err(e) => Response::error(500, &format!("{name} could not be put in place: {e}")),
        },
    };
    let _ = std::fs::remove_file(&tmp);
    out
}

#[cfg(test)]
mod t {
    use super::*;
    use trinetra_design::keys::{seal, unlock};
    use trinetra_design::proposal::{Change, Proposal};

    fn req(method: &str, path: &str, query: &str, body: &[u8]) -> Request {
        Request { method: method.into(), path: path.into(), query: query.into(), headers: vec![], body: body.to_vec() }
    }
    fn j(r: &Response) -> Value { serde_json::from_slice(&r.body).unwrap_or(Value::Null) }

    #[test]
    fn a_version_is_saved_checked_listed_and_never_written_over() {
        let s = Schema::embedded().unwrap();
        let d = std::env::temp_dir().join(format!("trinetra-proposal-routes-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let sealed = seal("Asha", &[7; 32], "a long enough passphrase", 1000).unwrap();
        let k = unlock(&sealed, "a long enough passphrase").unwrap();
        let p = Proposal { id: proposal::new_id(&sealed.fingerprint, "2026-12-20T09:00:00Z").unwrap(), title: "Coil dipole".into(), author: "Asha".into(),
            author_key: sealed.public_key.clone(), author_fingerprint: sealed.fingerprint.clone(), base_fingerprint: "ab".repeat(32), version: 1, previous: String::new(),
            reviewer: "Aman".into(), at: "2026-12-20T09:00:00Z".into(), summary: "s".into(),
            changes: vec![Change { kind: "node_revision".into(), target: "gm_0".into(), field: "value.number".into(), before: "0.2".into(), after: "0.25".into(), note: "n".into() }],
            impact: vec![] };
        let made = d.join("made.tnproposal");
        proposal::write(&made, &p, &k, &s).unwrap();
        let bytes = std::fs::read(&made).unwrap();
        let store = d.join("proposals");
        let name = proposal::file_name(&p);
        // saved: checked by the library, then listed
        let r = route(&req("POST", "/v1/proposal/local", &format!("name={name}"), &bytes), &store);
        assert_eq!(r.status, 200, "{:?}", j(&r));
        assert_eq!(j(&r)["version"], 1);
        assert_eq!(j(&route(&req("GET", "/v1/proposal/local", "", b""), &store))["proposals"][0]["id"], json!(p.id));
        assert_eq!(route(&req("GET", "/v1/proposal/local/file", &format!("name={name}"), b""), &store).body, bytes);
        // never written over
        assert_eq!(route(&req("POST", "/v1/proposal/local", &format!("name={name}"), &bytes), &store).status, 409);
        // a tampered one is refused by name, and nothing is left behind
        let bad = d.join("bad.tnproposal");
        std::fs::copy(&made, &bad).unwrap();
        rusqlite::Connection::open(&bad).unwrap().execute("UPDATE proposal_change SET \"after\" = '9'", []).unwrap();
        let r = route(&req("POST", "/v1/proposal/local", "name=asha_coil-dipole_v2.tnproposal", &std::fs::read(&bad).unwrap()), &store);
        assert_eq!(r.status, 400);
        assert!(j(&r)["error"].as_str().unwrap().contains("changed after it was stamped"), "{:?}", j(&r));
        assert_eq!(std::fs::read_dir(&store).unwrap().count(), 1, "the refused one is not kept");
        // under another name than its own, or a name that is not a proposal's
        assert_eq!(route(&req("POST", "/v1/proposal/local", "name=asha_coil-dipole_v7.tnproposal", &bytes), &store).status, 400);
        for q in ["name=..%2Fx.tnproposal", "name=a.tnproposal", "name=Asha_x_v1.tnproposal", ""] {
            assert_eq!(route(&req("POST", "/v1/proposal/local", q, &bytes), &store).status, 400, "{q}");
        }
        let _ = std::fs::remove_dir_all(&d);
    }
}
