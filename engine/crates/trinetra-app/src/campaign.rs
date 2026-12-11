//! Campaigns, sweeps and soft OILS in the installed app (S8.6b).
//!
//!   GET  /v1/campaigns                   the design's campaigns, each with what the store holds of it
//!   POST /v1/campaign/run {id, runs?, fsw?, jobs?, force?}   fly one through `adcs campaign`, a child process of this app
//!   GET  /v1/campaign/status             the child's progress: runs done of total, the runs that failed to fly, named
//!   POST /v1/campaign/stop               end the child
//!   GET  /v1/campaign?id=I&runs=N        a campaign's summary.json as the store holds it (the full one, or the first N runs')
//!   GET  /v1/sweep?key=K&runs=a,b,c&metric=M         a sweep's points, read from the runs' own manifests
//!   GET  /v1/sweep/figure?key=K&runs=a,b,c&metric=M  one metric against the parameter, drawn by adcs-plot
//!   GET  /v1/oils                        whether soft OILS can fly here, and what is missing when it cannot
//!
//! A campaign of all its runs is kept in `<store>/results_engine/campaigns/<id>/` (where `adcs campaign` and the Python tools keep
//! it); one of its first N runs in `<store>/results_engine/campaigns_runs/<N>/<id>/`, so a short run never replaces a full one.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::http::{Request, Response};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};

/// What the one campaign this app runs at a time is doing.
struct Job {
    id: String, runs: Option<usize>, fsw: String, total: usize, dir: PathBuf, state: &'static str,
    failures: Vec<Value>, message: String, done: usize, child: Arc<Mutex<Child>>, stopping: bool,
}
static JOB: Mutex<Option<Job>> = Mutex::new(None);

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> { m.lock().unwrap_or_else(|p| p.into_inner()) }

fn body(r: &Request) -> Result<Value, Response> {
    serde_json::from_slice(&r.body).map_err(|_| Response::error(400, "the request is not JSON"))
}

/// The program that flies a campaign: $TRINETRA_ADCS, else `adcs` beside this app.
pub fn find_adcs() -> Option<PathBuf> {
    if let Some(p) = std::env::var_os("TRINETRA_ADCS").filter(|p| !p.is_empty()) { return Some(PathBuf::from(p)).filter(|p| p.is_file()); }
    let exe = std::env::current_exe().ok()?;
    let name = if cfg!(windows) { "adcs.exe" } else { "adcs" };
    exe.parent().map(|d| d.join(name)).filter(|p| p.is_file())
}

fn store() -> PathBuf { adcs_sim::store_root() }

/// Where a campaign's folder is kept: all its runs, or its first `runs`.
fn out_root(runs: Option<usize>) -> PathBuf {
    let base = store().join("results_engine");
    match runs { None => base.join("campaigns"), Some(n) => base.join("campaigns_runs").join(n.to_string()) }
}

fn rel(p: &Path) -> String { p.strip_prefix(store()).unwrap_or(p).display().to_string().replace('\\', "/") }

fn read(p: &Path) -> Option<Value> { std::fs::read_to_string(p).ok().and_then(|s| serde_json::from_str(&s).ok()) }

fn when(p: &Path) -> Value {
    std::fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| json!(d.as_secs())).unwrap_or(Value::Null)
}

/// What the store holds of one campaign: the full summary and every summary of its first N runs.
fn stored(id: &str) -> Vec<Value> {
    let mut out = vec![];
    let one = |dir: PathBuf, requested: Option<usize>| -> Option<Value> {
        let f = dir.join(id).join("summary.json");
        let s = read(&f)?;
        Some(json!({"requested": requested, "runs": s["runs"], "failed_runs": s["failed_runs"], "fsw": s["fsw"], "type": s["type"], "when": when(&f), "dir": rel(&dir.join(id))}))
    };
    out.extend(one(out_root(None), None));
    if let Ok(rd) = std::fs::read_dir(store().join("results_engine").join("campaigns_runs")) {
        let mut v: Vec<usize> = rd.flatten().filter_map(|e| e.file_name().to_str().and_then(|n| n.parse().ok())).collect();
        v.sort();
        for n in v { out.extend(one(out_root(Some(n)), Some(n))); }
    }
    out
}

pub fn campaigns() -> Response {
    let list = match adcs_campaign::list() { Ok(l) => l, Err(e) => return Response::error(if e.kind == adcs_sim::Kind::Refused { 400 } else { 500 }, e.message()) };
    let out: Vec<Value> = list.into_iter().map(|mut c| { let id = c["id"].as_str().unwrap_or("").to_string(); c["stored"] = json!(stored(&id)); c }).collect();
    let adcs = find_adcs();
    Response::json(200, &json!({"store": store().display().to_string(), "campaigns": out, "adcs": adcs.map(|a| a.display().to_string()), "job": status_json()}))
}

/// A refusal that names what the app cannot do for a campaign.
fn no_engine() -> Response {
    Response::error(501, "campaigns are flown by the program `adcs` beside this app, and it was not found (set TRINETRA_ADCS to its place); the engine's own campaign runner is a separate program")
}

pub fn run(r: &Request) -> Response {
    crate::seen();
    let b = match body(r) { Ok(b) => b, Err(e) => return e };
    let id = b["id"].as_str().unwrap_or("").to_string();
    if let Err(e) = adcs_sim::config::check_id("campaign", &id) { return Response::error(400, e.message()); }
    let list = match adcs_campaign::list() { Ok(l) => l, Err(e) => return Response::error(500, e.message()) };
    let Some(c) = list.iter().find(|c| c["id"].as_str() == Some(&id)) else {
        let ids: Vec<&str> = list.iter().filter_map(|c| c["id"].as_str()).collect();
        return Response::error(400, &format!("no campaign {id:?} in the design: it holds {}", ids.join(", ")));
    };
    if let Some(e) = c["error"].as_str() { return Response::error(400, &format!("campaign {id} cannot be flown: {e}")); }
    let full = c["runs"].as_u64().unwrap_or(0) as usize;
    let runs = match &b["runs"] {
        Value::Null => None,
        v => match v.as_u64().filter(|n| *n >= 1) { Some(n) => Some(n as usize), None => return Response::error(400, "runs: a whole number of runs, 1 or more") },
    }.filter(|n| *n != full);
    let fsw = b["fsw"].as_str().unwrap_or("c").to_string();
    if fsw != "c" && fsw != "rust" { return Response::error(400, &format!("fsw {fsw:?}: c or rust")); }
    let jobs = match &b["jobs"] {
        Value::Null => std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1).min(4),
        v => match v.as_u64().filter(|n| (1..=64).contains(n)) { Some(n) => n as usize, None => return Response::error(400, "jobs: a whole number from 1 to 64") },
    };
    let root = out_root(runs);
    if root.join(&id).join("summary.json").is_file() && b["force"].as_bool() != Some(true) {
        return Response::error(409, &format!("campaign {id} with {} is already in the store ({}): show it, or fly it again to replace it", runs.map(|n| format!("its first {n} runs")).unwrap_or_else(|| "all its runs".into()), rel(&root.join(&id))));
    }
    let Some(adcs) = find_adcs() else { return no_engine() };
    // one thing at a time: a flight in the page, or another campaign, is not run beside it
    let _flight = match crate::routes::FLYING.try_lock() {
        Ok(g) => g,
        Err(std::sync::TryLockError::Poisoned(p)) => p.into_inner(),
        Err(std::sync::TryLockError::WouldBlock) => return Response::error(409, "a flight is already running: wait for it to finish"),
    };
    let mut slot = lock(&JOB);
    if slot.as_ref().is_some_and(|j| j.state == "running") { return Response::error(409, "a campaign is already running: wait for it to finish, or stop it"); }
    let total = runs.unwrap_or(full);
    let mut cmd = Command::new(&adcs);
    cmd.arg("campaign").arg(&id).args(["--fsw", &fsw, "--jobs", &jobs.to_string()]).arg("--out").arg(&root);
    if let Some(n) = runs { cmd.args(["--runs", &n.to_string()]); }
    cmd.env("ADCS_ROOT", adcs_sim::data_root()).env("TRINETRA_STORE", store()).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    if let Ok(Some(d)) = adcs_sim::source::current() { cmd.env("TRINETRA_DESIGN", &d.file); }
    let mut child = match cmd.spawn() { Ok(c) => c, Err(e) => return Response::error(500, &format!("{} could not be started: {e}", adcs.display())) };
    let (stdout, stderr) = (child.stdout.take(), child.stderr.take());
    let child = Arc::new(Mutex::new(child));
    let dir = root.join(&id);
    *slot = Some(Job { id: id.clone(), runs, fsw: fsw.clone(), total, dir: dir.clone(), state: "running", failures: vec![], message: String::new(), done: 0, child: child.clone(), stopping: false });
    drop(slot);
    // what the child says: `[FAIL] run K: why` on its output, `[campaign] id, N runs` and the refusal on its error output
    let out_t = stdout.map(|o| std::thread::spawn(move || {
        for line in BufReader::new(o).lines().map_while(Result::ok) {
            if let Some(rest) = line.strip_prefix("[FAIL] run ") {
                let (k, why) = rest.split_once(':').unwrap_or((rest, ""));
                if let (Some(j), Ok(k)) = (lock(&JOB).as_mut(), k.trim().parse::<u64>()) { j.failures.push(json!({"k": k, "error": why.trim()})); }
            }
        }
    }));
    let err_t = stderr.map(|o| std::thread::spawn(move || {
        let mut last = String::new();
        for line in BufReader::new(o).lines().map_while(Result::ok) { if !line.trim().is_empty() && !line.starts_with("[campaign]") { last = line; } }
        last
    }));
    let (id2, dir2) = (id.clone(), dir.clone());
    std::thread::spawn(move || {
        let (id, dir) = (id2, dir2);
        let status = loop {
            if let Some(s) = lock(&child).try_wait().ok().flatten() { break s; }
            std::thread::sleep(std::time::Duration::from_millis(150));
        };
        if let Some(t) = out_t { let _ = t.join(); }
        let err = err_t.and_then(|t| t.join().ok()).unwrap_or_default();
        let have = dir.join("summary.json").is_file();
        let mut slot = lock(&JOB);
        if let Some(j) = slot.as_mut().filter(|j| j.id == id) {
            j.state = if j.stopping { "stopped" } else if have && status.success() { "done" } else { "failed" };
            j.done = if have { j.total.saturating_sub(j.failures.len()) } else { count_done(&j.dir) };
            j.message = if j.stopping { "stopped before it ended: no summary was written".into() } else if status.success() { String::new() } else if err.is_empty() { format!("adcs campaign ended with {status}") } else { err };
        }
    });
    Response::json(200, &json!({"ok": true, "id": id, "runs": runs, "total": total, "dir": rel(&dir)}))
}

/// Is a campaign flying now?
pub fn running() -> bool { lock(&JOB).as_ref().is_some_and(|j| j.state == "running") }

/// Runs flown so far: the run folders that hold a manifest.
fn count_done(dir: &Path) -> usize {
    std::fs::read_dir(dir).map(|rd| rd.flatten().filter(|e| e.file_name().to_string_lossy().starts_with("run_") && e.path().join("manifest.json").is_file()).count()).unwrap_or(0)
}

fn status_json() -> Value {
    match lock(&JOB).as_ref() {
        None => json!({"state": "idle"}),
        Some(j) => json!({"state": j.state, "id": j.id, "runs": j.runs, "fsw": j.fsw, "total": j.total, "dir": rel(&j.dir), "failures": j.failures, "message": j.message,
                          "done": if j.state == "running" { count_done(&j.dir) } else { j.done }}),
    }
}

pub fn status() -> Response { crate::seen(); Response::json(200, &status_json()) }

pub fn stop(_r: &Request) -> Response {
    crate::seen();
    let mut slot = lock(&JOB);
    match slot.as_mut().filter(|j| j.state == "running") {
        None => Response::error(409, "no campaign is running"),
        Some(j) => { j.stopping = true; let _ = lock(&j.child).kill(); Response::json(200, &json!({"ok": true, "stopping": j.id})) }
    }
}

/// One stored campaign: its summary.json, without the per-statistic value lists (they repeat the per-run metrics), and the runs it kept.
pub fn campaign(r: &Request) -> Response {
    let Some(id) = r.param("id") else { return Response::error(400, "which campaign? (?id=...)") };
    if let Err(e) = adcs_sim::config::check_id("campaign", &id) { return Response::error(400, e.message()); }
    let runs = match r.param("runs").filter(|n| !n.is_empty()) {
        None => None,
        Some(n) => match n.parse::<usize>().ok().filter(|n| *n >= 1) { Some(n) => Some(n), None => return Response::error(400, "runs: a whole number of runs, 1 or more") },
    };
    let dir = out_root(runs).join(&id);
    let Some(mut s) = read(&dir.join("summary.json")) else {
        return Response::error(404, &format!("campaign {id} with {} is not in the store ({})", runs.map(|n| format!("its first {n} runs")).unwrap_or_else(|| "all its runs".into()), rel(&dir)));
    };
    if let Some(a) = s["stats"].as_array_mut() { for st in a { if let Some(o) = st.as_object_mut() { o.remove("values"); } } }
    let mut kept: Vec<String> = std::fs::read_dir(&dir).map(|rd| rd.flatten().filter(|e| e.path().join("manifest.json").is_file()).map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default();
    kept.sort();
    Response::json(200, &json!({"ok": true, "dir": rel(&dir), "requested": runs, "summary": s, "kept": kept.iter().map(|k| json!({"name": k, "run": rel(&dir.join(k))})).collect::<Vec<_>>()}))
}

// ---------------------------------------------------------------- sweeps

struct Point { run: String, x: f64, value: Option<f64>, pass: Option<i64> }

/// The points of a sweep as the runs' manifests hold them: the value the key was set to, and the metric.
fn points(r: &Request) -> Result<(String, Vec<String>, String, String, Option<f64>, Vec<Point>), Response> {
    let key = r.param("key").unwrap_or_default();
    let runs: Vec<String> = r.param("runs").unwrap_or_default().split(',').filter(|s| !s.is_empty()).map(String::from).collect();
    if key.is_empty() { return Err(Response::error(400, "which parameter? (?key=...)")); }
    if runs.is_empty() || runs.len() > 50 { return Err(Response::error(400, "a sweep is 1 to 50 runs (?runs=a,b,c)")); }
    let mut ms: Vec<(String, f64, Value)> = vec![];
    for run in &runs {
        let d = crate::routes::run_dir_named(run)?;
        let m = read(&d.join("manifest.json")).ok_or_else(|| Response::error(500, &format!("{run}: its manifest could not be read")))?;
        let x = m["inputs"]["overrides"].as_array().into_iter().flatten().filter_map(Value::as_str)
            .find_map(|o| o.strip_prefix(&format!("{key}=")).and_then(|v| v.parse::<f64>().ok()))
            .ok_or_else(|| Response::error(400, &format!("{run} was not flown with {key} set to a number: it is not a point of this sweep")))?;
        ms.push((run.clone(), x, m));
    }
    ms.sort_by(|a, b| a.1.total_cmp(&b.1));
    let ids: Vec<String> = ms[0].2["metrics"].as_array().into_iter().flatten().filter_map(|m| m["id"].as_str().map(String::from)).collect();
    let metric = r.param("metric").filter(|m| !m.is_empty()).or_else(|| ids.first().cloned()).unwrap_or_default();
    if !ids.contains(&metric) { return Err(Response::error(400, &format!("metric {metric:?}: the runs judge {}", ids.join(", ")))); }
    let unit = ms[0].2["metrics"].as_array().into_iter().flatten().find(|m| m["id"] == metric).and_then(|m| m["unit"].as_str().map(String::from)).unwrap_or_default();
    let req = ms[0].2["metrics"].as_array().into_iter().flatten().find(|m| m["id"] == metric).and_then(|m| m["req"].as_f64());
    let pts = ms.into_iter().map(|(run, x, m)| {
        let mt = m["metrics"].as_array().into_iter().flatten().find(|q| q["id"] == metric).cloned().unwrap_or(Value::Null);
        Point { run, x, value: mt["value"].as_f64(), pass: mt["pass"].as_i64() }
    }).collect();
    Ok((key, ids, metric, unit, req, pts))
}

pub fn sweep(r: &Request) -> Response {
    match points(r) {
        Err(e) => e,
        Ok((key, ids, metric, unit, req, pts)) => Response::json(200, &json!({"ok": true, "key": key, "metrics": ids, "metric": metric, "unit": unit, "req": req,
            "points": pts.iter().map(|p| json!({"run": p.run, "x": p.x, "value": p.value, "pass": p.pass})).collect::<Vec<_>>()})),
    }
}

pub fn sweep_figure(r: &Request) -> Response {
    let (key, _, metric, unit, req, pts) = match points(r) { Ok(p) => p, Err(e) => return e };
    let (x, y): (Vec<f64>, Vec<f64>) = pts.iter().filter_map(|p| p.value.filter(|v| v.is_finite()).map(|v| (p.x, v))).unzip();
    if x.is_empty() { return Response::error(404, &format!("{metric} has no value in these runs: there is nothing to plot")); }
    let mut panel = adcs_plot::Panel::new(&format!("{metric} against {key}")).xlabel(&key).ylabel(&if unit.is_empty() { metric.clone() } else { format!("{metric} [{unit}]") })
        .with(adcs_plot::Series::line(&x, &y, adcs_plot::S1)).with(adcs_plot::Series::scatter(&x, &y, adcs_plot::S1));
    if let Some(q) = req { panel = panel.refl(adcs_plot::RefLine::h(q, "requirement")); }
    let fig = adcs_plot::Figure::stack(720.0, 380.0, &[], vec![panel]).titled(&format!("{metric} against {key}"));
    Response { status: 200, kind: "image/svg+xml", body: fig.to_svg().into_bytes(), extra: vec![] }
}

// ---------------------------------------------------------------- soft OILS

/// What soft OILS needs and does not find: QEMU on the PATH, the firmware and the instruction-count plugin the engine looks for.
pub fn oils_missing() -> Vec<String> {
    let mut m = vec![];
    let names: &[&str] = if cfg!(windows) { &["qemu-system-arm.exe"] } else { &["qemu-system-arm"] };
    let have = std::env::var_os("PATH").is_some_and(|p| std::env::split_paths(&p).any(|d| names.iter().any(|n| d.join(n).is_file())));
    if !have { m.push("QEMU (qemu-system-arm) was not found on this computer's PATH".to_string()); }
    let dir = adcs_fsw_abi::repo_root().join("fsw").join("build");
    for (f, what) in [("obc_qemu.elf", "the flight software firmware"), ("insn_count.so", "the instruction-count plugin the timing is read from")] {
        if !dir.join(f).is_file() { m.push(format!("{what} fsw/build/{f} was not found in {} (tools/fsw_firmware.py builds it)", dir.display())); }
    }
    m
}

pub fn oils() -> Response {
    let missing = oils_missing();
    Response::json(200, &json!({"ready": missing.is_empty(), "missing": missing, "firmware": adcs_fsw_abi::repo_root().join("fsw/build/obc_qemu.elf").display().to_string()}))
}
