//! What each request does. Reading routes are GET; the three that change something (fly,
//! quit, and the page's heartbeat) are POST and carry the page's own header.
//!
//!   GET  /                 the shell (apps/TRI-NETRA.html, the one application's page; the earlier screens, /legacy, were removed in S8.16)
//!   Campaigns, sweeps and soft OILS: campaign.rs (/v1/campaigns, /v1/campaign*, /v1/sweep*, /v1/oils); POST /v1/run takes "set" and fsw "qemu".
//!   Variations: variation.rs (POST /v1/variation/run); a run flown for a variation keeps variation.json beside its manifest, and
//!   /v1/runs and /v1/run name it.
//!   GET  /v1/design/file   the design database the app opened, as its bytes
//!   GET  /v1/evidence?case=C...  the runs that judge each case, as the files tools/evaluate.py and health.py read (tools/evidence_files.py)
//!   POST /v1/design/build  {drive} build today's design from a drive folder (tools/design_build.py, when Python is found; else refused by name)
//!   GET|POST /v1/flight...  the flight build: build to try, seal, sign a sealed image (flight.rs, S8.9)
//!   GET/POST /v1/drive/fs/...  the drive's files for the page's writes (drive_fs.rs: stat, ls, file, put, mkdir, remove)
//!   GET  /v1/version     who is answering
//!   GET  /v1/catalogue     cases, scenarios  POST /v1/run         fly one scenario
//!   GET  /v1/runs          every run, with the design fingerprint and flight software build id its manifest records
//!   GET  /v1/run?run=R     one run: provenance, metrics, design, fsw, and the sealed flight image it names (flight_build.py which)
//!   GET  /v1/export?run=R  a run as .trinetra                     POST /v1/ping, /v1/quit
//!   GET  /v1/design        the design database's groups          GET  /v1/design/case?case=C  its rows
//!   GET  /v1/figures?run=R its figures' names    GET  /v1/figure?run=R&name=N  one, SVG
//!   GET  /v1/report?run=R&format=pdf|html  its report (adcs-plot, the one plotting module)
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::http::{Request, Response};
use adcs_sim::{config::Config, data_root, run, store, store_root};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static SHELL: &str = include_str!("shell.html");
/// the design database the shell built or was given: it comes before the engine's own design file
static OPENED: Mutex<Option<PathBuf>> = Mutex::new(None);
/// the drive folder today's design was last built from: its group files tell the page who the people are (S8.10)
static DRIVE: Mutex<Option<PathBuf>> = Mutex::new(None);
static ICON: &[u8] = include_bytes!("../icon/trinetra.png");
/// one flight at a time: a second request while one flies is told so, not queued
pub(crate) static FLYING: Mutex<()> = Mutex::new(());

pub fn route(r: &Request, port: u16) -> Response {
    if r.path.starts_with("/v1/drive/fs/") { return drive_files(r); }   // S8.11a: the drive's files, in their own block below
    match (r.method.as_str(), r.path.as_str()) {
        ("GET", "/") => { crate::seen(); Response { status: 200, kind: "text/html; charset=utf-8", body: SHELL.as_bytes().to_vec(), extra: vec![] } }
        ("GET", "/v1/design/file") => design_file_bytes(),
        (_, p) if p.starts_with("/v1/flight") => crate::flight::route(r),
        (_, p) if p == "/v1/scenario" || p.starts_with("/v1/scenario/") => crate::routes_scenario::route(r),   // B2 (PLAN_3_0 §4.3)
        (_, p) if p.starts_with("/v1/proposal") => crate::routes_proposal::route(r, &store_root().join("proposals")),   // 3.0.0 D3: the Edit screen
        (_, p) if p.starts_with("/v1/matlab/") => crate::routes_matlab::route(r),   // 3.0.0 A6: the MATLAB screen
        ("GET", "/v1/drive") => drive_groups(),
        ("GET", "/v1/drive/group") => drive_group_file(r),
        ("GET", "/v1/evidence") => evidence(r),
        ("POST", "/v1/design/build") => design_build(r),
        ("GET", "/icon.png") => Response { status: 200, kind: "image/png", body: ICON.to_vec(), extra: vec![] },
        ("GET", "/v1/version") => Response::json(200, &json!({"app": "trinetra", "version": version(), "engine": adcs_sim::ENGINE, "port": port,
            "data": data_root().display().to_string(), "store": store_root().display().to_string(), "design": design()})),
        ("GET", "/v1/catalogue") => catalogue(),
        ("GET", "/v1/figures") => figures(r),
        ("GET", "/v1/figure") => figure(r),
        ("GET", "/v1/report") => report(r),
        ("GET", "/v1/design") => design_summary(),
        ("GET", "/v1/design/case") => design_case(r),
        ("GET", "/v1/runs") => runs(),
        ("GET", "/v1/campaigns") => crate::campaign::campaigns(),
        ("POST", "/v1/campaign/run") => crate::campaign::run(r),
        ("GET", "/v1/campaign/status") => crate::campaign::status(),
        ("POST", "/v1/campaign/stop") => crate::campaign::stop(r),
        ("GET", "/v1/campaign") => crate::campaign::campaign(r),
        ("GET", "/v1/sweep") => crate::campaign::sweep(r),
        ("GET", "/v1/sweep/figure") => crate::campaign::sweep_figure(r),
        ("GET", "/v1/oils") => crate::campaign::oils(),
        ("POST", "/v1/variation/run") => crate::variation::run(r),
        ("GET", "/v1/run") => one_run(r),
        ("GET", "/v1/export") => export(r),
        ("POST", "/v1/run") => fly(r),
        ("POST", "/v1/ping") => { crate::seen(); Response::json(200, &json!({"ok": true})) }
        ("POST", "/v1/quit") => { crate::QUIT.store(true, std::sync::atomic::Ordering::Relaxed); Response::json(200, &json!({"ok": true, "quitting": true})) }
        _ => Response::error(404, "no such page"),
    }
}

fn version() -> String {
    std::fs::read_to_string(data_root().join("VERSION")).ok().and_then(|v| v.lines().next().map(|l| l.trim_start_matches("TRI-NETRA ADCS ").trim().to_string()))
        .or_else(|| std::fs::read_to_string(data_root().join("../VERSION")).ok().map(|v| v.trim().to_string()))
        .unwrap_or_else(|| env!("CARGO_PKG_VERSION").into())
}

/// Every case (with its title) and every scenario (with its label, case and product), from the
/// design database when the app reads one (adcs_sim::source), else from the data folder.
fn catalogue() -> Response {
    let root = data_root();
    let mut cases = vec![];
    for f in adcs_sim::source::list(&root.join("cases")) {
        if f.extension().and_then(|x| x.to_str()) != Some("csv") || f.file_stem().and_then(|x| x.to_str()) == Some("case_template") { continue; }
        if let Ok(c) = adcs_sim::case::Case::read(&f) { cases.push(json!({"id": c.id, "title": c.title, "class": c.class})); }
    }
    let mut scen = vec![];
    for f in adcs_sim::source::list(&root.join("data/scenarios")) {
        if f.extension().and_then(|x| x.to_str()) != Some("json") { continue; }
        let Ok(v) = adcs_sim::json::read(&f) else { continue };
        // the classes its product fits (D3, B1): the cases it flies on besides its own; none when the product cannot be read
        let fits = v["product"].as_str().and_then(|p| adcs_sim::config::product_classes(&root, p).ok()).unwrap_or_default();
        scen.push(json!({"id": f.file_stem().and_then(|x| x.to_str()).unwrap_or(""), "label": v["label"], "case": v["case"],
                         "product": v["product"], "classes": fits, "duration_s": v["time"]["duration_s"]}));
    }
    Response::json(200, &json!({"cases": cases, "scenarios": scen, "design": design()}))
}

/// The design database's groups (with their release and node count), read-only.
fn design_summary() -> Response {
    let Some(d) = adcs_sim::source::current().ok().flatten() else { return Response::json(200, &json!({"design": null, "groups": []})) };
    let q = || -> rusqlite::Result<Vec<Value>> {
        let c = rusqlite::Connection::open_with_flags(&d.file, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let mut s = c.prepare(r#"SELECT g."id", g."version", (SELECT COUNT(*) FROM design_node n WHERE n."group_id" = g."id") FROM design_group g ORDER BY g."id""#)?;
        let rows = s.query_map([], |r| Ok(json!({"id": r.get::<_, String>(0)?, "version": r.get::<_, Option<String>>(1)?, "nodes": r.get::<_, i64>(2)?})))?;
        rows.collect()
    };
    match q() {
        Ok(g) => Response::json(200, &json!({"design": design(), "groups": g})),
        Err(e) => Response::error(500, &format!("the design database could not be read: {e}")),
    }
}

/// One case's rows as the design database holds them, each with the node that declares it.
fn design_case(r: &Request) -> Response {
    let Some(d) = adcs_sim::source::current().ok().flatten() else { return Response::error(404, "the app reads no design database") };
    let id = r.param("case").unwrap_or_default();
    if let Err(e) = adcs_sim::config::check_id("case", &id) { return failed(&e); }
    let q = || -> rusqlite::Result<Vec<Value>> {
        let c = rusqlite::Connection::open_with_flags(&d.file, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let mut s = c.prepare(r#"SELECT "key", "label", "value", "unit", "node" FROM design_case WHERE "case_id" = ?1 ORDER BY "ord""#)?;
        let rows = s.query_map([&id], |r| Ok(json!({"key": r.get::<_, Option<String>>(0)?, "label": r.get::<_, Option<String>>(1)?,
            "value": r.get::<_, Option<String>>(2)?, "unit": r.get::<_, Option<String>>(3)?, "node": r.get::<_, Option<String>>(4)?})))?;
        rows.collect()
    };
    match q() {
        Ok(rows) if rows.is_empty() => Response::error(404, &format!("no case {id} in the design database")),
        Ok(rows) => Response::json(200, &json!({"case": id, "rows": rows})),
        Err(e) => Response::error(500, &format!("the design database could not be read: {e}")),
    }
}

/// The design database the shell shows: the one it built, else the one the engine reads.
pub(crate) fn opened_file() -> Option<PathBuf> {
    if let Some(p) = OPENED.lock().unwrap_or_else(|p| p.into_inner()).clone() { return Some(p); }
    adcs_sim::source::current().ok().flatten().map(|d| d.file.clone())
}

/// GET /v1/design/file: the bytes of the database the app opened.
fn design_file_bytes() -> Response {
    let Some(f) = opened_file() else { return Response::error(404, "the app has no design database open: build today's design from a drive folder, or start it with TRINETRA_DESIGN") };
    match std::fs::read(&f) {
        Ok(b) => Response { status: 200, kind: "application/octet-stream", body: b, extra: vec![] },
        Err(e) => Response::error(500, &format!("{} could not be read: {e}", f.display())),
    }
}

/// GET /v1/drive: the drive today's design was built from and its groups (the folders of groups/ that hold their group file).
fn drive_groups() -> Response {
    let Some(drive) = drive_dir() else {
        return Response::error(404, "no drive is known: build today's design from a drive folder first");
    };
    let groups = drive.join("groups");
    let mut ids: Vec<String> = std::fs::read_dir(&groups).map(|d| d.filter_map(|e| e.ok())
        .filter(|e| e.path().is_dir()).filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| groups.join(n).join(format!("{n}.group.tndb")).is_file()).collect()).unwrap_or_default();
    ids.sort();
    Response::json(200, &json!({"drive": drive.display().to_string(), "groups": ids}))
}

/// GET /v1/drive/group?id=G: that group's file (groups/G/G.group.tndb) as the drive holds it, for the page to read who the people are.
fn drive_group_file(r: &Request) -> Response {
    let Some(id) = r.param("id") else { return Response::error(400, "which group? (?id=fdir)") };
    if let Err(e) = adcs_sim::config::check_id("group", &id) { return failed(&e); }
    let Some(drive) = drive_dir() else {
        return Response::error(404, "no drive is known: build today's design from a drive folder first");
    };
    let f = drive.join("groups").join(&id).join(format!("{id}.group.tndb"));
    match std::fs::read(&f) {
        Ok(b) => Response { status: 200, kind: "application/octet-stream", body: b, extra: vec![] },
        Err(_) => Response::error(404, &format!("group {id} has no group file on the drive")),
    }
}

// ---- S8.11a: the drive's files, for the page's writes (crate::drive_fs): the drive today's design was built from, and nothing else ----
fn drive_files(r: &Request) -> Response {
    let drive = DRIVE.lock().unwrap_or_else(|p| p.into_inner()).clone();
    crate::drive_fs::route(r, drive)
}

fn read_json(p: &Path) -> Option<Value> { std::fs::read_to_string(p).ok().and_then(|s| serde_json::from_str(&s).ok()) }

/// GET /v1/evidence?case=C&case=D: the evidence the page's closures and health map judge, which the design database does not
/// hold: the same files tools/evidence_files.py bundles, as {"files": {path: JSON}}, the path as the repository names it. The
/// design loop's Monte Carlo and selection of each case, the campaigns' summaries of the cases and the definition of each edge
/// campaign, the metric kinds, and the sensitivity studies of the cases. A file that is not there is not in the answer; the
/// page says which row has no evidence.
fn evidence(r: &Request) -> Response {
    let cases: Vec<String> = r.query.split('&').filter_map(|p| p.split_once('=')).filter(|(n, _)| *n == "case").map(|(_, v)| crate::http::decode(v)).collect();
    if cases.is_empty() { return Response::error(400, "which case? (?case=ais_3u)"); }
    for c in &cases { if let Err(e) = adcs_sim::config::check_id("case", c) { return failed(&e); } }
    let (data, store) = (data_root(), store_root());
    let mut files = serde_json::Map::new();
    let mut take = |key: String, path: PathBuf| { if let Some(v) = read_json(&path) { files.insert(key, v); } };
    take("matlab_sils/data/scenario_schema.json".into(), data.join("data/scenario_schema.json"));
    for c in &cases {
        take(format!("matlab_sils/store/pipeline/{c}/mc/summary.json"), store.join(format!("pipeline/{c}/mc/summary.json")));
        take(format!("matlab_sils/store/pipeline/{c}/selection.json"), store.join(format!("pipeline/{c}/selection.json")));
        take(format!("matlab_sils/store/pipeline/{c}/soft_oils.json"), store.join(format!("pipeline/{c}/soft_oils.json")));
    }
    let mut dirs: Vec<PathBuf> = std::fs::read_dir(store.join("results_engine/campaigns")).map(|d| d.filter_map(|e| e.ok()).map(|e| e.path()).collect()).unwrap_or_default();
    dirs.sort();
    for d in dirs {
        let Some(name) = d.file_name().and_then(|n| n.to_str()).map(|n| n.to_string()) else { continue };
        let Some(s) = read_json(&d.join("summary.json")) else { continue };
        if !cases.iter().any(|c| s["case"] == json!(c)) { continue; }
        let id = s["id"].as_str().unwrap_or("").to_string();
        let edge = s["type"] == json!("edge") && adcs_sim::config::check_id("campaign", &id).is_ok();
        take(format!("matlab_sils/store/results_engine/campaigns/{name}/summary.json"), d.join("summary.json"));
        if edge { take(format!("matlab_sils/data/campaigns/{id}.json"), data.join(format!("data/campaigns/{id}.json"))); }
    }
    let sens = [data.join("../results/sensitivity.json"), data.join("results/sensitivity.json")].into_iter().find_map(|p| read_json(&p));
    if let Some(mut s) = sens {
        if let Some(st) = s["studies"].as_array().cloned() {
            s["studies"] = Value::Array(st.into_iter().filter(|x| cases.iter().any(|c| x["case"] == json!(c))).collect());
        }
        files.insert("results/sensitivity.json".into(), s);
    }
    // the System workspace's budgets (S8.8): the pointing budget and the loop margins, the entries of the cases only
    let tool_out = |name: &str| [data.join("../results").join(name), data.join("results").join(name)].into_iter().find_map(|p| read_json(&p));
    if let Some(Value::Array(pb)) = tool_out("pointing_budget.json") {
        files.insert("results/pointing_budget.json".into(), Value::Array(pb.into_iter().filter(|x| cases.iter().any(|c| x["case"] == json!(c))).collect()));
    }
    if let Some(Value::Object(mg)) = tool_out("MARGINS.json") {
        files.insert("results/MARGINS.json".into(), Value::Object(mg.into_iter().filter(|(_, v)| cases.iter().any(|c| v["case"] == json!(c))).collect()));
    }
    Response::json(200, &json!({"files": files}))
}

/// The drive the design was built from, or the one the app was started with (TRINETRA_DRIVE) beside a design it opened from a file.
pub(crate) fn drive_dir() -> Option<PathBuf> {
    DRIVE.lock().unwrap_or_else(|p| p.into_inner()).clone()
        .or_else(|| std::env::var_os("TRINETRA_DRIVE").filter(|d| !d.is_empty()).map(PathBuf::from).filter(|d| d.join("groups").is_dir()))
}

/// A program on PATH (or the one named by $TRINETRA_PYTHON), without running anything.
pub(crate) fn find_python() -> Option<PathBuf> {
    if let Some(p) = std::env::var_os("TRINETRA_PYTHON").filter(|p| !p.is_empty()) { return Some(PathBuf::from(p)).filter(|p| p.is_file()); }
    let path = std::env::var_os("PATH")?;
    let names: &[&str] = if cfg!(windows) { &["python.exe", "python3.exe"] } else { &["python3", "python"] };
    std::env::split_paths(&path).flat_map(|d| names.iter().map(move |n| d.join(n))).find(|p| p.is_file())
}

/// tools/design_build.py: in the checkout beside the data folder, or in a kit beside the program.
fn find_builder() -> Option<PathBuf> {
    let root = data_root();
    let mut dirs = vec![root.clone()];
    if let Some(p) = root.parent() { dirs.push(p.to_path_buf()); }
    if let Ok(exe) = std::env::current_exe() { dirs.extend(exe.ancestors().skip(1).take(4).map(|d| d.to_path_buf())); }
    dirs.into_iter().map(|d| d.join("tools").join("design_build.py")).find(|p| p.is_file())
}

/// POST /v1/design/build {drive}: today's design from a drive folder, opened for the shell. Until the
/// builder is ported to Rust (D3's interim rule) it runs tools/design_build.py, and refuses by name
/// when Python or the tools are not found.
fn design_build(r: &Request) -> Response {
    crate::seen();
    let body: Value = match serde_json::from_slice(&r.body) { Ok(v) => v, Err(_) => return Response::error(400, "the request is not JSON") };
    let drive = body["drive"].as_str().unwrap_or("").trim().to_string();
    if drive.is_empty() { return Response::error(400, "which drive? ({\"drive\": the shared drive's folder})"); }
    let dp = Path::new(&drive);
    if !dp.is_dir() { return Response::error(400, &format!("{drive} is not a folder on this computer: give the shared drive's folder")); }
    if !dp.join("groups").is_dir() { return Response::error(400, &format!("{drive} is not a TRI-NETRA drive: it has no groups folder")); }
    let Some(py) = find_python() else {
        return Response::error(501, "building today's design needs Python 3 and tools/design_build.py, and no Python was found on this computer (a Rust builder comes later); install Python 3, or build design.tndb where it is installed and open that file");
    };
    let Some(builder) = find_builder() else {
        return Response::error(501, &format!("building today's design needs tools/design_build.py, which was not found beside the data ({}) or the program (a Rust builder comes later); open a design.tndb built elsewhere", data_root().display()));
    };
    let dir = store_root().join("design");
    if let Err(e) = std::fs::create_dir_all(&dir) { return Response::error(500, &format!("{} could not be made: {e}", dir.display())); }
    let tmp = dir.join(format!("today.{}.building.tndb", std::process::id()));
    let out = dir.join("today.tndb");
    let _ = std::fs::remove_file(&tmp);
    let run = std::process::Command::new(&py).arg(&builder).arg(&drive).arg("--out").arg(&tmp)
        .current_dir(builder.parent().and_then(|t| t.parent()).unwrap_or(Path::new("."))).output();
    let run = match run { Ok(o) => o, Err(e) => return Response::error(500, &format!("{} could not be started: {e}", py.display())) };
    if !run.status.success() {
        let _ = std::fs::remove_file(&tmp);
        let why = String::from_utf8_lossy(&[run.stderr.as_slice(), run.stdout.as_slice()].concat()).trim().to_string();
        return Response::error(400, &format!("today's design could not be built from {drive}: {}", why.lines().last().unwrap_or("the builder gave no reason")));
    }
    if let Err(e) = std::fs::rename(&tmp, &out) { return Response::error(500, &format!("the built design could not be put at {}: {e}", out.display())); }
    *OPENED.lock().unwrap_or_else(|p| p.into_inner()) = Some(out.clone());
    *DRIVE.lock().unwrap_or_else(|p| p.into_inner()) = Some(dp.to_path_buf());
    let count = |sql: &str| -> i64 {
        rusqlite::Connection::open_with_flags(&out, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY).and_then(|c| c.query_row(sql, [], |r| r.get(0))).unwrap_or(-1)
    };
    Response::json(200, &json!({"ok": true, "file": out.display().to_string(), "groups": count("SELECT COUNT(*) FROM design_group"), "nodes": count("SELECT COUNT(*) FROM design_node")}))
}

/// The design database the app reads, or null when it reads the data folder's files.
fn design() -> Value {
    match adcs_sim::source::current().ok().flatten() {
        Some(d) => json!({"file": d.file.display().to_string(), "fingerprint": d.fingerprint}),
        None => Value::Null,
    }
}

/// A run folder named by the page, inside the store or not at all.
fn run_dir(r: &Request) -> Result<PathBuf, Response> {
    let rel = r.param("run").ok_or_else(|| Response::error(400, "which run? (?run=...)"))?;
    run_dir_named(&rel)
}

/// The same, for a run named by its folder inside the store.
pub(crate) fn run_dir_named(rel: &str) -> Result<PathBuf, Response> {
    let rel_path = Path::new(rel);
    if rel.is_empty() || rel_path.is_absolute() || rel_path.components().any(|c| !matches!(c, std::path::Component::Normal(_))) {
        return Err(Response::error(400, "a run is named by its folder inside the store"));
    }
    let d = store_root().join(rel_path);
    if !d.join("manifest.json").is_file() { return Err(Response::error(404, "no such run")); }
    // a symbolic link inside the store must not lead out of it
    let (canon, root) = (std::fs::canonicalize(&d), std::fs::canonicalize(store_root()));
    if !matches!((canon, root), (Ok(c), Ok(r)) if c.starts_with(&r)) { return Err(Response::error(404, "no such run")); }
    Ok(d)
}

/// Where the sealed flight images are listed: $TRINETRA_IMAGES, else results/flight_images beside the data folder (a checkout),
/// else flight_images in a kit.
fn images_dir() -> PathBuf {
    if let Some(d) = std::env::var_os("TRINETRA_IMAGES").filter(|d| !d.is_empty()) { return d.into(); }
    let root = data_root();
    [root.join("../results/flight_images"), root.join("results/flight_images"), root.join("flight_images")].into_iter()
        .find(|d| d.join("index.json").is_file()).unwrap_or_else(|| root.join("../results/flight_images"))
}

/// A build id names algorithms as tools/flight_build.py ID_RE says: trinetra-fsw-(c|rs)/N.N.N (adcs-fswcfg/1) alg <16 hex>.
fn names_algorithms(id: &str) -> bool {
    let Some(rest) = id.strip_prefix("trinetra-fsw-") else { return false };
    let Some(rest) = rest.strip_prefix("c/").or_else(|| rest.strip_prefix("rs/")) else { return false };
    let Some((ver, tail)) = rest.split_once(' ') else { return false };
    let v: Vec<&str> = ver.split('.').collect();
    let hex = tail.strip_prefix("(adcs-fswcfg/1) alg ").unwrap_or("");
    v.len() == 3 && v.iter().all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
        && hex.len() == 16 && hex.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// Which sealed image a run flew, by the rule of tools/flight_build.py `which`: the manifest's fsw.build_id is the image's
/// runtime_version (less the link suffix); an image of the run's target is preferred. State: named, not_recorded,
/// names_no_algorithms, no_images (no index in `dir`) or no_match.
fn image_named(m: &Value, dir: &Path) -> Value {
    let imp = m["fsw"]["impl"].as_str().unwrap_or("");
    let bid = m["fsw"]["build_id"].as_str().unwrap_or("");
    if bid.is_empty() { return json!({"state": "not_recorded", "build_id": null, "images": []}); }
    let rv = bid.strip_suffix(" via adcs-link/1").unwrap_or(bid);
    if !names_algorithms(rv) { return json!({"state": "names_no_algorithms", "build_id": bid, "images": []}); }
    let Some(index) = read_json(&dir.join("index.json")) else { return json!({"state": "no_images", "build_id": bid, "images": [], "dir": dir.display().to_string()}) };
    const IMPL_TARGET: [(&str, &str); 6] = [("c (in-process)", "posix"), ("rust (in-process)", "posix-rs"), ("obc_qemu_rs.elf", "qemu-rs"),
        ("obc_qemu.elf", "qemu"), ("obc_posix_rs", "posix-rs"), ("obc_posix", "posix")];
    let target = IMPL_TARGET.iter().find(|(k, _)| imp.contains(k)).map(|(_, t)| *t);
    let found: Vec<&Value> = index["images"].as_array().map(|a| a.iter().filter(|i| i["runtime_version"].as_str() == Some(rv)).collect()).unwrap_or_default();
    let exact: Vec<&Value> = found.iter().copied().filter(|i| i["target"].as_str() == target).collect();
    let chosen = if exact.is_empty() { &found } else { &exact };
    let images: Vec<Value> = chosen.iter().map(|i| {
        let t = i["target"].as_str().unwrap_or("");
        let how = if Some(t) != target { format!("the same algorithms and runtime version, sealed for {t}") }
            else if t.starts_with("qemu") { "the same runtime version (the run records its build id, not the firmware's hash)".to_string() }
            else { "the same sources and runtime version (the engine compiles them into itself, in-process)".to_string() };
        json!({"file": i["file"], "target": t, "design_version": i["design_version"], "design_fingerprint": i["design_fingerprint"],
               "image_sha256": i["image_sha256"], "signed": i["signed"], "how": how})
    }).collect();
    json!({"state": if images.is_empty() { "no_match" } else { "named" }, "build_id": bid, "images": images, "runtime_version": rv})
}

fn runs() -> Response {
    let root = store_root();
    let found = if root.is_dir() { store::list(&root).unwrap_or_default() } else { vec![] };
    let mut out: Vec<Value> = found.iter().map(|f| {
        let (p, x) = f.verdicts();
        json!({"run": f.dir.strip_prefix(&root).unwrap_or(&f.dir).display().to_string().replace('\\', "/"),
               "scenario": f.m["scenario"], "case": f.m["case"], "created": f.m["created_utc"], "pass": p, "fail": x, "fsw": f.m["fsw"]["impl"],
               "design": f.m["inputs"]["design"]["fingerprint"],
               // S8.7: the variation a run was flown for, and as what (its base, or the variation)
               "variation": crate::variation::tag(&f.dir).map(|t| json!({"id": t["id"], "role": t["role"]})).unwrap_or(Value::Null),
               // the index keeps a summary of the manifest; the build id is read from the manifest itself
               "build_id": read_json(&f.dir.join("manifest.json")).map(|m| m["fsw"]["build_id"].clone()).unwrap_or(Value::Null)})
    }).collect();
    out.sort_by(|a, b| b["created"].as_str().unwrap_or("").cmp(a["created"].as_str().unwrap_or("")));
    Response::json(200, &json!({"store": root.display().to_string(), "runs": out}))
}

/// An engine error as an answer: a refused input is the page's to fix (400), anything
/// else is a failure here (500).
fn failed(e: &adcs_sim::Error) -> Response {
    Response::error(if e.kind == adcs_sim::Kind::Refused { 400 } else { 500 }, e.message())
}

fn one_run(r: &Request) -> Response {
    let d = match run_dir(r) { Ok(d) => d, Err(e) => return e };
    let m: Value = std::fs::read_to_string(d.join("manifest.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null);
    Response::json(200, &json!({"text": store::show(&d).unwrap_or_else(String::from), "metrics": m["metrics"], "inputs": m["inputs"],
        "design": m["inputs"]["design"], "fsw": m["fsw"], "oils": m["oils"], "flight_image": image_named(&m, &images_dir()),
        "variation": crate::variation::tag(&d).unwrap_or(Value::Null)}))
}

/// A run's figures, drawn by adcs-plot from its manifest and time series (refused, with how to fly
/// it again, when its channels were thinned).
fn drawn(r: &Request) -> Result<(Value, Vec<(String, adcs_plot::Figure)>), Response> {
    let d = run_dir(r)?;
    let m: Value = std::fs::read_to_string(d.join("manifest.json")).ok().and_then(|s| serde_json::from_str(&s).ok())
        .ok_or_else(|| Response::error(500, "the run's manifest could not be read"))?;
    let ch = std::fs::read_to_string(d.join("channels.csv"))
        .map_err(|_| Response::error(404, "this run kept no time series (thinned): fly it again to draw it"))?;
    let ch = adcs_plot::Channels::parse(&ch).map_err(|e| Response::error(500, &format!("channels.csv: {e}")))?;
    Ok((m.clone(), adcs_plot::run_figures(&m, &ch, true)))
}

fn figures(r: &Request) -> Response {
    match drawn(r) {
        Ok((_, f)) => Response::json(200, &json!({"figures": f.iter().map(|(n, x)| json!({"name": n, "title": x.title.lines().last().unwrap_or("")})).collect::<Vec<_>>()})),
        Err(e) if e.status == 404 => Response::json(200, &json!({"figures": [], "thinned": true})),
        Err(e) => e,
    }
}

fn figure(r: &Request) -> Response {
    let name = r.param("name").unwrap_or_default();
    match drawn(r) {
        Ok((_, f)) => match f.into_iter().find(|(n, _)| *n == name) {
            Some((_, x)) => Response { status: 200, kind: "image/svg+xml", body: x.to_svg().into_bytes(), extra: vec![] },
            None => Response::error(404, &format!("no figure {name:?} for this run")),
        },
        Err(e) => e,
    }
}

fn report(r: &Request) -> Response {
    match (drawn(r), r.param("format").as_deref().unwrap_or("pdf")) {
        (Err(e), _) => e,
        (Ok((m, f)), "pdf") => Response { status: 200, kind: "application/pdf", body: adcs_plot::report_pdf(&m, &f), extra: vec![] },
        (Ok((m, f)), "html") => Response { status: 200, kind: "text/html; charset=utf-8", body: adcs_plot::report_html(&m, &f).into_bytes(), extra: vec![] },
        (_, x) => Response::error(400, &format!("format {x:?}: pdf or html")),
    }
}

fn export(r: &Request) -> Response {
    let d = match run_dir(r) { Ok(d) => d, Err(e) => return e };
    static SERIAL: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let tmp = std::env::temp_dir().join(format!("trinetra-export-{}-{}-{}.trinetra", std::process::id(), crate::now(),
        SERIAL.fetch_add(1, std::sync::atomic::Ordering::Relaxed)));
    match store::export(&d, &tmp) {
        Ok(_) => {
            let body = std::fs::read(&tmp).unwrap_or_default();
            let _ = std::fs::remove_file(&tmp);
            let name = d.file_name().and_then(|n| n.to_str()).unwrap_or("run").replace(|c: char| !c.is_ascii_alphanumeric() && c != '-' && c != '_', "_");
            Response { status: 200, kind: "application/zip", body, extra: vec![("Content-Disposition".into(), format!("attachment; filename=\"{name}.trinetra\""))] }
        }
        Err(e) => failed(&e),
    }
}

/// One flight at a time; a flight that panicked leaves the lock poisoned, which is not a flight running. Also refused while a campaign flies.
pub(crate) fn flying_guard() -> Result<std::sync::MutexGuard<'static, ()>, Response> {
    let g = match FLYING.try_lock() {
        Ok(g) => g,
        Err(std::sync::TryLockError::Poisoned(p)) => p.into_inner(),
        Err(std::sync::TryLockError::WouldBlock) => return Err(Response::error(409, "a flight is already running: wait for it to finish")),
    };
    if crate::campaign::running() { return Err(Response::error(409, "a campaign is running: wait for it to finish, or stop it")); }
    Ok(g)
}

/// The flight software a request names; soft OILS (the same firmware as `adcs run --fsw qemu --oils`) refused by name when QEMU or the
/// firmware is not here.
pub(crate) fn fsw_named(v: &Value) -> Result<(adcs_fsw_abi::Impl, Option<run::OilsModel>), Response> {
    match v.as_str().unwrap_or("c") {
        "c" => Ok((adcs_fsw_abi::Impl::C, None)),
        "rust" => Ok((adcs_fsw_abi::Impl::Rust, None)),
        "qemu" => {
            let missing = crate::campaign::oils_missing();
            if !missing.is_empty() { return Err(Response::error(501, &format!("soft OILS needs the emulated OBC and it is not complete here: {}", missing.join("; ")))); }
            match "qemu".parse::<adcs_fsw_abi::Impl>() { Ok(f) => Ok((f, Some(run::OilsModel::default()))), Err(e) => Err(Response::error(400, &e.to_string())) }
        }
        x => Err(Response::error(400, &format!("fsw {x:?}: c, rust or qemu (soft OILS)"))),
    }
}

/// What one flight is: a scenario, its case file, the flight software, the seed, the settings (`--set`), and the run folder's name.
pub(crate) struct Flight { pub scenario: String, pub case_file: PathBuf, pub fsw: adcs_fsw_abi::Impl, pub oils: Option<run::OilsModel>, pub seed: u64,
    pub sets: Vec<(String, String)>, pub name: String }

/// Fly it into the store: (the answer, the run's folder inside the store, the configuration blob the flight software booted with).
pub(crate) fn fly_one(f: Flight) -> Result<(Value, String, Vec<u8>), Response> {
    let root = data_root();
    let c = Config::build(&root, &f.scenario, &f.case_file, f.seed, &f.sets).map_err(|e| failed(&e))?;
    let (_, when) = adcs_sim::fsio::utc_now();
    let stamp = format!("app/{}-{}", f.name, when.replace([':', '-'], "").trim_end_matches('Z'));
    // two flights that end in the same second (a sweep's points) are two runs, never one written over the other
    let (mut rel, mut n) = (stamp.clone(), 1);
    while store_root().join(&rel).exists() { n += 1; rel = format!("{stamp}-{n}"); }
    let out = store_root().join(&rel);
    let fl = adcs_sim::flight::fly(&c, &run::Opts { fsw: f.fsw, quiet: true, realtime: false, oils: f.oils }, &out).map_err(|e| failed(&e))?;
    let (rec_, ms) = (&fl.record, &fl.metrics);
    let case = f.case_file.file_stem().and_then(|x| x.to_str()).unwrap_or("").to_string();
    Ok((json!({"ok": true, "run": rel, "scenario": f.scenario, "case": case, "metrics": ms,
        "wall_s": rec_.wall_s, "duration_s": c.duration_s, "fsw": rec_.fsw_build,
        "oils": read_json(&out.join("manifest.json")).map(|m| m["oils"].clone()).unwrap_or(Value::Null)}), rel, c.blob()))
}

/// Fly one scenario: {"scenario", "case"?, "fsw": "c" | "rust" | "qemu", "seed"?, "duration_s"?, "set"?: {key: value}}
fn fly(r: &Request) -> Response {
    let _guard = match flying_guard() { Ok(g) => g, Err(e) => return e };
    crate::seen();
    let body: Value = match serde_json::from_slice(&r.body) { Ok(v) => v, Err(_) => return Response::error(400, "the request is not JSON") };
    let root = data_root();
    let scenario = body["scenario"].as_str().unwrap_or("").to_string();
    if let Err(e) = adcs_sim::config::check_id("scenario", &scenario) { return failed(&e); }
    // the case given, else the one the scenario names: the same rule as `adcs run` (adcs_sim::flight)
    let case_file = match adcs_sim::flight::case_file(&root, &scenario, body["case"].as_str()) { Ok(f) => f, Err(e) => return failed(&e) };
    let case = case_file.file_stem().and_then(|x| x.to_str()).unwrap_or("").to_string();
    let (fsw, oils) = match fsw_named(&body["fsw"]) { Ok(x) => x, Err(e) => return e };
    let seed = match &body["seed"] { Value::Null => 1, v => match v.as_u64() { Some(s) => s, None => return Response::error(400, "seed: a whole number") } };
    let mut sets = vec![];
    match &body["duration_s"] {
        Value::Null => {}
        v => match v.as_f64() { Some(d) => sets.push(("engine.duration_s".to_string(), d.to_string())), None => return Response::error(400, "duration_s: a number of seconds") },
    }
    // settings of the run, `adcs run --set key=value` for each: {"set": {"engine.density_scale": 1.5}}
    match &body["set"] {
        Value::Null => {}
        Value::Object(o) => for (k, v) in o {
            let v = match v { Value::Number(n) => n.to_string(), Value::String(s) => s.clone(), Value::Bool(b) => b.to_string(), _ => return Response::error(400, &format!("set {k}: a number, text or true/false")) };
            sets.push((k.clone(), v));
        },
        _ => return Response::error(400, "set: an object of key: value settings"),
    }
    match fly_one(Flight { name: format!("{scenario}-{case}"), scenario, case_file, fsw, oils, seed, sets }) {
        Ok((v, _, _)) => Response::json(200, &v),
        Err(e) => e,
    }
}

#[cfg(test)]
mod t {
    use super::*;

    fn req(method: &str, path: &str, query: &str, body: &str) -> Request {
        Request { method: method.into(), path: path.into(), query: query.into(), headers: vec![], body: body.as_bytes().to_vec() }
    }
    fn body(r: &Response) -> Value { serde_json::from_slice(&r.body).unwrap_or(Value::Null) }

    /// Every route against a store of its own: one test, since the store is named by the
    /// environment and the tests of a binary share it.
    #[test]
    fn each_route_answers_or_refuses_as_it_says() {
        let store = std::env::temp_dir().join(format!("trinetra-routes-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&store);
        std::env::set_var("TRINETRA_STORE", &store);

        let page = route(&req("GET", "/", "", ""), 7788);
        assert!(page.status == 200 && page.kind.starts_with("text/html"));
        assert!(String::from_utf8_lossy(&page.body).contains("tnShell"), "/ is the shell");
        assert_eq!(route(&req("GET", "/legacy", "", ""), 7788).status, 404, "the earlier screens are gone (S8.16): the shell is the one page");
        assert_eq!(route(&req("GET", "/nowhere", "", ""), 7788).status, 404);
        // the design routes: no database open is said by name; a drive is named, never guessed
        std::env::remove_var("TRINETRA_DESIGN");
        assert_eq!(route(&req("GET", "/v1/design/file", "", ""), 7788).status, 404);
        for (b, why) in [("not json", "not JSON"), ("{}", "which drive"), (r#"{"drive":"/no/such/drive"}"#, "/no/such/drive")] {
            let r = route(&req("POST", "/v1/design/build", "", b), 7788);
            assert_eq!(r.status, 400, "{b}");
            assert!(body(&r)["error"].as_str().unwrap().contains(why), "{b}: {:?}", body(&r));
        }
        let r = route(&req("POST", "/v1/design/build", "", &format!(r#"{{"drive":"{}"}}"#, std::env::temp_dir().display().to_string().replace('\\', "/"))), 7788);
        assert!(body(&r)["error"].as_str().unwrap().contains("no groups folder"));
        assert_eq!(route(&req("DELETE", "/v1/runs", "", ""), 7788).status, 404, "a method a route does not take");
        // the drive's people (S8.10): no drive known is said; a group is named by id, inside the drive's groups folder, or refused
        assert_eq!(route(&req("GET", "/v1/drive", "", ""), 7788).status, 404);
        assert_eq!(route(&req("GET", "/v1/drive/group", "", ""), 7788).status, 400);
        assert_eq!(route(&req("GET", "/v1/drive/group", "id=..%2Fx", ""), 7788).status, 400);
        assert_eq!(route(&req("GET", "/v1/drive/group", "id=fdir", ""), 7788).status, 404);
        let dd = store.join("a_drive");
        std::fs::create_dir_all(dd.join("groups/fdir")).unwrap();
        std::fs::create_dir_all(dd.join("groups/empty")).unwrap();
        std::fs::write(dd.join("groups/fdir/fdir.group.tndb"), b"group file bytes").unwrap();
        *DRIVE.lock().unwrap() = Some(dd.clone());
        assert_eq!(body(&route(&req("GET", "/v1/drive", "", ""), 7788))["groups"], json!(["fdir"]), "only a folder with its group file is a group");
        let gf = route(&req("GET", "/v1/drive/group", "id=fdir", ""), 7788);
        assert!(gf.status == 200 && gf.body == b"group file bytes");
        assert_eq!(route(&req("GET", "/v1/drive/group", "id=empty", ""), 7788).status, 404);
        *DRIVE.lock().unwrap() = None;
        // the evidence: a case is named; what the store holds for it is served as the files the tools read, nothing is made up
        assert_eq!(route(&req("GET", "/v1/evidence", "", ""), 7788).status, 400);
        assert_eq!(route(&req("GET", "/v1/evidence", "case=..%2Fx", ""), 7788).status, 400);
        let none = body(&route(&req("GET", "/v1/evidence", "case=ais_3u", ""), 7788));
        assert!(none["files"].get("matlab_sils/store/pipeline/ais_3u/mc/summary.json").is_none(), "an empty store has no runs to serve");
        std::fs::create_dir_all(store.join("pipeline/ais_3u/mc")).unwrap();
        std::fs::write(store.join("pipeline/ais_3u/mc/summary.json"), r#"{"id":"mc_x","case":"ais_3u"}"#).unwrap();
        let some = body(&route(&req("GET", "/v1/evidence", "case=ais_3u&case=ais_img_3u", ""), 7788));
        assert_eq!(some["files"]["matlab_sils/store/pipeline/ais_3u/mc/summary.json"]["id"], "mc_x");
        assert!(some["files"].get("matlab_sils/store/pipeline/ais_img_3u/mc/summary.json").is_none());
        // S8.8: the case's soft-OILS run, and the tools' budgets filtered to the cases asked for
        std::fs::write(store.join("pipeline/ais_3u/soft_oils.json"), r#"{"oils":{"oils":{"cpu_load_mean":0.5}}}"#).unwrap();
        let sys = body(&route(&req("GET", "/v1/evidence", "case=ais_3u", ""), 7788));
        assert_eq!(sys["files"]["matlab_sils/store/pipeline/ais_3u/soft_oils.json"]["oils"]["oils"]["cpu_load_mean"], 0.5);
        if let Some(pb) = sys["files"].get("results/pointing_budget.json") { assert!(pb.as_array().unwrap().iter().all(|x| x["case"] == "ais_3u"), "only the asked case's pointing budget"); }
        if let Some(mg) = sys["files"].get("results/MARGINS.json") { assert!(mg.as_object().unwrap().values().all(|x| x["case"] == "ais_3u"), "only the asked case's loop margins"); }
        std::fs::remove_dir_all(store.join("pipeline")).unwrap();
        let v = body(&route(&req("GET", "/v1/version", "", ""), 7788));
        assert_eq!(v["port"], 7788);
        assert_eq!(v["store"], store.display().to_string());

        let cat = body(&route(&req("GET", "/v1/catalogue", "", ""), 7788));
        assert!(cat["cases"].as_array().unwrap().iter().any(|c| c["id"] == "ais_3u"), "the shipped cases are listed");
        assert!(cat["scenarios"].as_array().unwrap().iter().any(|s| s["id"] == "nadir_hold_ais" && s["case"] == "ais_3u"));
        // B1 (D3): each case's class and the classes each scenario's product fits, from the catalogue's records
        assert!(cat["cases"].as_array().unwrap().iter().any(|c| c["id"] == "ais_3u" && c["class"] == "cubesat_3u"), "{:?}", cat["cases"]);
        assert!(cat["scenarios"].as_array().unwrap().iter().any(|s| s["id"] == "detumble_ais" && s["classes"] == json!(["cubesat_3u"])));

        // a run is named by a folder inside the store, and nothing else
        for q in ["", "run=", "run=..%2Fx", "run=%2Fetc", "run=a%2F..%2F..%2Fx"] {
            assert_eq!(route(&req("GET", "/v1/run", q, ""), 7788).status, 400, "{q:?}");
            assert_eq!(route(&req("GET", "/v1/export", q, ""), 7788).status, 400, "{q:?}");
        }
        assert_eq!(route(&req("GET", "/v1/run", "run=app%2Fno_such", ""), 7788).status, 404);
        assert_eq!(body(&route(&req("GET", "/v1/runs", "", ""), 7788))["runs"], json!([]), "an empty store has no runs");

        // a flight: what is refused is the page's to fix (400)
        for (b, why) in [("not json", "not JSON"), (r#"{"scenario":"no_such_scenario"}"#, "no scenario"), (r#"{"scenario":"../x"}"#, "scenario"),
                         (r#"{"scenario":"nadir_hold_ais","case":"no_such_case"}"#, "no case"), (r#"{"scenario":"nadir_hold_ais","fsw":"ada"}"#, "c, rust or qemu"),
                         (r#"{"scenario":"nadir_hold_ais","seed":-1}"#, "seed"), (r#"{"scenario":"nadir_hold_ais","duration_s":"long"}"#, "duration_s")] {
            let r = route(&req("POST", "/v1/run", "", b), 7788);
            assert_eq!(r.status, 400, "{b}: {:?}", body(&r));
            assert!(body(&r)["error"].as_str().unwrap_or("").contains(why), "{b}: {:?}", body(&r));
        }

        // and one that flies: stored, listed, shown and exported
        let r = route(&req("POST", "/v1/run", "", r#"{"scenario":"nadir_hold_ais","fsw":"rust","duration_s":60}"#), 7788);
        let f = body(&r);
        assert_eq!(r.status, 200, "{f:?}");
        assert!(f["ok"] == true && f["case"] == "ais_3u" && f["duration_s"] == 60.0 && !f["metrics"].as_array().unwrap().is_empty());
        let run = f["run"].as_str().unwrap().to_string();
        assert!(store.join(&run).join("manifest.json").is_file(), "the flight is in the store");
        let runs = body(&route(&req("GET", "/v1/runs", "", ""), 7788));
        assert_eq!(runs["runs"].as_array().unwrap().len(), 1);
        assert_eq!(runs["runs"][0]["run"], run.as_str());
        assert_eq!(runs["runs"][0]["scenario"], "nadir_hold_ais");
        // which design and which flight software built each run, as its manifest records them (null: the data folder's files)
        assert!(runs["runs"][0].get("design").is_some(), "{:?}", runs["runs"][0]);
        let built = runs["runs"][0]["build_id"].as_str().unwrap_or("");
        assert!(built.starts_with("trinetra-fsw-rs/"), "the run records the flight software build: {built:?}");
        let q = format!("run={}", run.replace('/', "%2F"));
        let one = body(&route(&req("GET", "/v1/run", &q, ""), 7788));
        assert!(one["text"].as_str().unwrap().contains("nadir_hold_ais") && one["metrics"] == f["metrics"]);
        assert_eq!(one["fsw"]["build_id"].as_str().unwrap(), built);
        assert!(["named", "no_match", "no_images"].contains(&one["flight_image"]["state"].as_str().unwrap()), "{:?}", one["flight_image"]);
        assert!(one.get("design").is_some());
        let z = route(&req("GET", "/v1/export", &q, ""), 7788);
        assert!(z.status == 200 && z.kind == "application/zip" && z.body.starts_with(b"PK"), "a share file is a zip");
        assert!(z.extra.iter().any(|(k, v)| k == "Content-Disposition" && v.ends_with(".trinetra\"")));

        // its figures and its report, drawn by the one plotting module
        let figs = body(&route(&req("GET", "/v1/figures", &q, ""), 7788));
        let names: Vec<String> = figs["figures"].as_array().unwrap().iter().map(|f| f["name"].as_str().unwrap().to_string()).collect();
        assert!(names.len() >= 3, "{figs:?}");
        let svg = route(&req("GET", "/v1/figure", &format!("{q}&name={}", names[0]), ""), 7788);
        assert!(svg.status == 200 && svg.kind == "image/svg+xml" && String::from_utf8_lossy(&svg.body).contains("<svg"));
        assert_eq!(route(&req("GET", "/v1/figure", &format!("{q}&name=nope"), ""), 7788).status, 404);
        let pdf = route(&req("GET", "/v1/report", &q, ""), 7788);
        assert!(pdf.status == 200 && pdf.kind == "application/pdf" && pdf.body.starts_with(b"%PDF-"));
        let html = route(&req("GET", "/v1/report", &format!("{q}&format=html"), ""), 7788);
        assert!(html.status == 200 && String::from_utf8_lossy(&html.body).contains("nadir_hold_ais"));
        assert_eq!(route(&req("GET", "/v1/report", &format!("{q}&format=docx"), ""), 7788).status, 400);

        // S8.6b: campaigns, sweeps and soft OILS. Every refusal names what is wrong; nothing is guessed.
        let cl = body(&route(&req("GET", "/v1/campaigns", "", ""), 7788));
        let ids: Vec<&str> = cl["campaigns"].as_array().unwrap().iter().map(|c| c["id"].as_str().unwrap()).collect();
        assert!(ids.contains(&"mc_detumble_ais") && ids.contains(&"edge_nadir_ais"), "{ids:?}");
        let mc = cl["campaigns"].as_array().unwrap().iter().find(|c| c["id"] == "mc_detumble_ais").unwrap();
        assert!(mc["runs"].as_u64().unwrap() >= 1 && mc["scenario"] == "detumble_ais" && mc["stored"] == json!([]), "{mc:?}");
        assert_eq!(body(&route(&req("GET", "/v1/campaign/status", "", ""), 7788))["state"], "idle");
        for (b, code, why) in [("not json", 400, "not JSON"), ("{}", 400, "campaign"), (r#"{"id":"no_such_campaign"}"#, 400, "no_such_campaign"),
            (r#"{"id":"../x"}"#, 400, "campaign"), (r#"{"id":"mc_detumble_ais","runs":0}"#, 400, "runs"), (r#"{"id":"mc_detumble_ais","runs":"two"}"#, 400, "runs"),
            (r#"{"id":"mc_detumble_ais","runs":2,"fsw":"fortran"}"#, 400, "fortran"), (r#"{"id":"mc_detumble_ais","runs":2,"jobs":0}"#, 400, "jobs")] {
            let r = route(&req("POST", "/v1/campaign/run", "", b), 7788);
            assert_eq!(r.status, code, "{b}: {:?}", body(&r));
            assert!(body(&r)["error"].as_str().unwrap().contains(why), "{b}: {:?}", body(&r));
        }
        assert_eq!(route(&req("POST", "/v1/campaign/stop", "", "{}"), 7788).status, 409, "nothing to stop");
        assert_eq!(route(&req("GET", "/v1/campaign", "", ""), 7788).status, 400);
        assert_eq!(route(&req("GET", "/v1/campaign", "id=mc_detumble_ais&runs=0", ""), 7788).status, 400);
        let none = route(&req("GET", "/v1/campaign", "id=mc_detumble_ais&runs=3", ""), 7788);
        assert!(none.status == 404 && body(&none)["error"].as_str().unwrap().contains("its first 3 runs"), "{:?}", body(&none));
        // a summary in the store is served (without its value lists) and listed against its campaign
        let kept = store.join("results_engine/campaigns_runs/3/mc_detumble_ais");
        std::fs::create_dir_all(kept.join("run_0001")).unwrap();
        std::fs::write(kept.join("run_0001/manifest.json"), "{}").unwrap();
        std::fs::write(kept.join("summary.json"), json!({"id": "mc_detumble_ais", "runs": 3, "failed_runs": 0, "fsw": "rust", "type": "montecarlo",
            "stats": [{"id": "m", "values": [1.0, 2.0], "mean": 1.5}], "per_run": []}).to_string()).unwrap();
        let got = body(&route(&req("GET", "/v1/campaign", "id=mc_detumble_ais&runs=3", ""), 7788));
        assert!(got["summary"]["stats"][0].get("values").is_none() && got["summary"]["stats"][0]["mean"] == 1.5, "{got:?}");
        assert_eq!(got["kept"][0]["run"], "results_engine/campaigns_runs/3/mc_detumble_ais/run_0001");
        let cl = body(&route(&req("GET", "/v1/campaigns", "", ""), 7788));
        let mc = cl["campaigns"].as_array().unwrap().iter().find(|c| c["id"] == "mc_detumble_ais").unwrap();
        assert_eq!(mc["stored"][0]["requested"], 3);
        // what is in the store is shown, not flown again, unless it is asked for
        let r = route(&req("POST", "/v1/campaign/run", "", r#"{"id":"mc_detumble_ais","runs":3}"#), 7788);
        assert!(r.status == 409 && body(&r)["error"].as_str().unwrap().contains("already in the store"), "{:?}", body(&r));
        // sweeps: two points of one setting, as the runs' manifests hold them
        let mut names = vec![];
        for v in [0.5, 1.5] {
            let r = route(&req("POST", "/v1/run", "", &format!(r#"{{"scenario":"nadir_hold_ais","fsw":"rust","duration_s":20,"set":{{"engine.density_scale":{v}}}}}"#)), 7788);
            assert_eq!(r.status, 200, "{:?}", body(&r));
            names.push(body(&r)["run"].as_str().unwrap().to_string());
        }
        assert_ne!(names[0], names[1], "two flights in one second are two runs");
        let sq = format!("key=engine.density_scale&runs={}", names.join(","));
        let sw = body(&route(&req("GET", "/v1/sweep", &sq, ""), 7788));
        let xs: Vec<f64> = sw["points"].as_array().unwrap().iter().map(|p| p["x"].as_f64().unwrap()).collect();
        assert_eq!(xs, vec![0.5, 1.5], "{sw:?}");
        assert_eq!(sw["metric"], sw["metrics"][0]);
        let fig = route(&req("GET", "/v1/sweep/figure", &sq, ""), 7788);
        assert!(fig.status == 200 && fig.kind == "image/svg+xml" && String::from_utf8_lossy(&fig.body).contains("engine.density_scale"));
        assert_eq!(route(&req("GET", "/v1/sweep", &format!("{sq}&metric=nope"), ""), 7788).status, 400);
        let other = route(&req("GET", "/v1/sweep", &format!("key=engine.kp&runs={}", names[0]), ""), 7788);
        assert!(other.status == 400 && body(&other)["error"].as_str().unwrap().contains("not a point of this sweep"));
        assert_eq!(route(&req("GET", "/v1/sweep", "key=engine.density_scale", ""), 7788).status, 400);
        assert_eq!(route(&req("GET", "/v1/sweep", "runs=a", ""), 7788).status, 400);
        // a setting the engine does not read, and one given the wrong kind of value, are refused by name; nothing flies
        let before = body(&route(&req("GET", "/v1/runs", "", ""), 7788))["runs"].as_array().unwrap().len();
        for (set, why) in [(r#"{"engine.no_such":1}"#, "engine.no_such"), (r#"{"fsw.nothing_here":1}"#, "fsw.nothing_here"), (r#"{"nothing.x":1}"#, "nothing"), (r#"{"engine.kp":[1]}"#, "engine.kp")] {
            let r = route(&req("POST", "/v1/run", "", &format!(r#"{{"scenario":"nadir_hold_ais","fsw":"rust","duration_s":20,"set":{set}}}"#)), 7788);
            assert_eq!(r.status, 400, "{set}: {:?}", body(&r));
            assert!(body(&r)["error"].as_str().unwrap().contains(why), "{set}: {:?}", body(&r));
        }
        assert_eq!(route(&req("POST", "/v1/run", "", r#"{"scenario":"nadir_hold_ais","set":"x"}"#), 7788).status, 400);
        assert_eq!(body(&route(&req("GET", "/v1/runs", "", ""), 7788))["runs"].as_array().unwrap().len(), before, "nothing flew");
        // soft OILS: ready, or refused by name with what is missing
        let o = body(&route(&req("GET", "/v1/oils", "", ""), 7788));
        let r = route(&req("POST", "/v1/run", "", r#"{"scenario":"nadir_hold_ais","fsw":"qemu","duration_s":5}"#), 7788);
        if o["ready"] == true { assert_eq!(r.status, 200, "{:?}", body(&r)); assert!(body(&r)["oils"]["cpu_load_max"].is_number()); }
        else {
            assert_eq!(r.status, 501);
            let why = body(&r)["error"].as_str().unwrap().to_string();
            assert!(o["missing"].as_array().unwrap().iter().all(|m| why.contains(m.as_str().unwrap())) && !o["missing"].as_array().unwrap().is_empty(), "{why}");
        }

        // S8.7: a variation and its base flown side by side, each run tagged with the variation; its case rows flown as a case
        // file of its own, its settings as --set; what the run cannot take is named, and what it cannot be is refused by name
        let v = json!({"id": "ape_tight", "base": "ais_3u", "scenario": "nadir_hold_ais", "design": "made-on-this", "sha256": "ab12",
            "lines": [{"key": "req.ape", "value": "0.3", "lo": "", "hi": ""}, {"key": "fsw.rw_bandwidth", "value": "0.5"}, {"key": "kpi_verdict_confidence", "value": "0.9"}]});
        let before = body(&route(&req("GET", "/v1/runs", "", ""), 7788))["runs"].as_array().unwrap().len();
        let with = |f: &dyn Fn(&mut Value)| { let mut x = json!({"variation": v.clone(), "role": "variation", "fsw": "rust", "duration_s": 20}); f(&mut x); x.to_string() };
        for (b, why) in [("not json".to_string(), "not JSON"), ("{}".to_string(), "variation"),
                         (with(&|x| x["variation"]["id"] = json!("../x")), "../x"), (with(&|x| x["variation"]["base"] = json!("no_such_case")), "no_such_case"),
                         (with(&|x| x["role"] = json!("sideways")), "sideways"), (with(&|x| x["variation"]["scenario"] = json!("")), "scenario"),
                         (with(&|x| x["variation"]["lines"] = json!([{"key": "fsw.rw_bandwidth", "value": "1", "lo": "0"}])), "range"),
                         (with(&|x| x["variation"]["lines"] = json!([{"key": "meta.case_id", "value": "x"}])), "meta.case_id"),
                         (with(&|x| x["variation"]["lines"] = json!([{"key": "req.ape", "value": "1"}, {"key": "req.ape", "value": "2"}])), "twice"),
                         (with(&|x| x["variation"]["lines"] = json!([{"key": "fsw.no_such_gain", "value": "1"}])), "fsw.no_such_gain"),
                         (with(&|x| x["fsw"] = json!("ada")), "ada")] {
            let r = route(&req("POST", "/v1/variation/run", "", &b), 7788);
            assert_eq!(r.status, 400, "{b}: {:?}", body(&r));
            assert!(body(&r)["error"].as_str().unwrap_or("").contains(why), "{b}: {:?}", body(&r));
        }
        assert_eq!(body(&route(&req("GET", "/v1/runs", "", ""), 7788))["runs"].as_array().unwrap().len(), before, "nothing flew");
        let rb = route(&req("POST", "/v1/variation/run", "", &with(&|x| x["role"] = json!("base"))), 7788);
        assert_eq!(rb.status, 200, "{:?}", body(&rb));
        let base_run = body(&rb)["run"].as_str().unwrap().to_string();
        let tb: Value = serde_json::from_str(&std::fs::read_to_string(store.join(&base_run).join("variation.json")).unwrap()).unwrap();
        assert!(tb["id"] == "ape_tight" && tb["role"] == "base" && tb["sets"] == json!([]) && tb["case_changes"] == json!([]), "{tb:?}");
        let mb: Value = serde_json::from_str(&std::fs::read_to_string(store.join(&base_run).join("manifest.json")).unwrap()).unwrap();
        assert_eq!(mb["inputs"]["overrides"], json!(["engine.duration_s=20"]), "the base flies the case as the design holds it");
        let rv = route(&req("POST", "/v1/variation/run", "", &with(&|x| x["base_run"] = json!(base_run.clone()))), 7788);
        assert_eq!(rv.status, 200, "{:?}", body(&rv));
        let var_run = body(&rv)["run"].as_str().unwrap().to_string();
        let tv: Value = serde_json::from_str(&std::fs::read_to_string(store.join(&var_run).join("variation.json")).unwrap()).unwrap();
        assert!(tv["role"] == "variation" && tv["base_run"] == base_run.as_str() && tv["sha256"] == "ab12" && tv["made_on_design"] == "made-on-this", "{tv:?}");
        assert_eq!(tv["sets"], json!(["fsw.rw_bandwidth=0.5"]));
        assert_eq!(tv["case_changes"][0]["key"], "req.ape");
        assert_eq!(tv["not_flown"][0]["key"], "kpi_verdict_confidence");
        assert!(tv["not_flown"][0]["why"].as_str().unwrap().contains("not the run"), "{tv:?}");
        let mv: Value = serde_json::from_str(&std::fs::read_to_string(store.join(&var_run).join("manifest.json")).unwrap()).unwrap();
        assert!(mv["inputs"]["overrides"].as_array().unwrap().contains(&json!("fsw.rw_bandwidth=0.5")), "{:?}", mv["inputs"]);
        assert!(mv["metrics"].as_array().unwrap().iter().any(|m| m["req"].as_f64() == Some(0.3)), "the variation's case is flown: req.ape 0.3 judges it");
        assert!(mb["metrics"].as_array().unwrap().iter().all(|m| m["req"].as_f64() != Some(0.3)), "the base is judged on the design's own req.ape");
        let csv = std::fs::read_to_string(store.join("variations/ape_tight/ais_3u.csv")).unwrap();
        assert!(csv.lines().any(|l| l.starts_with("req,req.ape,") && l.split(',').nth(4) == Some("0.3")), "{csv}");
        let listed = body(&route(&req("GET", "/v1/runs", "", ""), 7788));
        let tag = |run: &str| listed["runs"].as_array().unwrap().iter().find(|x| x["run"] == run).unwrap()["variation"].clone();
        assert_eq!(tag(&base_run), json!({"id": "ape_tight", "role": "base"}));
        assert_eq!(tag(&var_run), json!({"id": "ape_tight", "role": "variation"}));
        assert_eq!(tag(&names[0]), Value::Null, "a run of no variation says none");
        let one = body(&route(&req("GET", "/v1/run", &format!("run={}", var_run.replace('/', "%2F")), ""), 7788));
        assert_eq!(one["variation"]["base_run"], base_run.as_str());
        // soft OILS takes the same variation, or is refused by name with what is missing
        let r = route(&req("POST", "/v1/variation/run", "", &with(&|x| { x["fsw"] = json!("qemu"); x["duration_s"] = json!(5); })), 7788);
        if o["ready"] == true { assert_eq!(r.status, 200, "{:?}", body(&r)); } else { assert_eq!(r.status, 501, "{:?}", body(&r)); }

        let _ = std::fs::remove_dir_all(&store);
    }

    /// The sealed image a run names, by the rule of tools/flight_build.py `which`.
    #[test]
    fn a_run_names_the_sealed_image_it_flew_by_flight_builds_rule() {
        let dir = std::env::temp_dir().join(format!("trinetra-images-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let alg = "(adcs-fswcfg/1) alg 44124c720e6d1b6e";
        let img = |f: &str, t: &str, lang: &str| json!({"file": f, "target": t, "design_version": "today 2026-10-06", "image_sha256": "ab".repeat(32),
            "runtime_version": format!("trinetra-fsw-{lang}/1.0.0 {alg}")});
        std::fs::write(dir.join("index.json"), json!({"schema": "trinetra-flight-images/1", "images": [
            img("a.posix.tnfsw", "posix", "c"), img("a.qemu-rs.tnfsw", "qemu-rs", "rs"), img("a.posix-rs.tnfsw", "posix-rs", "rs")]}).to_string()).unwrap();
        let run = |imp: &str, id: Value| json!({"fsw": {"impl": imp, "build_id": id}});
        let rs = format!("trinetra-fsw-rs/1.0.0 {alg}");
        // the image of the same target is the one named, with how it matches
        let r = image_named(&run("rust (in-process)", json!(rs)), &dir);
        assert_eq!(r["state"], "named", "{r:?}");
        assert_eq!(r["images"].as_array().unwrap().len(), 1);
        assert_eq!(r["images"][0]["file"], "a.posix-rs.tnfsw");
        assert!(r["images"][0]["how"].as_str().unwrap().contains("in-process"));
        // the firmware's link suffix is not part of the identity
        let r = image_named(&run("obc_qemu_rs.elf", json!(format!("{rs} via adcs-link/1"))), &dir);
        assert_eq!(r["images"][0]["file"], "a.qemu-rs.tnfsw", "{r:?}");
        // no image of that target: the same algorithms sealed for another target are named as such
        let r = image_named(&run("c (in-process)", json!(format!("trinetra-fsw-c/1.0.0 {alg}"))), &dir);
        assert_eq!(r["images"][0]["file"], "a.posix.tnfsw");
        let r = image_named(&run("obc_qemu.elf", json!(format!("trinetra-fsw-c/1.0.0 {alg}"))), &dir);
        assert!(r["images"][0]["how"].as_str().unwrap().contains("sealed for posix"), "{r:?}");
        // refuse, never guess
        assert_eq!(image_named(&run("rust (in-process)", Value::Null), &dir)["state"], "not_recorded");
        assert_eq!(image_named(&run("rust (in-process)", json!("")), &dir)["state"], "not_recorded");
        assert_eq!(image_named(&run("rust (in-process)", json!("trinetra-fsw-rs/1.0.0")), &dir)["state"], "names_no_algorithms");
        assert_eq!(image_named(&run("rust (in-process)", json!("trinetra-fsw-rs/1.0.0 (adcs-fswcfg/1) alg 0000000000000000")), &dir)["state"], "no_match");
        assert_eq!(image_named(&run("rust (in-process)", json!(rs)), &dir.join("nowhere"))["state"], "no_images");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
