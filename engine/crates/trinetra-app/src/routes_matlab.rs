//! The MATLAB screen's routes in the installed app (docs/PLAN_3_0.md A6; workstream A's own file, §4.3).
//!
//!   GET  /v1/matlab/run?run=RUN       a run of the store as the screen takes it to the twin and compares the twin's run against:
//!                                     its whole manifest (what was flown: scenario, case, seed, duration, the settings, the
//!                                     metrics), as the engine wrote it
//!   POST /v1/matlab/import {dir}      the MATLAB twin's result folder on this computer (asils.result.save writes it:
//!                                     manifest.json, channels.csv, ...): its manifest, and its channels' header and row count;
//!                                     a folder without a manifest, or whose manifest is not the twin's (its engine is not
//!                                     asils-...), is refused by name
//!
//! The export (the twin-layout files and the MATLAB lines) is made in the page from the open design (design/js/matlab.js), so
//! it is the same installed and as a page; only reading a folder by its path, and a kept run's manifest, need the app.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::http::{Request, Response};
use crate::routes::run_dir_named;
use serde_json::{json, Value};
use std::path::Path;

pub fn route(r: &Request) -> Response {
    let out = match (r.method.as_str(), r.path.as_str()) {
        ("GET", "/v1/matlab/run") => {
            let run = r.query.split('&').find_map(|kv| kv.strip_prefix("run=")).map(decode).unwrap_or_default();
            match run_dir_named(&run) {
                Ok(d) => manifest(&d).map(|m| json!({"ok": true, "run": run, "manifest": m})),
                Err(e) => return e,
            }
        }
        ("POST", "/v1/matlab/import") => match serde_json::from_slice::<Value>(&r.body) {
            Ok(b) => import(b["dir"].as_str().unwrap_or("")),
            Err(_) => return Response::error(400, "the request is not JSON"),
        },
        _ => return Response::error(404, "no such page"),
    };
    match out {
        Ok(v) => Response::json(200, &v),
        Err(e) => Response::error(400, &e),
    }
}

fn manifest(d: &Path) -> Result<Value, String> {
    let p = d.join("manifest.json");
    let s = std::fs::read_to_string(&p).map_err(|_| format!("{}: no manifest.json (a run folder holds one)", d.display()))?;
    serde_json::from_str(&s).map_err(|e| format!("{}: not JSON ({e})", p.display()))
}

/// The twin's result folder: its manifest (refused unless the twin wrote it) and its channels' header and row count.
fn import(dir: &str) -> Result<Value, String> {
    if dir.trim().is_empty() {
        return Err("name the twin's result folder (the folder asils.result.save wrote, with manifest.json in it)".into());
    }
    let d = Path::new(dir.trim());
    if !d.is_dir() {
        return Err(format!("{}: no such folder", d.display()));
    }
    let m = manifest(d)?;
    let engine = m["engine"].as_str().unwrap_or("");
    if !engine.starts_with("asils-") {
        return Err(format!("{}: its manifest is not the MATLAB twin's (engine {engine:?}): bring back the folder the twin wrote", d.display()));
    }
    if !m["metrics"].is_array() && !m["metrics"].is_object() {
        return Err(format!("{}: its manifest holds no metrics", d.display()));
    }
    let ch = std::fs::read_to_string(d.join("channels.csv")).ok().map(|t| {
        let mut lines = t.lines();
        let header: Vec<&str> = lines.next().unwrap_or("").split(',').collect();
        json!({"header": header, "rows": lines.filter(|l| !l.trim().is_empty()).count()})
    });
    Ok(json!({"ok": true, "dir": d.display().to_string(), "manifest": m, "channels": ch.unwrap_or(Value::Null)}))
}

/// A query value, %-decoded ('+' is a space).
fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'%' if i + 2 < b.len() => {
                match u8::from_str_radix(&s[i + 1..i + 3], 16) { Ok(x) => { out.push(x); i += 3; continue; } Err(_) => out.push(b'%') }
            }
            b'+' => out.push(b' '),
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod t {
    use super::*;

    fn req(method: &str, path: &str, query: &str, body: &str) -> Request {
        Request { method: method.into(), path: path.into(), query: query.into(), headers: vec![], body: body.as_bytes().to_vec() }
    }
    fn body(r: &Response) -> Value { serde_json::from_slice(&r.body).unwrap_or(Value::Null) }

    #[test]
    fn a_twin_folder_is_read_and_anything_else_refused_by_name() {
        let d = std::env::temp_dir().join(format!("trinetra-matlab-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let imp = |dir: &str| route(&req("POST", "/v1/matlab/import", "", &json!({"dir": dir}).to_string()));
        let r = imp("");
        assert!(r.status == 400 && body(&r)["error"].as_str().unwrap_or("").contains("name the twin's result folder"), "{:?}", body(&r));
        let r = imp(d.join("nowhere").to_str().unwrap());
        assert!(r.status == 400 && body(&r)["error"].as_str().unwrap_or("").contains("no such folder"));
        let r = imp(d.to_str().unwrap());
        assert!(r.status == 400 && body(&r)["error"].as_str().unwrap_or("").contains("no manifest.json"));
        std::fs::write(d.join("manifest.json"), r#"{"engine": "adcs-engine-rs/1.0.0", "metrics": []}"#).unwrap();
        let r = imp(d.to_str().unwrap());
        assert!(r.status == 400 && body(&r)["error"].as_str().unwrap_or("").contains("not the MATLAB twin's"), "an engine run is not the twin's");
        std::fs::write(d.join("manifest.json"), r#"{"engine": "asils-1.0.0 (adcs-case/1)", "scenario": "detumble_ais", "metrics": [{"id": "power_mean", "value": 1.5}]}"#).unwrap();
        std::fs::write(d.join("channels.csv"), "t_s,q0\n0,1\n0.2,1\n").unwrap();
        let r = imp(d.to_str().unwrap());
        let b = body(&r);
        assert_eq!(r.status, 200, "{b:?}");
        assert_eq!(b["manifest"]["scenario"], "detumble_ais");
        assert_eq!(b["channels"], json!({"header": ["t_s", "q0"], "rows": 2}));
        assert_eq!(route(&req("POST", "/v1/matlab/import", "", "not json")).status, 400);
        assert_eq!(route(&req("GET", "/v1/matlab/nothing", "", "")).status, 404);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn a_query_value_is_decoded() {
        assert_eq!(decode("app%2Fdetumble_ais_1"), "app/detumble_ais_1");
        assert_eq!(decode("a+b%"), "a b%");
    }
}
