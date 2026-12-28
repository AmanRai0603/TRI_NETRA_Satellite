//! Scenarios made in the installed app: the scenario editor's routes (docs/PLAN_3_0.md B2; workstream B's own file, §4.3).
//!
//!   GET  /v1/scenario?id=ID[&case=CASE]   one scenario to edit: its JSON, whether it is shipped or saved here, the case it is read
//!                                          on, the algorithm each slot flies, and for each slot the algorithms the engine flies
//!                                          there, each with what it needs that the product lacks (the dropdowns)
//!   GET  /v1/scenario/saved                the scenarios saved here (<store>/scenarios/*.json): id, label, case, product
//!   POST /v1/scenario/save {scenario, replace?}
//!                                          checks the scenario as a flight would (the case it names, its product, the schema)
//!                                          and writes <store>/scenarios/<id>.json; an id a shipped scenario has is refused by
//!                                          name, and one saved here already is replaced only when `replace` is true
//!   GET  /v1/scenario/visual?run=RUN[&max=N]
//!                                          a run as the Visualise screen draws it (B5): its manifest and its channels.csv, as
//!                                          the engine wrote them (the screen reads nothing else of the run); with max, a long
//!                                          run's rows thinned to every k-th row and the last, k = ceil(rows / max) (B6; the
//!                                          screen's visual_frame.js thinRows is the same rule), and which k
//!   POST /v1/scenario/run {scenario, case?, fsw, seed?, duration_s?, set?}
//!                                          flies a saved (or shipped) scenario the way POST /v1/run flies one (routes::fly_one)
//!
//! A saved scenario is a file of its own, never written into the design: with a design open the engine reads data/ from the
//! design database alone (adcs_sim::source), and a file under the store is read from disk, so a saved scenario flies with the
//! open design's case and product (owner decision, B2). Making it part of the design is a proposal (workstream D). The file
//! is adcs-scenario/1 as a shipped one is, keys sorted, indented by one space; it says where it came from only in its label.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::http::{Request, Response};
use crate::routes::{flying_guard, fly_one, fsw_named, Flight};
use adcs_sim::{config::Config, data_root, store_root};
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};

pub fn route(r: &Request) -> Response {
    let (root, store) = (data_root(), store_root());
    let out = match (r.method.as_str(), r.path.as_str()) {
        ("GET", "/v1/scenario") => one(&root, &store, &q(r, "id"), &q(r, "case")),
        ("GET", "/v1/scenario/saved") => Ok(json!({"ok": true, "saved": saved(&store)})),
        ("POST", "/v1/scenario/save") => match serde_json::from_slice::<Value>(&r.body) {
            Ok(b) => save(&root, &store, &b["scenario"], b["replace"].as_bool().unwrap_or(false)),
            Err(_) => return Response::error(400, "the request is not JSON"),
        },
        ("POST", "/v1/scenario/run") => return run(&root, &store, r),
        ("GET", "/v1/scenario/flown") => Ok(json!({"ok": true, "flown": adcs_sim::config::FLOWN.iter().map(|(s, ids)| (s.to_string(), json!(ids))).collect::<Map<_, _>>()})),
        ("GET", "/v1/scenario/overlay") => return overlay(r),
        ("GET", "/v1/scenario/visual") => return visual(r),
        _ => return Response::error(404, "no such page"),
    };
    match out { Ok(v) => Response::json(200, &v), Err(e) => Response::error(e.0, &e.1) }
}

/// A refusal: the status and the words.
type Refused = (u16, String);

fn q(r: &Request, k: &str) -> String {
    r.query.split('&').filter_map(|p| p.split_once('=')).find(|(a, _)| *a == k).map(|(_, v)| crate::http::decode(v)).unwrap_or_default()
}

fn refused(e: &adcs_sim::Error) -> Refused { (422, e.to_string()) }

fn saved_dir(store: &Path) -> PathBuf { store.join("scenarios") }

fn is_shipped(root: &Path, id: &str) -> bool { adcs_sim::source::is_file(&root.join("data/scenarios").join(format!("{id}.json"))) }

/// The scenario `id` as Config::build takes it: a shipped one by its id, a saved one by its file. None: neither.
pub fn resolve(root: &Path, store: &Path, id: &str) -> Result<String, Refused> {
    adcs_sim::config::check_id("scenario", id).map_err(|e| refused(&e))?;
    if is_shipped(root, id) { return Ok(id.to_string()); }
    let f = saved_dir(store).join(format!("{id}.json"));
    if f.is_file() { return Ok(f.display().to_string()); }
    Err((404, format!("no scenario {id}: neither a shipped one (data/scenarios) nor one saved here ({})", saved_dir(store).display())))
}

fn one(root: &Path, store: &Path, id: &str, case: &str) -> Result<Value, Refused> {
    let sc = resolve(root, store, id)?;
    let case_file = adcs_sim::flight::case_file(root, &sc, Some(case).filter(|c| !c.is_empty())).map_err(|e| refused(&e))?;
    let c = Config::build(root, &sc, &case_file, 1, &[]).map_err(|e| refused(&e))?;
    let slots = adcs_sim::config::algorithm_choices(root, &c.dev).map_err(|e| refused(&e))?;
    let slots: Vec<Value> = slots.into_iter().map(|(slot, choices)| json!({"slot": slot, "flies": c.alg.get(&slot).cloned().unwrap_or_default(), "choices": choices})).collect();
    Ok(json!({"ok": true, "id": id, "shipped": is_shipped(root, id), "scenario": c.scenario, "case": c.case.id, "product": c.dev.id, "slots": slots}))
}

fn saved(store: &Path) -> Vec<Value> {
    let mut out = vec![];
    let mut files: Vec<PathBuf> = std::fs::read_dir(saved_dir(store)).map(|d| d.flatten().map(|e| e.path()).collect()).unwrap_or_default();
    files.sort();
    for f in files {
        if f.extension().and_then(|x| x.to_str()) != Some("json") { continue; }
        let Some(id) = f.file_stem().and_then(|x| x.to_str()).filter(|s| !s.starts_with('.')) else { continue };
        let Ok(v) = adcs_sim::json::read(&f) else { continue };
        out.push(json!({"id": id, "label": v["label"], "case": v["case"], "product": v["product"]}));
    }
    out
}

/// A JSON value with every object's keys sorted (the shipped scenarios' order).
fn sorted(v: &Value) -> Value {
    match v {
        Value::Object(o) => { let mut k: Vec<_> = o.keys().collect(); k.sort(); Value::Object(k.into_iter().map(|k| (k.clone(), sorted(&o[k]))).collect::<Map<_, _>>()) }
        Value::Array(a) => Value::Array(a.iter().map(sorted).collect()),
        x => x.clone(),
    }
}

/// The text a saved scenario's file holds: keys sorted, indented by one space, a newline at the end.
/// (serde_json's pretty form indents by two; a string's newline is escaped, so each line's leading spaces are its indent.)
pub fn text(s: &Value) -> String {
    let pretty = serde_json::to_string_pretty(&sorted(s)).expect("a JSON value serialises");
    pretty.lines().map(|l| { let n = l.len() - l.trim_start_matches(' ').len(); format!("{}{}\n", " ".repeat(n / 2), &l[n..]) }).collect()
}

/// The first `<base>_v<n>` (n from 2; base: the id without a `_v<n>` of its own) that names no scenario, shipped or saved:
/// what a refusal suggests.
fn free_name(root: &Path, store: &Path, id: &str) -> String {
    let base = id.rsplit_once("_v").filter(|(_, n)| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit())).map(|(b, _)| b).unwrap_or(id);
    (2..).map(|n| format!("{base}_v{n}")).find(|c| !is_shipped(root, c) && !saved_dir(store).join(format!("{c}.json")).exists()).unwrap_or_default()
}

pub fn save(root: &Path, store: &Path, s: &Value, replace: bool) -> Result<Value, Refused> {
    if !s.is_object() { return Err((400, "scenario: the scenario's JSON (an object)".into())); }
    let id = s["id"].as_str().unwrap_or("").to_string();
    adcs_sim::config::check_id("scenario", &id).map_err(|e| refused(&e))?;
    if is_shipped(root, &id) {
        return Err((409, format!("scenario {id} is a shipped scenario (data/scenarios/{id}.json): save yours under a name of its own, such as {}", free_name(root, store, &id))));
    }
    let dir = saved_dir(store);
    let f = dir.join(format!("{id}.json"));
    let existed = f.exists();
    if existed && !replace {
        return Err((409, format!("scenario {id} is saved here already ({}): replace it, or save under a name of its own, such as {}", f.display(), free_name(root, store, &id))));
    }
    std::fs::create_dir_all(&dir).map_err(|e| (500, format!("{}: {e}", dir.display())))?;
    // checked as a flight checks it (its case, its product, the schema, the algorithms), from a file beside the one it becomes
    let tmp = dir.join(format!(".{id}.{}.json", std::process::id()));
    let body = text(s);
    std::fs::write(&tmp, &body).map_err(|e| (500, format!("{}: {e}", tmp.display())))?;
    let tmp_s = tmp.display().to_string();
    let checked = adcs_sim::flight::case_file(root, &tmp_s, None).and_then(|cf| Config::build(root, &tmp_s, &cf, 1, &[]));
    if let Err(e) = checked { let _ = std::fs::remove_file(&tmp); return Err(refused(&e)); }
    std::fs::rename(&tmp, &f).map_err(|e| { let _ = std::fs::remove_file(&tmp); (500, format!("{}: {e}", f.display())) })?;
    Ok(json!({"ok": true, "id": id, "file": f.display().to_string(), "replaced": existed}))
}

/// Fly a saved (or shipped) scenario: the request POST /v1/run takes, the scenario named by its id.
fn run(root: &Path, store: &Path, r: &Request) -> Response {
    let _guard = match flying_guard() { Ok(g) => g, Err(e) => return e };
    crate::seen();
    let body: Value = match serde_json::from_slice(&r.body) { Ok(v) => v, Err(_) => return Response::error(400, "the request is not JSON") };
    let id = body["scenario"].as_str().unwrap_or("").to_string();
    let sc = match resolve(root, store, &id) { Ok(s) => s, Err(e) => return Response::error(e.0, &e.1) };
    let case_file = match adcs_sim::flight::case_file(root, &sc, body["case"].as_str()) { Ok(f) => f, Err(e) => return Response::error(422, &e.to_string()) };
    let case = case_file.file_stem().and_then(|x| x.to_str()).unwrap_or("").to_string();
    let (fsw, oils) = match fsw_named(&body["fsw"]) { Ok(x) => x, Err(e) => return e };
    let seed = match &body["seed"] { Value::Null => 1, v => match v.as_u64() { Some(s) => s, None => return Response::error(400, "seed: a whole number") } };
    let sets = match sets_of(&body) { Ok(s) => s, Err(e) => return Response::error(400, &e) };
    match fly_one(Flight { name: format!("{id}-{case}"), scenario: sc, case_file, fsw, oils, seed, sets }) {
        Ok((mut v, _, _)) => { v["scenario"] = json!(id); v["saved"] = json!(!is_shipped(root, &id)); Response::json(200, &v) }
        Err(e) => e,
    }
}

/// The series one overlay draws, in order (the report palette's four, then ink and muted; a seventh run takes the first again).
const COLOURS: [&str; 6] = [adcs_plot::S1, adcs_plot::S2, adcs_plot::S3, adcs_plot::S4, adcs_plot::INK2, adcs_plot::MUTED];

/// One channel of a run against time, read from its channels.csv: a channel by name, or `rate` (the body rate's magnitude, deg/s,
/// from w_x..z_degps).
pub fn series(ch: &adcs_plot::Channels, channel: &str) -> Result<(Vec<f64>, Vec<f64>), String> {
    let t = ch.col("t_s");
    if channel == "rate" {
        let keys = ["w_x_degps", "w_y_degps", "w_z_degps"];
        if !keys.iter().all(|k| ch.has(k)) { return Err("the run records no body rate (w_x..z_degps)".into()); }
        let w: Vec<Vec<f64>> = keys.iter().map(|k| ch.col(k)).collect();
        return Ok((t, (0..ch.len()).map(|i| (w[0][i].powi(2) + w[1][i].powi(2) + w[2][i].powi(2)).sqrt()).collect()));
    }
    if !ch.has(channel) { return Err(format!("the run records no channel {channel}")); }
    Ok((t, ch.col(channel)))
}

/// GET /v1/scenario/overlay?runs=A,B,...&labels=a,b,...&channel=rate: one channel of several runs on one panel (B3's compare).
fn overlay(r: &Request) -> Response {
    let runs: Vec<String> = r.param("runs").unwrap_or_default().split(',').filter(|s| !s.is_empty()).map(String::from).collect();
    if runs.is_empty() { return Response::error(400, "which runs? (?runs=A,B,...)"); }
    let labels: Vec<String> = r.param("labels").unwrap_or_default().split(',').map(String::from).collect();
    let channel = r.param("channel").filter(|c| !c.is_empty()).unwrap_or_else(|| "rate".into());
    let (what, unit) = if channel == "rate" { ("body rate", "deg/s") } else { (channel.as_str(), "") };
    let mut panel = adcs_plot::Panel::new(&format!("{what}, run by run")).xlabel("time [s]").ylabel(&if unit.is_empty() { what.to_string() } else { format!("{what} [{unit}]") })
        .legend(adcs_plot::Corner::UpperRight);
    if channel == "rate" { panel = panel.logy(); }
    for (i, run) in runs.iter().enumerate() {
        let dir = match crate::routes::run_dir_named(run) { Ok(d) => d, Err(e) => return e };
        let csv = match std::fs::read_to_string(dir.join("channels.csv")) { Ok(t) => t, Err(_) => return Response::error(404, &format!("run {run} has no channels.csv")) };
        let ch = match adcs_plot::Channels::parse(&csv) { Ok(c) => c, Err(e) => return Response::error(422, &format!("run {run}: {e}")) };
        let (x, y) = match series(&ch, &channel) { Ok(s) => s, Err(e) => return Response::error(422, &format!("run {run}: {e}")) };
        let label = labels.get(i).filter(|l| !l.is_empty()).cloned().unwrap_or_else(|| run.clone());
        panel = panel.with(adcs_plot::Series::line(&x, &y, COLOURS[i % COLOURS.len()]).label(&label));
    }
    let fig = adcs_plot::Figure::stack(760.0, 400.0, &[], vec![panel]).titled(&format!("{what}, run by run"));
    Response { status: 200, kind: "image/svg+xml", body: fig.to_svg().into_bytes(), extra: vec![] }
}

/// A run for the Visualise screen (B5): its manifest and its channels.csv, each row unchanged; with max (B6), every k-th row
/// and the last. A thinned run (no channels.csv) is refused with how to draw it.
fn visual(r: &Request) -> Response {
    let run = r.param("run").unwrap_or_default();
    let max = match r.param("max").filter(|m| !m.is_empty()) {
        None => None,
        Some(m) => match m.parse::<usize>() { Ok(n) if n >= 1 => Some(n), _ => return Response::error(400, "max: a whole number of rows, 1 or more") },
    };
    let dir = match crate::routes::run_dir_named(&run) { Ok(d) => d, Err(e) => return e };
    let manifest: Value = match std::fs::read_to_string(dir.join("manifest.json")).ok().and_then(|s| serde_json::from_str(&s).ok()) {
        Some(m) => m, None => return Response::error(500, "the run's manifest could not be read") };
    match std::fs::read_to_string(dir.join("channels.csv")) {
        Ok(text) => {
            let (channels, total, k) = thin(&text, max);
            Response::json(200, &json!({"ok": true, "run": run, "manifest": manifest, "channels": channels, "rows_total": total, "step": k}))
        }
        Err(_) => Response::error(404, &format!("run {run} kept no time series (thinned): fly it again to draw it")),
    }
}

/// channels.csv with its rows thinned to every k-th and the last, k = ceil(rows / max) (every row when rows <= max): the text,
/// the rows it had, and k. A kept row is its line, unchanged.
pub fn thin(text: &str, max: Option<usize>) -> (String, usize, usize) {
    let mut lines = text.lines().filter(|l| !l.is_empty());
    let Some(head) = lines.next() else { return (String::new(), 0, 1) };
    let rows: Vec<&str> = lines.collect();
    let n = rows.len();
    let k = match max { Some(m) if n > m => n.div_ceil(m), _ => 1 };
    if k == 1 { return (text.to_string(), n, 1); }
    let mut out = String::with_capacity(text.len() / k + head.len() + 2);
    out.push_str(head);
    out.push('\n');
    let mut j = 0;
    while j < n { out.push_str(rows[j]); out.push('\n'); j += k; }
    if (n - 1) % k != 0 { out.push_str(rows[n - 1]); out.push('\n'); }
    (out, n, k)
}

/// The run's settings, as POST /v1/run reads them: duration_s, then `set` ({key: value}, `adcs run --set key=value` each).
fn sets_of(body: &Value) -> Result<Vec<(String, String)>, String> {
    let mut sets = vec![];
    match &body["duration_s"] {
        Value::Null => {}
        v => match v.as_f64() { Some(d) => sets.push(("engine.duration_s".to_string(), d.to_string())), None => return Err("duration_s: a number of seconds".into()) },
    }
    match &body["set"] {
        Value::Null => {}
        Value::Object(o) => for (k, v) in o {
            let v = match v { Value::Number(n) => n.to_string(), Value::String(s) => s.clone(), Value::Bool(b) => b.to_string(), _ => return Err(format!("set {k}: a number, text or true/false")) };
            sets.push((k.clone(), v));
        },
        _ => return Err("set: an object of key: value settings".into()),
    }
    Ok(sets)
}

#[cfg(test)]
mod t {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("trinetra-scen-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }
    fn detumble(root: &Path) -> Value { adcs_sim::json::read(&root.join("data/scenarios/detumble_ais.json")).unwrap() }

    #[test]
    fn a_scenario_to_edit_lists_each_slot_and_what_the_product_lacks() {
        let (root, store) = (data_root(), tmp("one"));
        let v = one(&root, &store, "detumble_ais", "").unwrap();
        assert_eq!(v["case"], "ais_3u");
        assert_eq!(v["shipped"], true);
        let slots = v["slots"].as_array().unwrap();
        let det = slots.iter().find(|s| s["slot"] == "detumble").unwrap();
        let ids: Vec<_> = det["choices"].as_array().unwrap().iter().map(|c| c["id"].as_str().unwrap()).collect();
        assert_eq!(ids, adcs_sim::config::FLOWN[0].1, "the detumble slot offers what the engine flies there, in its order");
        // a coils-only product can fly the coil B-dot laws, and not the wheels' allocation
        assert!(det["choices"].as_array().unwrap().iter().find(|c| c["id"] == "bdot_mag").unwrap()["lacks"].as_array().unwrap().is_empty());
        let alloc = slots.iter().find(|s| s["slot"] == "allocation").unwrap();
        assert!(!alloc["choices"].as_array().unwrap().iter().find(|c| c["id"] == "rotor_pinv").unwrap()["lacks"].as_array().unwrap().is_empty());
        assert_eq!(one(&root, &store, "no_such", "").unwrap_err().0, 404);
    }

    #[test]
    fn a_saved_scenario_is_checked_named_and_never_a_shipped_one() {
        let (root, store) = (data_root(), tmp("save"));
        let mut s = detumble(&root);
        // a shipped id is refused by name, with a free one suggested
        let e = save(&root, &store, &s, false).unwrap_err();
        assert!(e.0 == 409 && e.1.contains("detumble_ais is a shipped scenario") && e.1.contains("detumble_ais_v2"), "{e:?}");
        s["id"] = json!("detumble_ais_v2");
        s["fsw"]["algorithms"] = json!({"detumble": "bdot_bangbang"});
        let ok = save(&root, &store, &s, false).unwrap();
        let f = store.join("scenarios/detumble_ais_v2.json");
        assert_eq!(ok["file"], f.display().to_string());
        let t = std::fs::read_to_string(&f).unwrap();
        assert!(t.starts_with("{\n \"case\": \"ais_3u\",\n \"fsw\": {\n  \"algorithms\""), "keys sorted, one space: {t}");
        // saved once: again only when replacing
        let e = save(&root, &store, &s, false).unwrap_err();
        assert!(e.0 == 409 && e.1.contains("saved here already") && e.1.contains("detumble_ais_v3"), "{e:?}");
        assert!(save(&root, &store, &s, true).is_ok());
        assert_eq!(saved(&store), vec![json!({"id": "detumble_ais_v2", "label": s["label"], "case": "ais_3u", "product": "TRN-P-3U-AIS"})]);
        // what a flight would refuse is refused here, and nothing is written
        let mut bad = s.clone();
        bad["id"] = json!("detumble_bad");
        bad["fsw"]["algorithms"] = json!({"allocation": "rotor_pinv"});
        let e = save(&root, &store, &bad, false).unwrap_err();
        assert!(e.0 == 422 && e.1.contains("rotor_pinv") && e.1.contains("needs"), "{e:?}");
        assert!(!store.join("scenarios/detumble_bad.json").exists());
        assert_eq!(std::fs::read_dir(store.join("scenarios")).unwrap().count(), 1, "no checking file left behind");
        // a saved one resolves to its file; the editor reads it back
        assert_eq!(resolve(&root, &store, "detumble_ais_v2").unwrap(), f.display().to_string());
        let v = one(&root, &store, "detumble_ais_v2", "").unwrap();
        assert_eq!((v["shipped"].clone(), v["slots"][0]["flies"].clone()), (json!(false), json!("bdot_bangbang")));
    }

    /// B2's done-when: a detumble variant made in the editor configures the same flight as detumble_ais with the equivalent
    /// `--set` lines (the whole configuration blob the flight software boots with, and the plant's).
    #[test]
    fn a_saved_variant_flies_as_its_base_with_the_same_settings() {
        let (root, store) = (data_root(), tmp("same"));
        let mut s = detumble(&root);
        s["id"] = json!("detumble_ais_gui");
        s["fsw"]["algorithms"] = json!({"detumble": "bdot_bangbang"});
        s["fsw"]["bdot_gain_scale"] = json!(2.0);
        s["time"]["duration_s"] = json!(1200.0);
        save(&root, &store, &s, false).unwrap();
        let cf = adcs_sim::flight::case_file(&root, "detumble_ais", None).unwrap();
        let gui = Config::build(&root, &resolve(&root, &store, "detumble_ais_gui").unwrap(), &cf, 7, &[]).unwrap();
        let sets: Vec<(String, String)> = [("fsw.algorithms.detumble", "bdot_bangbang"), ("fsw.bdot_gain_scale", "2.0"), ("time.duration_s", "1200.0")]
            .iter().map(|(k, v)| (k.to_string(), v.to_string())).collect();
        let cli = Config::build(&root, "detumble_ais", &cf, 7, &sets).unwrap();
        assert_eq!(gui.blob(), cli.blob(), "the flight software boots with the same configuration");
        assert_eq!((gui.duration_s, gui.alg.clone(), gui.inertia, gui.box_m), (cli.duration_s, cli.alg.clone(), cli.inertia, cli.box_m));
    }

    #[test]
    fn an_overlay_reads_a_channel_or_the_body_rate_and_names_what_a_run_lacks() {
        let ch = adcs_plot::Channels::parse("t_s,w_x_degps,w_y_degps,w_z_degps,q_w\n0,3,4,0,1\n1,0,0,2,0.5\n").unwrap();
        assert_eq!(series(&ch, "rate").unwrap(), (vec![0.0, 1.0], vec![5.0, 2.0]));
        assert_eq!(series(&ch, "q_w").unwrap().1, vec![1.0, 0.5]);
        assert_eq!(series(&ch, "q_x").unwrap_err(), "the run records no channel q_x");
        let bare = adcs_plot::Channels::parse("t_s,q_w\n0,1\n").unwrap();
        assert!(series(&bare, "rate").unwrap_err().contains("no body rate"));
    }

    #[test]
    fn a_run_to_draw_is_named_inside_the_store() {
        let ask = |q: &str| visual(&Request { method: "GET".into(), path: "/v1/scenario/visual".into(), query: q.into(), headers: vec![], body: vec![] }).status;
        assert_eq!(ask(""), 400, "which run");
        assert_eq!(ask("run=..%2Fx"), 400, "a run is a folder inside the store");
        assert_eq!(ask("run=%2Fetc"), 400);
        assert_eq!(ask("run=results_engine%2Fno_such_run_here"), 404);
        assert_eq!(ask("run=results_engine%2Fx&max=0"), 400, "max: 1 or more");
        assert_eq!(ask("run=results_engine%2Fx&max=many"), 400);
    }

    #[test]
    fn a_long_run_is_thinned_to_every_kth_row_and_the_last() {
        let csv: String = std::iter::once("t_s,q_w".to_string()).chain((0..10).map(|j| format!("{j},0.{j}"))).collect::<Vec<_>>().join("\n") + "\n";
        assert_eq!(thin(&csv, None), (csv.clone(), 10, 1), "no max: every row");
        assert_eq!(thin(&csv, Some(10)), (csv.clone(), 10, 1), "as many rows as max: every row");
        let (t, n, k) = thin(&csv, Some(4));
        assert_eq!((n, k), (10, 3));
        assert_eq!(t, "t_s,q_w\n0,0.0\n3,0.3\n6,0.6\n9,0.9\n", "every third row; the last is one of them");
        let (t, _, k) = thin(&csv, Some(3));
        assert_eq!(k, 4);
        assert_eq!(t, "t_s,q_w\n0,0.0\n4,0.4\n8,0.8\n9,0.9\n", "every fourth row, and the last");
    }
}
