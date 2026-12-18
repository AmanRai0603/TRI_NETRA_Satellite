//! The flight build in the installed app (docs/S8_INVENTORY.md S8.9): build the opened design's flight software to try, seal
//! the images, and sign a sealed image with a person's key.
//!
//!   GET  /v1/flight                the open design, the targets, the last build of each, and the sealed images
//!   POST /v1/flight/build  {target}   write the design's flight software into a scratch folder of the app's store (never the
//!                                     repository's fsw/), compile the target there and make its checks; seals nothing
//!   POST /v1/flight/seal   {target}   the same, then seal the image into the store (flight/images/*.tnfsw)
//!   GET  /v1/flight/images         every sealed image: identity (build id, algorithms hash, files), checks, signatures
//!   GET  /v1/flight/statement?file=F  what a person signs: the image's content hash (the page signs it with tnkeys.js)
//!   POST /v1/flight/sign   {file, role, signer, at, statement, content_hash, key_fingerprint, signature}
//!                                     the signature made in the browser; checked through the drive's registry (the group
//!                                     files' member_key rows) before it is recorded in the image's key_signature table
//!
//! Python runs tools/flight_build.py (the D3 interim rule: when Python or the tools are not found, the app refuses by name);
//! the signing and the listing are Rust (trinetra-design).
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::http::{Request, Response};
use crate::routes::{drive_dir, find_python, opened_file};
use adcs_sim::{data_root, store_root};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use trinetra_design::{chain, content, keys, open, Schema};

const TARGETS: [&str; 4] = ["posix", "posix-rs", "qemu", "qemu-rs"];
/// one build at a time: a second request while one runs is told so
static BUILDING: Mutex<()> = Mutex::new(());

pub fn route(r: &Request) -> Response {
    crate::seen();
    match (r.method.as_str(), r.path.as_str()) {
        ("GET", "/v1/flight") => overview(),
        ("POST", "/v1/flight/build") => build(r, false),
        ("POST", "/v1/flight/seal") => build(r, true),
        ("GET", "/v1/flight/images") => Response::json(200, &json!({"images": images()})),
        ("GET", "/v1/flight/statement") => statement(r),
        ("POST", "/v1/flight/sign") => sign(r),
        _ => Response::error(404, "no such page"),
    }
}

fn flight_dir() -> PathBuf { store_root().join("flight") }
fn images_dir() -> PathBuf { flight_dir().join("images") }

/// tools/flight_build.py: in the checkout beside the data folder, or in a kit beside the program.
fn find_flight_build() -> Option<PathBuf> {
    let root = data_root();
    let mut dirs = vec![root.clone()];
    if let Some(p) = root.parent() { dirs.push(p.to_path_buf()); }
    if let Ok(exe) = std::env::current_exe() { dirs.extend(exe.ancestors().skip(1).take(4).map(|d| d.to_path_buf())); }
    dirs.into_iter().map(|d| d.join("tools").join("flight_build.py")).find(|p| p.is_file())
}

/// The engine that writes the configuration blobs: $TRINETRA_ADCS, else `adcs` beside this program.
fn find_adcs() -> Option<PathBuf> {
    if let Some(p) = std::env::var_os("TRINETRA_ADCS").filter(|p| !p.is_empty()) { return Some(PathBuf::from(p)).filter(|p| p.is_file()); }
    let exe = std::env::current_exe().ok()?;
    let name = if cfg!(windows) { "adcs.exe" } else { "adcs" };
    Some(exe.parent()?.join(name)).filter(|p| p.is_file())
}

/// Why the flight build cannot run here, by name.
fn tools() -> Result<(PathBuf, PathBuf), Response> {
    let Some(py) = find_python() else {
        return Err(Response::error(501, "the flight build needs Python 3 and tools/flight_build.py, and no Python was found on this computer (a Rust flight build comes later); install Python 3"));
    };
    let Some(fb) = find_flight_build() else {
        return Err(Response::error(501, &format!("the flight build needs tools/flight_build.py, which was not found beside the data ({}) or the program (a Rust flight build comes later)", data_root().display())));
    };
    Ok((py, fb))
}

fn overview() -> Response {
    let (python, script) = match tools() { Ok((p, s)) => (json!(p.display().to_string()), json!(s.display().to_string())), Err(_) => (Value::Null, Value::Null) };
    let last: Value = TARGETS.iter().filter_map(|t| std::fs::read_to_string(flight_dir().join(format!("last_build.{t}.json"))).ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok()).map(|v| ((*t).to_string(), v))).collect::<serde_json::Map<_, _>>().into();
    Response::json(200, &json!({"design": opened_file().map(|f| f.display().to_string()), "targets": TARGETS, "python": python, "script": script,
        "last_build": last, "images": images(), "drive": drive_dir().map(|d| d.display().to_string()), "store": flight_dir().display().to_string()}))
}

/// W8 (docs/OPERATING_2_0.md §11): a released design on the drive, named by its place there (design/design-<version>.tnrel), and the
/// folder its flight images go to (the drive's design/flight/). Anything else is refused by name.
pub(crate) fn released_design(drive: &Path, rel: &str) -> Result<(PathBuf, PathBuf), String> {
    let name = rel.strip_prefix("design/").unwrap_or("");
    let ok = !name.is_empty() && !name.contains(['/', '\\']) && !name.contains("..") && name.starts_with("design-") && name.ends_with(".tnrel")
        && name.len() > "design-.tnrel".len() && name.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
    if !ok { return Err(format!("a released design is named by its place in the drive, design/design-<version>.tnrel: {rel:?} is not one")); }
    let p = drive.join("design").join(name);
    if !p.is_file() { return Err(format!("{rel} is not on the drive ({}): release the design first, then seal its images", drive.display())); }
    Ok((p, drive.join("design").join("flight")))
}

fn build(r: &Request, seal: bool) -> Response {
    let body: Value = match serde_json::from_slice(&r.body) { Ok(v) => v, Err(_) => return Response::error(400, "the request is not JSON") };
    let target = body["target"].as_str().unwrap_or("");
    if !TARGETS.contains(&target) { return Response::error(400, &format!("which target? ({}): {target:?} is not one", TARGETS.join(", "))); }
    // W8: {"design": "design/design-<version>.tnrel"} seals that released design's image into the drive's design/flight/
    let released = body["design"].as_str().filter(|s| !s.is_empty()).map(str::to_string);
    if released.is_some() && !seal { return Response::error(400, "a released design's images are sealed (POST /v1/flight/seal), not built to try"); }
    let (py, fb) = match tools() { Ok(t) => t, Err(e) => return e };
    let (design, images_folder) = match &released {
        Some(rel) => {
            let Some(drive) = drive_dir() else { return Response::error(409, "no drive is known: build today's design from the drive folder first, then release") };
            match released_design(&drive, rel) { Ok(x) => x, Err(e) => return Response::error(400, &e) }
        }
        None => match opened_file() {
            Some(d) => (d, images_dir()),
            None => return Response::error(404, "the app has no design open: build today's design from a drive folder, or open a design first"),
        },
    };
    let Ok(_one) = BUILDING.try_lock() else { return Response::error(409, "a flight build is already running: wait for it to finish") };
    let work = flight_dir().join("work");
    let mut cmd = std::process::Command::new(&py);
    cmd.arg(&fb).arg(if seal { "seal" } else { "build" }).args(["--design"]).arg(&design).arg("--work").arg(&work).args(["--target", target, "--json"]);
    if seal {
        if let Err(e) = std::fs::create_dir_all(&images_folder) { return Response::error(500, &format!("{} could not be made: {e}", images_folder.display())); }
        cmd.arg("--out").arg(&images_folder);
    }
    if let Some(a) = find_adcs() { cmd.env("TRINETRA_ADCS", a); }
    cmd.current_dir(fb.parent().and_then(|t| t.parent()).unwrap_or(Path::new(".")));
    let out = match cmd.output() { Ok(o) => o, Err(e) => return Response::error(500, &format!("{} could not be started: {e}", py.display())) };
    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
    let result: Option<Value> = stdout.lines().rev().find(|l| l.starts_with('{')).and_then(|l| serde_json::from_str(l).ok());
    let Some(mut result) = result else {
        let why = String::from_utf8_lossy(&[out.stderr.as_slice(), out.stdout.as_slice()].concat()).trim().to_string();
        let tail: Vec<&str> = why.lines().rev().take(12).collect::<Vec<_>>().into_iter().rev().collect();
        return Response::error(400, &format!("the flight build of {target} stopped: {}", tail.join(" / ")));
    };
    result["work"] = json!(work.display().to_string());
    result["sealed"] = json!(seal);
    if !seal { let _ = std::fs::create_dir_all(flight_dir()); let _ = std::fs::write(flight_dir().join(format!("last_build.{target}.json")), result.to_string()); }
    let image = if released.is_some() {
        let s = Schema::embedded().ok();
        result["file"].as_str().zip(s.as_ref()).and_then(|(f, s)| describe(&images_folder.join(f), s, registry(s).ok().as_deref()))
    } else { result["file"].as_str().and_then(|f| images().into_iter().find(|i| i["file"] == json!(f))) };
    if released.is_some() { result["folder"] = json!("design/flight"); }
    Response::json(200, &json!({"ok": true, "passed": result["ok"], "result": result, "image": image}))
}

/// A sealed image's name in the images folder: a plain file name, never a path.
fn image_path(name: &str) -> Result<PathBuf, Response> {
    if name.is_empty() || name.contains(['/', '\\']) || name.contains("..") || !name.ends_with(".tnfsw") {
        return Err(Response::error(400, "an image is named by its file in the store (design-<version>.<target>.tnfsw)"));
    }
    let p = images_dir().join(name);
    if !p.is_file() { return Err(Response::error(404, &format!("no sealed image {name}"))); }
    Ok(p)
}

/// The registry of the drive: every group file's registered keys. Refused by name when no drive is known.
fn registry(s: &Schema) -> Result<Vec<keys::Registered>, Response> {
    let Some(drive) = drive_dir() else {
        return Err(Response::error(409, "no drive is known, so no key can be checked: build today's design from a drive folder (or start the app with TRINETRA_DRIVE)"));
    };
    let groups = drive.join("groups");
    let mut files: Vec<PathBuf> = std::fs::read_dir(&groups).map(|d| d.filter_map(|e| e.ok()).map(|e| e.path()).filter(|p| p.is_dir())
        .filter_map(|p| { let n = p.file_name()?.to_str()?.to_string(); Some(p.join(format!("{n}.group.tndb"))) }).filter(|f| f.is_file()).collect()).unwrap_or_default();
    files.sort();
    if files.is_empty() { return Err(Response::error(409, &format!("the drive {} has no group file, so no key is registered", drive.display()))); }
    chain::registry_of(&files, s).map_err(|e| Response::error(500, &e.0))
}

fn images() -> Vec<Value> {
    let Ok(s) = Schema::embedded() else { return vec![] };
    let reg = registry(&s).ok();
    let mut names: Vec<PathBuf> = std::fs::read_dir(images_dir()).map(|d| d.filter_map(|e| e.ok()).map(|e| e.path())
        .filter(|p| p.extension().and_then(|x| x.to_str()) == Some("tnfsw")).collect()).unwrap_or_default();
    names.sort();
    names.iter().filter_map(|p| describe(p, &s, reg.as_deref())).collect()
}

/// One image's identity, checks and signatures, read from the file.
fn describe(p: &Path, s: &Schema, reg: Option<&[keys::Registered]>) -> Option<Value> {
    let c = rusqlite::Connection::open_with_flags(p, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY).ok()?;
    let img = c.query_row(r#"SELECT "target", "design_version", "design_fingerprint", "runtime_version", "toolchain", "built_at", "built_by", "image_sha256" FROM flight_image"#, [],
        |r| Ok((0..8).map(|i| r.get::<_, String>(i).unwrap_or_default()).collect::<Vec<_>>())).ok()?;
    let files: Vec<Value> = c.prepare(r#"SELECT "path", "sha256", length("bytes") FROM flight_file ORDER BY "path""#).ok()?
        .query_map([], |r| Ok(json!({"path": r.get::<_, String>(0)?, "sha256": r.get::<_, String>(1)?, "bytes": r.get::<_, i64>(2)?}))).ok()?.filter_map(|x| x.ok()).collect();
    let checks: Vec<Value> = c.prepare(r#"SELECT "name", "passed", "note" FROM flight_check ORDER BY rowid"#).ok()?
        .query_map([], |r| Ok(json!({"name": r.get::<_, String>(0)?, "passed": r.get::<_, i64>(1)? != 0, "note": r.get::<_, String>(2)?}))).ok()?.filter_map(|x| x.ok()).collect();
    drop(c);
    let sigs: Vec<Value> = match open(p, Some("flight_image"), s).and_then(|f| {
        let verdicts = match reg { Some(reg) => Some(chain::verify_file(&f, reg, s)?), None => None };
        Ok((f.rows("key_signature", s)?, verdicts))
    }) {
        Ok((rows, verdicts)) => rows.iter().enumerate().map(|(i, r)| {
            let t = |k: usize| match &r[k] { trinetra_design::Cell::Text(x) => x.clone(), _ => String::new() };
            let problem = verdicts.as_ref().map(|v| v[i].problem.clone()).unwrap_or_else(|| Some("no drive is known to check it against".into()));
            json!({"n": i + 1, "role": t(1), "signer": t(2), "key_fingerprint": t(3), "at": t(6), "statement": t(7), "holds": problem.is_none(), "problem": problem})
        }).collect(),
        Err(_) => vec![],
    };
    let algorithms = img[3].rsplit_once("alg ").map(|(_, a)| a.to_string()).unwrap_or_default();
    Some(json!({"file": p.file_name()?.to_str()?, "bytes": std::fs::metadata(p).map(|m| m.len()).unwrap_or(0), "target": img[0], "design_version": img[1],
        "design_fingerprint": img[2], "build_id": img[3], "algorithms": algorithms, "toolchain": img[4], "built_at": img[5], "built_by": img[6], "image_sha256": img[7],
        "files": files, "checks": checks, "signatures": sigs, "signed": !sigs.is_empty()}))
}

fn statement(r: &Request) -> Response {
    let Some(name) = r.param("file") else { return Response::error(400, "which image? (?file=design-<version>.<target>.tnfsw)") };
    let p = match image_path(&name) { Ok(p) => p, Err(e) => return e };
    let Ok(s) = Schema::embedded() else { return Response::error(500, "the schema could not be read") };
    match open(&p, Some("flight_image"), &s).and_then(|f| content::content_hash(&f, &s)) {
        Ok(h) => Response::json(200, &json!({"file": name, "content_hash": h, "revision": 0, "scheme": keys::SIGNATURE_SCHEME})),
        Err(e) => Response::error(500, &format!("{name}: {}", e.0)),
    }
}

fn sign(r: &Request) -> Response {
    let body: Value = match serde_json::from_slice(&r.body) { Ok(v) => v, Err(_) => return Response::error(400, "the request is not JSON") };
    let text = |k: &str| body[k].as_str().unwrap_or("").to_string();
    for k in ["file", "role", "signer", "at", "content_hash", "key_fingerprint", "signature"] {
        if text(k).is_empty() { return Response::error(400, &format!("a signature needs its {k}")); }
    }
    let p = match image_path(&text("file")) { Ok(p) => p, Err(e) => return e };
    let Ok(s) = Schema::embedded() else { return Response::error(500, "the schema could not be read") };
    let reg = match registry(&s) { Ok(r) => r, Err(e) => return e };
    let st = keys::Statement { role: text("role"), signer: text("signer"), revision: body["revision"].as_i64().unwrap_or(0), content_hash: text("content_hash"),
        at: text("at"), statement: text("statement") };
    match chain::accept_signature(&p, &reg, &st, &text("key_fingerprint"), &text("signature"), &s) {
        Ok(()) => {
            let img = describe(&p, &s, Some(&reg));
            Response::json(200, &json!({"ok": true, "image": img}))
        }
        Err(e) => Response::error(403, &format!("the signature was refused: {}", e.0)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// W8 (S8.12b): a release's images are sealed from the released design on the drive, into its design/flight/; the design is named
    /// by its place in the drive, and anything else is refused by name.
    #[test]
    fn a_released_design_is_named_by_its_place_in_the_drive_and_nothing_else() {
        let d = std::env::temp_dir().join(format!("flight-released-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join("design")).unwrap();
        std::fs::write(d.join("design").join("design-2026.12.1.tnrel"), b"x").unwrap();
        let (design, out) = released_design(&d, "design/design-2026.12.1.tnrel").unwrap();
        assert_eq!(design, d.join("design").join("design-2026.12.1.tnrel"));
        assert_eq!(out, d.join("design").join("flight"));
        for bad in ["design/../x.tnrel", "/etc/passwd", "design/design.tnrel", "groups/fdir/releases/fdir-0.1.tnrel", "design/design-2026.12.1.tndb", "design/flight/design-1.tnrel"] {
            let e = released_design(&d, bad).unwrap_err();
            assert!(e.contains("design/design-<version>.tnrel"), "{bad}: {e}");
        }
        let e = released_design(&d, "design/design-2026.12.2.tnrel").unwrap_err();
        assert!(e.contains("not on the drive"), "{e}");
        let _ = std::fs::remove_dir_all(&d);
    }
}
