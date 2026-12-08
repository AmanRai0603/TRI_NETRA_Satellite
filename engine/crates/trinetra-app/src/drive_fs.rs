//! The drive's files, for the page's writes (S8.11a; docs/OPERATING_2_0.md section 4: the installed application reads and writes
//! the drive's folder directly). The page's editing code is one code path with two thin adapters: in a browser it writes through
//! the folder the person picked; installed, it writes through these routes, which look to it like the same folder.
//!
//!   GET  /v1/drive/fs/stat?path=P                 a file or a folder: its kind, size and modified time (ms), or 404
//!   GET  /v1/drive/fs/ls?path=P                   the entries of a folder (P empty: the drive's own folders)
//!   GET  /v1/drive/fs/file?path=P                 a file's bytes, its modified time in X-Modified
//!   POST /v1/drive/fs/put?path=P&offset=N&total=T the bytes of a file, in parts (a request body is capped): part 0 starts a
//!                                                 staging file beside P, each later part must continue exactly where the last
//!                                                 ended, and the last one puts the whole file in place at once (a rename), so
//!                                                 P is the old file or the new one, never half of either
//!   POST /v1/drive/fs/mkdir?path=P                a folder (and its parents inside the drive)
//!   POST /v1/drive/fs/remove?path=P[&recursive=1] a file, or a folder (an empty one, or with recursive)
//!
//! Every path is relative to the drive the app built today's design from, and is refused by name when it leaves the drive, is not
//! one of the drive's own folders (groups, cases, issues, integration, results, design, readable), or has a name no file of the drive has.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::http::{Request, Response};
use serde_json::json;
use std::io::Write;
use std::path::{Path, PathBuf};

/// the folders of the drive the page may read and write
const ROOTS: [&str; 7] = ["groups", "cases", "issues", "integration", "results", "design", "readable"];
/// the staging name of a file being put, beside it
const STAGE: &str = ".upload~";

fn bad(why: String) -> Response { Response::error(400, &why) }

/// A relative path of the drive, checked: its segments only, no way out, one of the drive's folders first.
fn clean(rel: &str) -> Result<Vec<String>, String> {
    if rel.is_empty() { return Ok(vec![]); }
    let segs: Vec<String> = rel.split('/').map(String::from).collect();
    for s in &segs {
        let ok = !s.is_empty() && s.len() <= 128 && s != "." && s != ".." && !s.starts_with(STAGE)
            && s.chars().all(|c| c.is_alphanumeric() || "._-() ".contains(c));
        if !ok { return Err(format!("{rel:?} is not a path inside the drive: {s:?} is not a name the drive's files have")); }
    }
    if !ROOTS.contains(&segs[0].as_str()) { return Err(format!("{} is not one of the drive's folders ({})", segs[0], ROOTS.join(", "))); }
    Ok(segs)
}

/// The place on disk, refused when a link takes it out of the drive.
fn place(drive: &Path, rel: &str) -> Result<PathBuf, Response> {
    let segs = clean(rel).map_err(bad)?;
    let root = drive.canonicalize().map_err(|e| Response::error(404, &format!("the drive {} cannot be read ({e})", drive.display())))?;
    let p = segs.iter().fold(root.clone(), |a, s| a.join(s));
    let mut anc = p.as_path();
    while !anc.exists() { match anc.parent() { Some(x) => anc = x, None => break } }
    if !anc.canonicalize().map(|c| c.starts_with(&root)).unwrap_or(false) { return Err(bad(format!("{rel:?} leaves the drive"))); }
    Ok(p)
}

fn ms(m: &std::fs::Metadata) -> u64 {
    m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn num(r: &Request, k: &str) -> Result<u64, Response> {
    r.param(k).and_then(|v| v.parse().ok()).ok_or_else(|| bad(format!("?{k}= is a whole number of bytes")))
}

pub fn route(r: &Request, drive: Option<PathBuf>) -> Response {
    let Some(drive) = drive else { return Response::error(404, "no drive is known: build today's design from a drive folder first") };
    let path = r.param("path").unwrap_or_default();
    let done = match (r.method.as_str(), r.path.as_str()) {
        ("GET", "/v1/drive/fs/stat") => stat(&drive, &path),
        ("GET", "/v1/drive/fs/ls") => ls(&drive, &path),
        ("GET", "/v1/drive/fs/file") => file(&drive, &path),
        ("POST", "/v1/drive/fs/put") => put(&drive, &path, r),
        ("POST", "/v1/drive/fs/mkdir") => mkdir(&drive, &path),
        ("POST", "/v1/drive/fs/remove") => remove(&drive, &path, r.param("recursive").as_deref() == Some("1")),
        _ => Err(Response::error(404, "no such drive route")),
    };
    done.unwrap_or_else(|e| e)
}

fn stat(drive: &Path, rel: &str) -> Result<Response, Response> {
    let p = place(drive, rel)?;
    let m = std::fs::metadata(&p).map_err(|_| Response::error(404, &format!("{rel} is not on the drive")))?;
    Ok(Response::json(200, &json!({"kind": if m.is_dir() { "directory" } else { "file" }, "size": m.len(), "modified": ms(&m)})))
}

fn ls(drive: &Path, rel: &str) -> Result<Response, Response> {
    let p = place(drive, rel)?;
    if rel.is_empty() {
        let es: Vec<_> = ROOTS.iter().filter(|n| p.join(n).is_dir()).map(|n| json!({"name": n, "kind": "directory", "size": 0, "modified": 0})).collect();
        return Ok(Response::json(200, &json!({"entries": es})));
    }
    let rd = std::fs::read_dir(&p).map_err(|_| Response::error(404, &format!("{rel} is not a folder of the drive")))?;
    let mut es: Vec<_> = rd.flatten().filter_map(|e| {
        let name = e.file_name().into_string().ok()?;
        if name.starts_with(STAGE) { return None; }
        let m = e.metadata().ok()?;
        Some(json!({"name": name, "kind": if m.is_dir() { "directory" } else { "file" }, "size": m.len(), "modified": ms(&m)}))
    }).collect();
    es.sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
    Ok(Response::json(200, &json!({"entries": es})))
}

fn file(drive: &Path, rel: &str) -> Result<Response, Response> {
    let p = place(drive, rel)?;
    if !p.is_file() { return Err(Response::error(404, &format!("{rel} is not a file of the drive"))); }
    let b = std::fs::read(&p).map_err(|e| Response::error(500, &format!("{rel} could not be read: {e}")))?;
    let m = std::fs::metadata(&p).map(|m| ms(&m)).unwrap_or(0);
    Ok(Response { status: 200, kind: "application/octet-stream", body: b, extra: vec![("X-Modified".into(), m.to_string())] })
}

fn put(drive: &Path, rel: &str, r: &Request) -> Result<Response, Response> {
    let p = place(drive, rel)?;
    if rel.is_empty() || p.is_dir() { return Err(bad(format!("{rel:?} is not a file to write"))); }
    let (offset, total) = (num(r, "offset")?, num(r, "total")?);
    let (dir, name) = (p.parent().ok_or_else(|| bad("no folder".into()))?, p.file_name().and_then(|n| n.to_str()).unwrap_or(""));
    if !dir.is_dir() { return Err(Response::error(404, &format!("the folder of {rel} is not on the drive: make it first"))); }
    let stage = dir.join(format!("{STAGE}{name}"));
    let len = r.body.len() as u64;
    if offset + len > total { return Err(bad(format!("{rel}: {offset} + {len} bytes is more than the {total} it says it has"))); }
    if offset == 0 {
        std::fs::write(&stage, b"").map_err(|e| Response::error(500, &format!("{rel} could not be started: {e}")))?;
    } else if std::fs::metadata(&stage).map(|m| m.len()).ok() != Some(offset) {
        let _ = std::fs::remove_file(&stage);
        return Err(Response::error(409, &format!("{rel}: a part arrived out of order; nothing was put in place")));
    }
    let mut f = std::fs::OpenOptions::new().append(true).open(&stage).map_err(|e| Response::error(500, &format!("{rel} could not be written: {e}")))?;
    f.write_all(&r.body).and_then(|_| f.sync_all()).map_err(|e| Response::error(500, &format!("{rel} could not be written: {e}")))?;
    if offset + len < total { return Ok(Response::json(200, &json!({"ok": true, "done": false, "received": offset + len}))); }
    std::fs::rename(&stage, &p).map_err(|e| Response::error(500, &format!("{rel} could not be put in place: {e}")))?;
    let m = std::fs::metadata(&p).map(|m| ms(&m)).unwrap_or(0);
    Ok(Response::json(200, &json!({"ok": true, "done": true, "size": total, "modified": m})))
}

fn mkdir(drive: &Path, rel: &str) -> Result<Response, Response> {
    let p = place(drive, rel)?;
    if rel.is_empty() { return Err(bad("which folder?".into())); }
    if p.is_file() { return Err(Response::error(409, &format!("{rel} is a file"))); }
    std::fs::create_dir_all(&p).map_err(|e| Response::error(500, &format!("{rel} could not be made: {e}")))?;
    Ok(Response::json(200, &json!({"ok": true})))
}

fn remove(drive: &Path, rel: &str, recursive: bool) -> Result<Response, Response> {
    let p = place(drive, rel)?;
    if clean(rel).map_err(bad)?.len() < 2 { return Err(bad(format!("{rel:?} is one of the drive's own folders and is not removed"))); }
    let r = if p.is_dir() { if recursive { std::fs::remove_dir_all(&p) } else { std::fs::remove_dir(&p) } } else { std::fs::remove_file(&p) };
    match r {
        Ok(()) => Ok(Response::json(200, &json!({"ok": true}))),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Response::json(200, &json!({"ok": true, "was_not_there": true}))),
        Err(e) => Err(Response::error(409, &format!("{rel} was not removed: {e}"))),
    }
}

#[cfg(test)]
mod t {
    use super::*;
    use serde_json::Value;

    fn req(method: &str, route_: &str, query: &str, body: &[u8]) -> Request {
        Request { method: method.into(), path: route_.into(), query: query.into(), headers: vec![], body: body.to_vec() }
    }
    fn go(d: &Path, method: &str, route_: &str, query: &str, body: &[u8]) -> Response { route(&req(method, &format!("/v1/drive/fs/{route_}"), query, body), Some(d.to_path_buf())) }
    fn j(r: &Response) -> Value { serde_json::from_slice(&r.body).unwrap_or(Value::Null) }

    #[test]
    fn the_page_reads_and_writes_the_drive_inside_the_drive_only() {
        let d = std::env::temp_dir().join(format!("trinetra-drive-fs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join("groups/fdir")).unwrap();
        std::fs::write(d.join("README.txt"), b"not for the page").unwrap();
        // no drive known: said by name
        assert_eq!(route(&req("GET", "/v1/drive/fs/ls", "path=groups", b""), None).status, 404);
        // what it lists: the drive's own folders at the top, and nothing of the staging
        assert_eq!(j(&go(&d, "GET", "ls", "path=", b""))["entries"][0]["name"], "groups");
        assert_eq!(go(&d, "GET", "stat", "path=groups%2Ffdir", b"").status, 200);
        assert_eq!(go(&d, "GET", "stat", "path=groups%2Fnone", b"").status, 404);
        // a way out, a name no file has, a folder that is not the drive's: each refused by name
        for q in ["path=..%2Fx", "path=groups%2F..%2F..%2Fx", "path=README.txt", "path=%2Fetc%2Fpasswd", "path=groups%2Fa%5Cb", "path=groups%2F.upload~x", "path=groups%2F%2Fx"] {
            let r = go(&d, "GET", "file", q, b"");
            assert_eq!(r.status, 400, "{q}: {:?}", j(&r));
            assert!(j(&r)["error"].as_str().unwrap().contains("drive"), "{q}");
        }
        // a file goes in in parts and is in place only when the last arrives
        let body: Vec<u8> = (0..150u32).map(|i| (i % 251) as u8).collect();
        let put = |off: usize, end: usize| go(&d, "POST", "put", &format!("path=groups%2Ffdir%2Fa.node.tndb&offset={off}&total={}", body.len()), &body[off..end]);
        assert_eq!(j(&put(0, 60))["done"], false);
        assert!(!d.join("groups/fdir/a.node.tndb").exists(), "half a file is never the file");
        assert_eq!(put(100, 150).status, 409, "a part out of order is refused, and nothing is put in place");
        assert!(!d.join("groups/fdir/a.node.tndb").exists());
        assert_eq!(j(&put(0, 60))["done"], false);
        assert_eq!(j(&put(60, 150))["done"], true);
        let got = go(&d, "GET", "file", "path=groups%2Ffdir%2Fa.node.tndb", b"");
        assert_eq!(got.body, body);
        assert!(got.extra.iter().any(|(k, v)| k == "X-Modified" && v.parse::<u64>().unwrap() > 0));
        let names: Vec<String> = j(&go(&d, "GET", "ls", "path=groups%2Ffdir", b""))["entries"].as_array().unwrap().iter().map(|e| e["name"].as_str().unwrap().into()).collect();
        assert_eq!(names, vec!["a.node.tndb"], "no staging file is left");
        // a new version replaces it whole; a part past what it said is refused
        assert_eq!(j(&go(&d, "POST", "put", "path=groups%2Ffdir%2Fa.node.tndb&offset=0&total=3", b"abc"))["done"], true);
        assert_eq!(std::fs::read(d.join("groups/fdir/a.node.tndb")).unwrap(), b"abc");
        assert_eq!(go(&d, "POST", "put", "path=groups%2Ffdir%2Fa.node.tndb&offset=0&total=2", b"abc").status, 400);
        assert_eq!(std::fs::read(d.join("groups/fdir/a.node.tndb")).unwrap(), b"abc", "a refused put leaves the file as it was");
        // readable/ is the drive's too: a released design writes its readable files there (S8.12b, W8)
        assert_eq!(go(&d, "POST", "mkdir", "path=readable", b"").status, 200);
        assert_eq!(j(&go(&d, "POST", "put", "path=readable%2FStatus.csv&offset=0&total=2", b"a\n"))["done"], true);
        // an empty file; a folder that is not there yet is not made by a put
        assert_eq!(j(&go(&d, "POST", "put", "path=groups%2Ffdir%2Fe.editing&offset=0&total=0", b""))["done"], true);
        assert_eq!(go(&d, "POST", "put", "path=groups%2Fnew%2Fx&offset=0&total=1", b"x").status, 404);
        assert_eq!(go(&d, "POST", "mkdir", "path=groups%2Fnew%2Fnodes", b"").status, 200);
        assert!(d.join("groups/new/nodes").is_dir());
        // removing: a file, a folder only when asked, never the drive's own folders
        assert_eq!(go(&d, "POST", "remove", "path=groups%2Ffdir%2Fe.editing", b"").status, 200);
        assert_eq!(go(&d, "POST", "remove", "path=groups%2Fnew", b"").status, 409);
        assert_eq!(go(&d, "POST", "remove", "path=groups%2Fnew&recursive=1", b"").status, 200);
        assert!(!d.join("groups/new").exists());
        assert_eq!(go(&d, "POST", "remove", "path=groups", b"").status, 400);
        assert_eq!(go(&d, "GET", "nowhere", "", b"").status, 404);
        let _ = std::fs::remove_dir_all(&d);
    }
}
