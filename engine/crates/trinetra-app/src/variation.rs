//! Variations in the installed app (S8.7 in docs/S8_INVENTORY.md; decision D4, DR-app-004).
//!
//!   POST /v1/variation/run {variation: {id, base, scenario, design, sha256, lines: [{key, value, lo, hi}]}, role: "base" | "variation",
//!                           fsw: "c" | "rust" | "qemu", seed?, duration_s?, scenario?, base_run?}
//!
//! A variation is a case file (.tncase) the page reads and sends here as its lines. Flown as "variation", each line is one of:
//!   a row of the base case   written into a case file of the variation's own (<store>/variations/<id>/<base>.csv), flown in its place;
//!   a run setting            (engine.<name>, fsw.<name>, time.<name>, ...) `adcs run --set key=value`, which the engine checks by name;
//!   anything else            not taken by the run, and named so (a stated node of the design: the engine flies the design's stated values;
//!                            the page's closures take it).
//! Flown as "base", the base case and scenario as the design holds them, with the same flight software, seed and duration. Each run keeps
//! variation.json beside its manifest: the variation's id, its file's SHA-256 (as the page read it), the design it was made on and the
//! one it was flown on, the role, the base run, what was flown, and the fingerprint of the configuration blob the flight software booted
//! with (so a flight parameter changed is seen to have reached the flight software, in-process or on the emulated OBC).
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::http::{Request, Response};
use crate::routes::{flying_guard, fsw_named, fly_one, run_dir_named, Flight};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::Path;

/// One line of a variation: a key and what it changes (an empty field is not changed).
pub struct Line { pub key: String, pub value: String, pub lo: String, pub hi: String }

/// What the run takes of a variation: the variation's own case text (None when no case row changes), its settings, and what it does not take.
#[derive(Debug)]
pub struct Derived { pub case_text: Option<String>, pub sets: Vec<(String, String)>, pub case_changes: Vec<Value>, pub not_flown: Vec<Value> }

/// The scenario's sections and the engine's: a key under one of them is a run setting (`adcs run --set`).
const SETTING_SECTIONS: [&str; 7] = ["engine", "fsw", "time", "initial", "environment", "faults", "metrics"];

/// The fields of one CSV line, quotes taken off ("" is one quote).
pub fn csv_split(line: &str) -> Vec<String> {
    let (mut out, mut cur, mut q, mut chars) = (vec![], String::new(), false, line.chars().peekable());
    while let Some(c) = chars.next() {
        match (q, c) {
            (true, '"') if chars.peek() == Some(&'"') => { cur.push('"'); chars.next(); }
            (true, '"') => q = false,
            (false, '"') => q = true,
            (false, ',') => out.push(std::mem::take(&mut cur)),
            _ => cur.push(c),
        }
    }
    out.push(cur);
    out
}

/// One CSV line of fields, a field quoted only when it must be.
pub fn csv_join(f: &[String]) -> String {
    f.iter().map(|x| if x.contains([',', '"', '\n', '\r']) { format!("\"{}\"", x.replace('"', "\"\"")) } else { x.clone() }).collect::<Vec<_>>().join(",")
}

fn num(s: &str) -> Option<f64> { s.trim().parse::<f64>().ok().filter(|x| x.is_finite()) }

/// Split a variation's lines into what the run takes, against the base case's CSV text. Refused by name, never guessed.
pub fn derive(case_text: &str, base: &str, lines: &[Line]) -> Result<Derived, String> {
    if lines.is_empty() { return Err("the variation changes nothing: give at least one line".into()); }
    let mut rows: Vec<(String, Option<Vec<String>>)> = case_text.lines().map(|l| (l.to_string(), None)).collect();
    let index: HashMap<String, usize> = rows.iter().enumerate().skip(1).filter_map(|(i, (l, _))| csv_split(l).get(1).map(|k| (k.trim().to_string(), i))).collect();
    let (mut seen, mut d) = (HashSet::new(), Derived { case_text: None, sets: vec![], case_changes: vec![], not_flown: vec![] });
    for ln in lines {
        let (key, value, lo, hi) = (ln.key.trim(), ln.value.trim(), ln.lo.trim(), ln.hi.trim());
        if key.is_empty() || !key.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-')) {
            return Err(format!("{key:?} is not a key: a case row's key, a node's id or a run setting (letters, digits, _ . -)"));
        }
        if !seen.insert(key.to_string()) { return Err(format!("{key} is given twice")); }
        if value.is_empty() && lo.is_empty() && hi.is_empty() { return Err(format!("{key} changes nothing: give a value, or a range (low and high), or both")); }
        if let Some(&i) = index.get(key) {
            if key.starts_with("meta.") { return Err(format!("{key}: a variation changes values and ranges, not what the case is (its meta rows)")); }
            let mut f = csv_split(&rows[i].0);
            while f.len() < 9 { f.push(String::new()); }
            let was = json!({"value": f[4], "lo": f[5], "hi": f[6]});
            let pick = |given: &str, had: &String| if given.is_empty() { had.clone() } else { given.to_string() };
            let (v, l, h) = (pick(value, &f[4]), pick(lo, &f[5]), pick(hi, &f[6]));
            if let (Some(a), Some(b)) = (num(&l), num(&h)) { if a > b { return Err(format!("{key}: the low end {l} is above the high end {h}")); } }
            if let Some(x) = num(&v) {
                if num(&l).is_some_and(|a| x < a) || num(&h).is_some_and(|b| x > b) { return Err(format!("{key} = {v} is outside its range [{l}, {h}]")); }
            }
            (f[4], f[5], f[6]) = (v, l, h);
            d.case_changes.push(json!({"key": key, "value": f[4], "lo": f[5], "hi": f[6], "was": was}));
            rows[i].1 = Some(f);
            continue;
        }
        let parts: Vec<&str> = key.split('.').collect();
        if parts.len() >= 2 && SETTING_SECTIONS.contains(&parts[0]) {
            if !lo.is_empty() || !hi.is_empty() { return Err(format!("{key} is a run setting: it has a value, not a range (sweep it in Run to try a range)")); }
            d.sets.push((key.to_string(), value.to_string()));
            continue;
        }
        d.not_flown.push(json!({"key": key, "why": format!("{key} is neither a row of the case {base} nor a run setting, so it acts on the closures, not the run: the engine flies the design's stated values")}));
    }
    if !d.case_changes.is_empty() {
        let mut t = rows.into_iter().map(|(l, f)| f.map(|f| csv_join(&f)).unwrap_or(l)).collect::<Vec<_>>().join("\n");
        if case_text.ends_with('\n') { t.push('\n'); }
        d.case_text = Some(t);
    }
    Ok(d)
}

/// The variation a run was flown for (variation.json beside its manifest), when it was.
pub fn tag(run_dir: &Path) -> Option<Value> {
    std::fs::read_to_string(run_dir.join("variation.json")).ok().and_then(|s| serde_json::from_str(&s).ok())
}

fn text(v: &Value) -> String {
    match v { Value::String(s) => s.trim().to_string(), Value::Number(n) => n.to_string(), Value::Bool(b) => b.to_string(), _ => String::new() }
}

fn refused(e: &adcs_sim::Error) -> Response { Response::error(if e.kind == adcs_sim::Kind::Refused { 400 } else { 500 }, e.message()) }

/// POST /v1/variation/run: the variation (or its base) flown, and the run tagged with it.
pub fn run(r: &Request) -> Response {
    let _guard = match flying_guard() { Ok(g) => g, Err(e) => return e };
    crate::seen();
    let body: Value = match serde_json::from_slice(&r.body) { Ok(v) => v, Err(_) => return Response::error(400, "the request is not JSON") };
    let v = &body["variation"];
    if !v.is_object() { return Response::error(400, "which variation? ({\"variation\": {\"id\", \"base\", \"scenario\", \"lines\"}, \"role\": \"base\" or \"variation\"})"); }
    let (id, base) = (text(&v["id"]), text(&v["base"]));
    if let Err(e) = adcs_sim::config::check_id("variation", &id) { return refused(&e); }
    if let Err(e) = adcs_sim::config::check_id("case", &base) { return refused(&e); }
    let root = adcs_sim::data_root();
    let case_file = match adcs_sim::flight::case_file(&root, "", Some(&base)) { Ok(f) => f, Err(e) => return refused(&e) };
    let role = match body["role"].as_str().unwrap_or("variation") { x @ ("base" | "variation") => x.to_string(), x => return Response::error(400, &format!("role {x:?}: base or variation")) };
    let scenario = match text(&body["scenario"]) { s if !s.is_empty() => s, _ => text(&v["scenario"]) };
    if scenario.is_empty() { return Response::error(400, "which scenario? the variation names none: choose one to fly it"); }
    if let Err(e) = adcs_sim::config::check_id("scenario", &scenario) { return refused(&e); }
    let lines: Vec<Line> = v["lines"].as_array().map(|a| a.iter().map(|l| Line { key: text(&l["key"]), value: text(&l["value"]), lo: text(&l["lo"]), hi: text(&l["hi"]) }).collect()).unwrap_or_default();
    let base_run = match text(&body["base_run"]) { s if s.is_empty() => None, s => match run_dir_named(&s) { Ok(_) => Some(s), Err(e) => return e } };
    let seed = match &body["seed"] { Value::Null => 1, x => match x.as_u64() { Some(s) => s, None => return Response::error(400, "seed: a whole number") } };
    let mut sets = vec![];
    match &body["duration_s"] {
        Value::Null => {}
        x => match x.as_f64() { Some(d) if d > 0.0 => sets.push(("engine.duration_s".to_string(), d.to_string())), _ => return Response::error(400, "duration_s: a number of seconds above zero") },
    }
    let case_text = match adcs_sim::source::read_to_string(&case_file) { Ok(t) => t, Err(e) => return refused(&e) };
    let d = match derive(&case_text, &base, &lines) { Ok(d) => d, Err(e) => return Response::error(400, &e) };
    let (fsw, oils) = match fsw_named(&body["fsw"]) { Ok(x) => x, Err(e) => return e };
    let is_var = role == "variation";
    let flown_case = match (&d.case_text, is_var) {
        (Some(t), true) => {
            let dir = adcs_sim::store_root().join("variations").join(&id);
            let f = dir.join(format!("{base}.csv"));
            if let Err(e) = std::fs::create_dir_all(&dir).and_then(|_| std::fs::write(&f, t)) { return Response::error(500, &format!("{} could not be written: {e}", f.display())); }
            f
        }
        _ => case_file.clone(),
    };
    if is_var { sets.extend(d.sets.iter().cloned()); }
    let name = format!("{scenario}-{base}-{id}{}", if is_var { "" } else { "-base" });
    let (mut answer, rel, blob) = match fly_one(Flight { scenario: scenario.clone(), case_file: flown_case, fsw, oils, seed, sets, name }) { Ok(x) => x, Err(e) => return e };
    let open = adcs_sim::source::current().ok().flatten().map(|x| x.fingerprint.clone());
    let (_, at) = adcs_sim::fsio::utc_now();
    let tag = json!({"schema": "trinetra-variation-run/1", "id": id, "base": base, "label": v["label"], "scenario": scenario, "role": role,
        "made_on_design": v["design"], "flown_on_design": open, "sha256": v["sha256"], "lines": v["lines"], "at": at,
        "sets": if is_var { d.sets.iter().map(|(k, x)| format!("{k}={x}")).collect::<Vec<_>>() } else { vec![] },
        "case_changes": if is_var { d.case_changes.clone() } else { vec![] }, "not_flown": if is_var { d.not_flown.clone() } else { vec![] },
        "base_run": if is_var { base_run.map(Value::from).unwrap_or(Value::Null) } else { Value::Null },
        "fsw_config_fnv": format!("{:016x}", adcs_sim::store::fnv(&blob)), "fsw_config_bytes": blob.len()});
    let f = adcs_sim::store_root().join(&rel).join("variation.json");
    if let Err(e) = std::fs::write(&f, serde_json::to_string_pretty(&tag).unwrap_or_default()) { return Response::error(500, &format!("{} could not be written: {e}", f.display())); }
    answer["variation"] = tag;
    Response::json(200, &answer)
}

#[cfg(test)]
mod t {
    use super::*;

    const CASE: &str = "section,key,label,unit,value,lo,hi,level,note\n\
meta,meta.case_id,Case id,,c1,,,,\n\
req,req.ape,APE,Degree,10.0,,,,\"stated, by the user\"\n\
orbit,orbit.alt,Altitude,Kilometre,550.0,,,,\"a \"\"quoted\"\" note\"\n";

    fn line(k: &str, v: &str, lo: &str, hi: &str) -> Line { Line { key: k.into(), value: v.into(), lo: lo.into(), hi: hi.into() } }

    #[test]
    fn csv_fields_round_trip_with_their_quotes() {
        assert_eq!(csv_split("a,\"b, c\",\"d \"\"e\"\"\","), vec!["a", "b, c", "d \"e\"", ""]);
        for l in CASE.lines() { assert_eq!(csv_join(&csv_split(l)), l, "{l}"); }
    }

    #[test]
    fn case_rows_go_into_a_case_of_its_own_settings_onto_the_run_and_nodes_are_named() {
        let d = derive(CASE, "c1", &[line("req.ape", "0.3", "", ""), line("orbit.alt", "520", "500", "560"), line("fsw.rw_bandwidth", "0.5", "", ""),
            line("engine.density_scale", "1.5", "", ""), line("kpi_verdict_confidence", "0.9", "", "")]).unwrap();
        let text = d.case_text.expect("the case changes");
        let rows: Vec<Vec<String>> = text.lines().map(csv_split).collect();
        let row = |k: &str| rows.iter().find(|r| r[1] == k).unwrap().clone();
        assert_eq!(row("req.ape")[4], "0.3");
        assert_eq!(row("req.ape")[8], "stated, by the user", "the rest of the row is kept");
        assert_eq!(&row("orbit.alt")[4..7], &["520", "500", "560"]);
        assert_eq!(row("orbit.alt")[8], "a \"quoted\" note");
        assert_eq!(text.lines().next().unwrap(), CASE.lines().next().unwrap());
        assert_eq!(text.lines().nth(1).unwrap(), CASE.lines().nth(1).unwrap(), "a row it does not change is the same text");
        assert_eq!(d.sets, vec![("fsw.rw_bandwidth".to_string(), "0.5".to_string()), ("engine.density_scale".to_string(), "1.5".to_string())]);
        assert_eq!(d.case_changes.len(), 2);
        assert_eq!(d.case_changes[1]["key"], "orbit.alt");
        assert_eq!(d.not_flown.len(), 1);
        assert_eq!(d.not_flown[0]["key"], "kpi_verdict_confidence");
        assert!(d.not_flown[0]["why"].as_str().unwrap().contains("not the run"));
    }

    #[test]
    fn a_variation_of_settings_only_flies_the_case_itself() {
        let d = derive(CASE, "c1", &[line("fsw.rw_bandwidth", "1", "", "")]).unwrap();
        assert!(d.case_text.is_none() && d.case_changes.is_empty());
    }

    #[test]
    fn what_a_variation_cannot_be_is_refused_by_name() {
        for (ls, why) in [(vec![line("meta.case_id", "x", "", "")], "meta.case_id"), (vec![line("fsw.rw_bandwidth", "1", "0", "")], "range"),
                          (vec![line("req.ape", "1", "", ""), line("req.ape", "2", "", "")], "twice"), (vec![line("req.ape", "", "", "")], "changes nothing"),
                          (vec![line("a b", "1", "", "")], "not a key"), (vec![], "changes nothing"), (vec![line("orbit.alt", "600", "500", "560")], "outside its range"),
                          (vec![line("orbit.alt", "", "560", "500")], "above")] {
            let e = derive(CASE, "c1", &ls).err().unwrap_or_default();
            assert!(e.contains(why), "{why}: {e:?}");
        }
    }
}
