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
}
