//! `adcs campaign`: load a campaign, refuse what cannot be flown, draw and fly its runs, write the store and the summary.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::claim::{check_duration, check_edge_runs, check_levels, check_seeds, claim, levels_of};
use crate::draw::{draw, pedigree, unsourced, CaseView};
use crate::interp::{interpretations, read_run, CHANNEL};
use crate::stats::summarise;
use adcs_fsw_abi::Impl;
use adcs_sim::case::Case;
use adcs_sim::{config::Config, data_root, flight, json, run, source, Error};
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::Instant;

pub struct Options {
    /// campaign ids (default: every campaign the data folder or the design holds)
    pub ids: Vec<String>,
    /// the flight software's name as the summary records it (c, rust)
    pub fsw_name: String,
    pub fsw: Impl,
    pub jobs: usize,
    /// fly only the first N runs of each campaign
    pub runs: Option<usize>,
    /// where the campaigns' folders go (default: <store>/results_engine/campaigns)
    pub out: Option<PathBuf>,
    /// keep every run's folder after the summary
    pub keep_runs: bool,
    /// print each run's draws (JSON) and fly nothing
    pub draws_only: bool,
    /// the program the C flight software's runs are flown by (it keeps its state in statics: one instance a process); default this one
    pub worker: Option<PathBuf>,
}

struct Loaded { c: Value, case: Case, scen: Value, case_file: PathBuf }

fn root_of(root: &Path, sub: &str, id: &str, what: &str) -> Result<PathBuf, Error> {
    adcs_sim::config::check_id(what, id)?;
    Ok(root.join(sub).join(format!("{id}.{}", if sub == "cases" { "csv" } else { "json" })))
}

fn load(root: &Path, c: Value) -> Result<Loaded, Error> {
    let sid = c.get("scenario").and_then(Value::as_str).ok_or_else(|| Error::refused("campaign: no scenario"))?.to_string();
    let cid = c.get("case").and_then(Value::as_str).ok_or_else(|| Error::refused("campaign: no case"))?.to_string();
    let cf = root_of(root, "cases", &cid, "case")?;
    if !source::is_file(&cf) { return Err(Error::refused(format!("no case {cid}: {} does not exist", cf.display()))); }
    let case = Case::read(&cf)?;
    check_levels(&case)?;
    let sf = root_of(root, "data/scenarios", &sid, "scenario")?;
    if !source::is_file(&sf) { return Err(Error::refused(format!("no scenario {sid}: {} does not exist", sf.display()))); }
    Ok(Loaded { scen: json::read(&sf)?, case, case_file: cf, c })
}

/// the campaign files of the data folder (or the design), by name
fn campaign_files(root: &Path) -> Vec<PathBuf> {
    source::list(&root.join("data").join("campaigns")).into_iter().filter(|p| p.extension().is_some_and(|e| e == "json")).collect()
}

struct Job { k: u64, scenario: String, case_file: PathBuf, seed: u64, sets: Vec<(String, String)>, out: PathBuf }

fn split_set(s: &str) -> (String, String) { let (a, b) = s.split_once('=').unwrap_or((s, "")); (a.to_string(), b.to_string()) }

/// A campaign run keeps only what the campaign reads afterwards: its manifest (every verdict) and interp.csv, the time and the
/// error channels the interpretations use. The full channels.csv is removed, so a claim-sized campaign fits on disk.
pub fn keep_interp(dir: &Path) -> Result<(), Error> {
    let f = dir.join("channels.csv");
    if !f.exists() { return Ok(()); }
    let txt = std::fs::read_to_string(&f).map_err(|e| Error::io(&f, e))?;
    let mut lines = txt.lines();
    let head: Vec<&str> = lines.next().unwrap_or("").split(',').collect();
    let keep: Vec<usize> = head.iter().enumerate().filter(|(_, h)| ["t_s", "mode", "shadow_nu"].contains(h) || CHANNEL.iter().any(|c| c.1 == **h)).map(|(i, _)| i).collect();
    let mut out = String::with_capacity(txt.len() / 4);
    for l in txt.lines() {
        let cells: Vec<&str> = l.split(',').collect();
        out.push_str(&keep.iter().map(|i| cells.get(*i).copied().unwrap_or("")).collect::<Vec<_>>().join(","));
        out.push('\n');
    }
    adcs_sim::fsio::write(&dir.join("interp.csv"), out)?;
    std::fs::remove_file(&f).map_err(|e| Error::io(&f, e))
}

fn fly_in_process(root: &Path, fsw: &Impl, j: &Job) -> Result<(), String> {
    let c = Config::build(root, &j.scenario, &j.case_file, j.seed, &j.sets).map_err(|e| format!("error: {e}"))?;
    flight::fly(&c, &run::Opts { fsw: fsw.clone(), quiet: true, realtime: false, oils: None }, &j.out).map_err(|e| format!("error: {e}"))?;
    keep_interp(&j.out).map_err(|e| format!("error: {e}"))
}

fn fly_in_process_worker(exe: &Path, fsw_name: &str, j: &Job) -> Result<(), String> {
    let mut cmd = std::process::Command::new(exe);
    cmd.arg("run").arg(&j.scenario).arg("--case").arg(&j.case_file).args(["--seed", &j.seed.to_string(), "--fsw", fsw_name]).arg("--out").arg(&j.out).arg("--quiet");
    for (k, v) in &j.sets { cmd.arg("--set").arg(format!("{k}={v}")); }
    let o = cmd.output().map_err(|e| format!("error: {}: {e}", exe.display()))?;
    if !o.status.success() {
        let txt = format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr));
        return Err(txt.trim().lines().last().map(String::from).unwrap_or_else(|| format!("exit status {}", o.status.code().unwrap_or(-1))));
    }
    keep_interp(&j.out).map_err(|e| format!("error: {e}"))
}

/// Fly the jobs on `jobs` workers; the failures by run.
fn fly_all(root: &Path, o: &Options, jobs: Vec<Job>) -> Vec<(u64, String)> {
    let next = AtomicUsize::new(0);
    let errors = Mutex::new(vec![]);
    // the C flight software keeps its state in statics: one instance a process, so with several workers its runs are flown by
    // one process each (this program, as `adcs run`); the Rust flight software flies on threads of this process
    let by_process = matches!(o.fsw, Impl::C) && o.jobs > 1;
    let exe = o.worker.clone().or_else(|| std::env::current_exe().ok()).unwrap_or_default();
    std::thread::scope(|s| {
        for _ in 0..o.jobs.max(1).min(jobs.len().max(1)) {
            s.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::SeqCst);
                let Some(j) = jobs.get(i) else { break };
                let r = if by_process { fly_in_process_worker(&exe, &o.fsw_name, j) } else { fly_in_process(root, &o.fsw, j) };
                if let Err(e) = r {
                    println!("[FAIL] run {}: {e}", j.k);
                    errors.lock().unwrap().push((j.k, e));
                }
            });
        }
    });
    errors.into_inner().unwrap()
}

fn failing(run: &Value) -> bool {
    run["failed"].as_bool().unwrap_or(false) || run["metrics"].as_array().into_iter().flatten().any(|m| m["pass"].as_i64() == Some(0))
}

/// A campaign keeps run_0001 (its provenance: the manifest names the engine and the inputs) and every run that failed to fly or
/// failed a judged requirement (a failing run is what its drivers are read from); every other run's folder is removed.
fn prune_runs(base: &Path, runs: &[Value]) {
    for r in runs {
        let k = r["k"].as_u64().unwrap_or(0);
        if k != 1 && !failing(r) { let _ = std::fs::remove_dir_all(base.join(format!("run_{k:04}"))); }
    }
}

/// The campaigns the data folder (or the open design) holds, as the app lists them: id, scenario, case, type, the runs it flies
/// (with its claim, the most of what it names and what the claim needs), the probability and confidence it shows. A campaign that
/// cannot be loaded or flown is listed with the reason, never left out.
pub fn list() -> Result<Vec<Value>, Error> {
    adcs_sim::source::current()?;
    let root = data_root();
    let mut out = vec![];
    for f in campaign_files(&root) {
        let stem = f.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_string();
        let c = match json::read(&f) { Ok(c) => c, Err(e) => { out.push(json!({"id": stem, "error": e.to_string()})); continue } };
        let id = c["id"].as_str().unwrap_or(&stem).to_string();
        let one = load(&root, c.clone()).and_then(|l| {
            let (p, n) = claim(&l.c, &l.case, &l.scen)?;
            check_duration(&l.c, &l.case, &l.scen)?;
            check_edge_runs(&l.c)?;
            Ok((p, n))
        });
        out.push(match one {
            Ok((p, n)) => json!({"id": id, "scenario": c["scenario"], "case": c["case"], "type": c.get("type").cloned().unwrap_or_else(|| "montecarlo".into()),
                "runs": n, "probability": p.filter(|p| *p != 0.0), "confidence": c.get("confidence").cloned().unwrap_or(Value::Null), "seed": c["seed"]}),
            Err(e) => json!({"id": id, "scenario": c["scenario"], "case": c["case"], "error": e.to_string()}),
        });
    }
    Ok(out)
}

/// Fly (or, with `draws_only`, draw) the campaigns named. The number of runs that failed to fly.
pub fn campaign(o: &Options) -> Result<usize, Error> {
    let root = data_root();
    let files = campaign_files(&root);
    let mut all: Vec<(Value, usize)> = vec![];
    let mut loaded: Vec<Loaded> = vec![];
    for f in &files {
        let l = load(&root, json::read(f)?)?;
        let n = claim(&l.c, &l.case, &l.scen)?.1;
        all.push((l.c.clone(), n));
        loaded.push(l);
    }
    // a campaign is refused before any run is flown: a stream shared with another (A16), a flight shorter than its requirement (A14)
    check_seeds(&all)?;
    let ids: Vec<String> = if o.ids.is_empty() { loaded.iter().filter_map(|l| l.c["id"].as_str().map(String::from)).collect() } else { o.ids.clone() };
    let mut chosen = vec![];
    for id in &ids {
        let l = loaded.iter().find(|l| l.c["id"].as_str() == Some(id)).ok_or_else(|| Error::refused(format!("no campaign {id}: {} does not exist", root.join("data/campaigns").join(format!("{id}.json")).display())))?;
        check_duration(&l.c, &l.case, &l.scen)?;
        check_edge_runs(&l.c)?;
        chosen.push(l);
    }
    let out_root = o.out.clone().unwrap_or_else(|| adcs_sim::store_root().join("results_engine").join("campaigns"));
    let mut failed_total = 0;
    let mut drawn = vec![];
    for l in chosen {
        let (c, cid) = (&l.c, l.c["id"].as_str().unwrap_or("").to_string());
        let (p_claim, mut n_runs) = claim(c, &l.case, &l.scen)?;
        if let Some(n) = o.runs { n_runs = n; }
        let seed = c["seed"].as_u64().unwrap_or(0);
        let cv = CaseView { case: &l.case, id: c["case"].as_str().unwrap_or("") };
        let mut jobs = vec![];
        let mut draws: Vec<Map<String, Value>> = vec![];
        let base = out_root.join(&cid);
        for k in 1..=n_runs as u64 {
            let d = draw(c, k, &cv)?;
            jobs.push(Job { k, scenario: c["scenario"].as_str().unwrap_or("").to_string(), case_file: l.case_file.clone(), seed: seed + 7919 * k,
                            sets: d.sets.iter().map(|s| split_set(s)).collect(), out: base.join(format!("run_{k:04}")) });
            draws.push(d.draws.clone());
            if o.draws_only {
                drawn.push((cid.clone(), json!({"k": k, "seed": seed + 7919 * k, "sets": d.sets, "draws": d.draws})));
            }
        }
        if o.draws_only { continue; }
        eprintln!("[campaign] {cid}, {n_runs} runs{}", p_claim.map(|p| format!(" (to show {} % at {} % confidence)", 100.0 * p, 100.0 * c["confidence"].as_f64().unwrap_or(0.0))).unwrap_or_default());
        if base.exists() { std::fs::remove_dir_all(&base).map_err(|e| Error::io(&base, e))?; }
        let t0 = Instant::now();
        let errors = fly_all(&root, o, jobs);
        let mut runs: Vec<Value> = vec![];
        for k in 1..=n_runs as u64 {
            let f = base.join(format!("run_{k:04}")).join("manifest.json");
            let err = errors.iter().find(|e| e.0 == k).map(|e| e.1.clone());
            if err.is_some() || !f.exists() {
                runs.push(json!({"k": k, "failed": true, "error": err.unwrap_or_else(|| "no manifest written".into()), "metrics": [], "draws": draws[(k - 1) as usize]}));
                continue;
            }
            let m = json::read(&f)?;
            let metrics = match &m["metrics"] { Value::Array(a) => Value::Array(a.clone()), x => json!([x]) };
            runs.push(json!({"k": k, "metrics": metrics, "draws": draws[(k - 1) as usize], "wall_s": m.get("wall_s").cloned().unwrap_or(Value::Null)}));
        }
        let nfail = runs.iter().filter(|r| r["failed"].as_bool().unwrap_or(false)).count();
        failed_total += nfail;
        let confidence = c.get("confidence").and_then(Value::as_f64);
        let levels = levels_of(&l.case, &l.scen)?;
        let mut data = vec![];
        for r in runs.iter().filter(|r| !r["failed"].as_bool().unwrap_or(false)) {
            if let Some(d) = read_run(&base.join(format!("run_{:04}", r["k"].as_u64().unwrap_or(0))))? { data.push(d); }
        }
        let metrics: Vec<Value> = l.scen.get("metrics").and_then(Value::as_array).cloned().unwrap_or_default();
        let mut res = Map::new();
        res.insert("schema".into(), "adcs-campaign-result/1".into());
        res.insert("owner".into(), "Agastya".into());
        res.insert("id".into(), cid.clone().into());
        res.insert("scenario".into(), c["scenario"].clone());
        res.insert("case".into(), c["case"].clone());
        res.insert("type".into(), c.get("type").cloned().unwrap_or_else(|| "montecarlo".into()));
        res.insert("runs".into(), (runs.len() - nfail).into());
        res.insert("failed_runs".into(), nfail.into());
        res.insert("engine".into(), true.into());
        res.insert("fsw".into(), o.fsw_name.clone().into());
        res.insert("stats".into(), Value::Array(summarise(&runs, &levels, confidence)));
        res.insert("per_run".into(), Value::Array(runs.clone()));
        res.insert("wall_s".into(), t0.elapsed().as_secs_f64().into());
        res.insert("claim".into(), match p_claim.filter(|p| *p != 0.0) {
            Some(p) => json!({"probability": p, "confidence": confidence, "runs_needed": n_runs}), None => Value::Null });
        res.insert("seed".into(), c["seed"].clone());
        res.insert("dispersions".into(), Value::Array(pedigree(c)?));
        res.insert("unsourced".into(), Value::Array(unsourced(c)?));
        res.insert("interpretations".into(), Value::Array(interpretations(&data, &metrics)?));
        let text = serde_json::to_string_pretty(&Value::Object(res)).map_err(|e| Error::run(e.to_string()))?;
        adcs_sim::fsio::write(&base.join("summary.json"), text)?;
        if !o.keep_runs { prune_runs(&base, &runs); }
        println!("{cid}: {}/{n_runs} runs flown, {nfail} failed, in {:.0} s wall", runs.len() - nfail, t0.elapsed().as_secs_f64());
    }
    if o.draws_only {
        let mut out = Map::new();
        for (cid, _) in &drawn {
            if !out.contains_key(cid) { out.insert(cid.clone(), Value::Array(vec![])); }
        }
        for (cid, r) in drawn { out[&cid].as_array_mut().unwrap().push(r); }
        let one = |id: &str, runs: Value| json!({"id": id, "runs": runs});
        let docs: Vec<Value> = out.into_iter().map(|(id, runs)| one(&id, runs)).collect();
        println!("{}", if docs.len() == 1 { docs[0].to_string() } else { Value::Array(docs).to_string() });
    }
    Ok(failed_total)
}
