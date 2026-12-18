//! The engine for the page (S8.14 in docs/S8_INVENTORY.md; decision D2): one flight of a design's case, the plant, the environment
//! and the orbit with the Rust flight software in the loop, as `adcs run` flies it, from the rows of a design database the page has
//! read. Built for wasm32-unknown-unknown it is the engine apps/TRI-NETRA.html carries (tools/engine_wasm.py); built natively it
//! flies the same request, so a test holds the one to the other and both to `adcs run` (tests/test_engine_wasm.py).
//!
//! The request (JSON): `{design: {file, meta: {key: value}, inputs: [[path, fingerprint, body as base64]], cases: [[case id, line]]},
//! scenario, case?, fsw, seed, duration_s?, set?: {key: value}}`: the design as its `meta`, `engine_input` and `design_case` rows
//! hold it (checked as `Design::open` checks a database: its format, toolbox and application, every input to its fingerprint), the
//! flight as `adcs run SCENARIO [--case C] --fsw F --seed N --set K=V ... --set engine.duration_s=D` takes it.
//!
//! The answer (JSON): `{ok: true, scenario, case, case_title, product, seed, duration_s, dt_s, epoch_utc, fsw: {impl, build_id},
//! design, design_version, engine, algorithms, metrics, mode_log, channels, channels_csv, rows, bits}` -- the metrics as the manifest holds them,
//! channels.csv's text as `adcs run` writes it, and `bits`, a fingerprint (FNV-1a 64) over every recorded double's bits, channel by
//! channel; or `{ok: false, kind, error}`, the engine's refusal or failure by name. What the page cannot fly is refused here by name:
//! the C flight software (not compiled in; adcs_fsw_abi::C_NOT_IN_WASM), a soft-OILS or OBC target, a precision orbit outside the
//! DE440 records the design carries (adcs_sim::pop_slice_refusal). Nothing is written anywhere: the page keeps the run itself.
//!
//! S8.15b: the answer also holds the run's `manifest` (`rec::manifest_value`, manifest.json but its provenance, which reads the
//! clock), its `figures` ([{name, title, svg}]) and its report (`report_html`, `report_pdf` as base64), drawn by adcs-plot from that
//! manifest and the channels.csv text above, as the installed application (`/v1/figures`, `/v1/report`) and `adcs report` draw them.
//!
//! Built for WebAssembly, the arithmetic is IEEE 754 as natively (and sqrt, fused multiply-add and powi give the same bits), but the
//! transcendental functions (sin, cos, exp, ln, atan2, powf, asin, acos, tan, atan, sinh, hypot ...) come from Rust's port of musl's
//! libm, not the host's (glibc natively), and differ from it in the last bit on some inputs. A flight in a page is therefore a flight
//! on another libm, as DR-vv-003 states it: verdicts equal, every metric within its stated relative tolerance, not bit for bit.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use adcs_fsw_abi::Impl;
use adcs_sim::source::Design;
use adcs_sim::{config::Config, data_root, flight, metrics, rec, run, Error};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::Path;

/// What a page flies: the Rust flight software, in the engine's process. Anything else is refused by name.
fn flight_software(s: &str) -> Result<Impl, Error> {
    match s {
        "rust" | "Rust" | "rs" => Ok(Impl::Rust),
        "c" | "C" => Err(Error::refused(adcs_fsw_abi::C_NOT_IN_WASM)),
        x => Err(Error::refused(format!("flight software {x:?}: the engine in a page flies the Rust flight software (rust); the C flight software, \
            soft OILS on the emulated flight computer (QEMU) and an OBC on a link fly in the installed application (TRI-NETRA)"))),
    }
}

/// Standard base64 (RFC 4648, with padding), as the page's btoa writes it.
pub fn base64_decode(s: &str) -> Result<Vec<u8>, String> {
    let val = |c: u8| -> Result<u32, String> {
        Ok(match c { b'A'..=b'Z' => c - b'A', b'a'..=b'z' => c - b'a' + 26, b'0'..=b'9' => c - b'0' + 52, b'+' => 62, b'/' => 63,
            _ => return Err(format!("not base64: byte {c:#04x}")) } as u32)
    };
    let b: Vec<u8> = s.bytes().filter(|c| !c.is_ascii_whitespace()).collect();
    if b.len() % 4 != 0 { return Err(format!("not base64: {} characters, not a multiple of 4", b.len())); }
    let mut out = Vec::with_capacity(b.len() / 4 * 3);
    for q in b.chunks(4) {
        let pad = q.iter().rev().take_while(|c| **c == b'=').count();
        if pad > 2 { return Err("not base64: too much padding".into()); }
        let mut n = 0u32;
        for (i, c) in q.iter().enumerate() { n |= if i >= 4 - pad { 0 } else { val(*c)? } << (18 - 6 * i); }
        out.extend_from_slice(&[(n >> 16) as u8, (n >> 8) as u8, n as u8][..3 - pad]);
    }
    Ok(out)
}

/// Standard base64 (RFC 4648, with padding), as the page's atob reads it.
pub fn base64_encode(b: &[u8]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(b.len().div_ceil(3) * 4);
    for q in b.chunks(3) {
        let n = (q[0] as u32) << 16 | (*q.get(1).unwrap_or(&0) as u32) << 8 | *q.get(2).unwrap_or(&0) as u32;
        for i in 0..4 { out.push(if i <= q.len() { A[(n >> (18 - 6 * i) & 63) as usize] as char } else { '=' }); }
    }
    out
}

/// FNV-1a 64 over every channel's name and every value's bits (little-endian), channel by channel: two runs with the same
/// fingerprint recorded the same doubles, bit for bit.
pub fn bits(cols: &[(String, Vec<f64>)]) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    let mut eat = |b: &[u8]| for x in b { h ^= *x as u64; h = h.wrapping_mul(0x100000001b3); };
    for (name, v) in cols {
        eat(name.as_bytes());
        eat(&[0]);
        for x in v { eat(&x.to_bits().to_le_bytes()); }
    }
    format!("{h:016x}")
}

fn design(req: &Value) -> Result<Design, Error> {
    let d = &req["design"];
    let bad = |m: &str| Error::refused(format!("the request's design: {m}"));
    let file = d["file"].as_str().unwrap_or("the design opened in the page");
    let meta: BTreeMap<String, String> = d["meta"].as_object().ok_or_else(|| bad("no meta"))?.iter()
        .map(|(k, v)| (k.clone(), v.as_str().map(String::from).unwrap_or_else(|| if v.is_null() { String::new() } else { v.to_string() }))).collect();
    let mut inputs = vec![];
    for r in d["inputs"].as_array().ok_or_else(|| bad("no inputs"))? {
        let (p, fp, b) = (r[0].as_str(), r[1].as_str(), r[2].as_str());
        let (Some(p), Some(b)) = (p, b) else { return Err(bad("an input row is not [path, fingerprint, base64 body]")) };
        inputs.push((p.to_string(), fp.unwrap_or_default().to_string(), base64_decode(b).map_err(|e| bad(&format!("{p}: {e}")))?));
    }
    let mut cases = vec![];
    for r in d["cases"].as_array().ok_or_else(|| bad("no cases"))? {
        let (Some(c), Some(l)) = (r[0].as_str(), r[1].as_str()) else { return Err(bad("a case row is not [case id, line]")) };
        cases.push((c.to_string(), l.to_string()));
    }
    Design::from_rows(Path::new(file), &meta, inputs, cases)
}

fn text(v: &Value) -> String { v.as_str().map(String::from).unwrap_or_else(|| v.to_string()) }

/// One flight, as described at the top. The design is the one the engine reads from for the rest of this process.
pub fn fly(req: &Value) -> Result<Value, Error> {
    let fsw = flight_software(req["fsw"].as_str().unwrap_or("rust"))?;
    adcs_sim::source::use_design(Some(design(req)?));
    let scenario = req["scenario"].as_str().filter(|s| !s.is_empty()).ok_or_else(|| Error::refused("the request names no scenario"))?;
    let seed = match &req["seed"] {
        Value::Null => 1,
        v => v.as_u64().ok_or_else(|| Error::refused(format!("seed {v}: a whole number, 0 or more")))?,
    };
    let mut set: Vec<(String, String)> = req["set"].as_object().map(|o| o.iter().map(|(k, v)| (k.clone(), text(v))).collect()).unwrap_or_default();
    match &req["duration_s"] {
        Value::Null => {}
        v => set.push(("engine.duration_s".into(), text(v))),
    }
    let root = data_root();
    let case = flight::case_file(&root, scenario, req["case"].as_str())?;
    let c = Config::build(&root, scenario, &case, seed, &set)?;
    let r = run::run(&c, &run::Opts { fsw, quiet: true, realtime: false, oils: None })?;
    let d = metrics::derive(&c, &r);
    let ms = metrics::evaluate(&c, &r, &d);
    let cols = rec::channels(&r, &d);
    let des = adcs_sim::source::current()?;
    let csv = rec::channels_csv(&cols);
    // the figures and the report, from the manifest and channels.csv's text as the installed application reads them from the store
    let mut man = rec::manifest_value(&c, &r, &ms);
    man["inputs"] = json!({"overrides": c.overrides.iter().map(|(k, v)| format!("{k}={v}")).collect::<Vec<_>>(),
                           "design": des.as_ref().map(|d| json!({"fingerprint": d.fingerprint, "version": d.version, "toolbox": d.toolbox}))});
    let ch = adcs_plot::Channels::parse(&csv).map_err(|e| Error::run(format!("channels.csv: {e}")))?;
    let figs = adcs_plot::run_figures(&man, &ch, true);
    let report_html = adcs_plot::report_html(&man, &figs);
    let report_pdf = base64_encode(&adcs_plot::report_pdf(&man, &figs));
    let figures: Vec<Value> = figs.iter().map(|(n, f)| json!({"name": n, "title": f.title.lines().last().unwrap_or(""), "svg": f.to_svg()})).collect();
    Ok(json!({
        "ok": true, "scenario": c.id, "case": c.case.id, "case_title": c.case.title, "product": c.dev.id, "seed": c.seed,
        "duration_s": c.duration_s, "dt_s": c.dt, "epoch_utc": c.epoch_utc, "set": set,
        "fsw": {"impl": rec::impl_label(&r.fsw_impl), "build_id": r.fsw_build},
        "design": des.as_ref().map(|d| d.fingerprint.clone()), "design_version": des.as_ref().and_then(|d| d.version.clone()),
        "engine": adcs_sim::ENGINE, "algorithms": c.alg, "metrics": ms,
        "mode_log": r.mode_log.iter().map(|(t, m)| json!({"t": t, "mode": m})).collect::<Vec<_>>(),
        "channels": cols.iter().map(|c| c.0.clone()).collect::<Vec<_>>(), "rows": r.rows.len(),
        "bits": bits(&cols), "channels_csv": csv, "wall_s": r.wall_s,
        "manifest": man, "figures": figures, "report_html": report_html, "report_pdf": report_pdf,
    }))
}

/// [`fly`] on the request's text, its answer as text: `{ok: false, kind, error}` for a request that is not JSON or a flight
/// the engine refuses or fails.
pub fn fly_text(req: &str) -> String {
    let out = serde_json::from_str::<Value>(req).map_err(|e| Error::refused(format!("the request is not JSON: {e}"))).and_then(|r| fly(&r));
    match out {
        Ok(v) => v.to_string(),
        Err(e) => json!({"ok": false, "kind": format!("{:?}", e.kind), "error": e.message()}).to_string(),
    }
}

// ---------------- the WebAssembly face: the page puts the request in memory it asks for, and reads the answer ----------------
#[cfg(target_arch = "wasm32")]
mod face {
    use std::sync::Mutex;
    static OUT: Mutex<Vec<u8>> = Mutex::new(Vec::new());
    static PANIC: Mutex<Vec<u8>> = Mutex::new(Vec::new());

    /// `n` bytes for the request; the page writes it there and hands it to [`tn_fly`], which takes it back.
    #[no_mangle]
    pub extern "C" fn tn_alloc(n: usize) -> *mut u8 {
        let mut v = Vec::<u8>::with_capacity(n.max(1));
        let p = v.as_mut_ptr();
        std::mem::forget(v);
        p
    }

    /// Fly the request of `n` bytes at `p` (from [`tn_alloc`]); the answer's length (read it at [`tn_out`]).
    /// # Safety
    /// `p` is what tn_alloc(n) gave, holding `n` bytes, and is not used again.
    #[no_mangle]
    pub unsafe extern "C" fn tn_fly(p: *mut u8, n: usize) -> usize {
        std::panic::set_hook(Box::new(|info| {
            let what = info.payload().downcast_ref::<&str>().map(|s| s.to_string())
                .or_else(|| info.payload().downcast_ref::<String>().cloned()).unwrap_or_else(|| "an internal error".into());
            let at = info.location().map(|l| format!(" ({}:{})", l.file(), l.line())).unwrap_or_default();
            *PANIC.lock().unwrap_or_else(|e| e.into_inner()) = format!("{what}{at}").into_bytes();
        }));
        let req = Vec::from_raw_parts(p, n, n.max(1));
        let out = super::fly_text(&String::from_utf8_lossy(&req)).into_bytes();
        let len = out.len();
        *OUT.lock().unwrap_or_else(|e| e.into_inner()) = out;
        len
    }

    /// Where the last answer is.
    #[no_mangle]
    pub extern "C" fn tn_out() -> *const u8 { OUT.lock().unwrap_or_else(|e| e.into_inner()).as_ptr() }

    /// The internal error that stopped the engine (the instance is then spent), and its length at [`tn_panic_len`].
    #[no_mangle]
    pub extern "C" fn tn_panic() -> *const u8 { PANIC.lock().unwrap_or_else(|e| e.into_inner()).as_ptr() }
    #[no_mangle]
    pub extern "C" fn tn_panic_len() -> usize { PANIC.lock().unwrap_or_else(|e| e.into_inner()).len() }
}

#[cfg(test)]
mod t {
    use super::*;
    #[test]
    fn base64_reads_what_btoa_writes() {
        assert_eq!(base64_decode("").unwrap(), b"");
        assert_eq!(base64_decode("TQ==").unwrap(), b"M");
        assert_eq!(base64_decode("TWE=").unwrap(), b"Ma");
        assert_eq!(base64_decode("TWFu").unwrap(), b"Man");
        assert_eq!(base64_decode("AP8=").unwrap(), [0u8, 255]);
        assert!(base64_decode("TWF").unwrap_err().contains("multiple of 4"));
        assert!(base64_decode("TW*u").unwrap_err().contains("not base64"));
    }
    #[test]
    fn base64_writes_what_atob_reads() {
        for (b, s) in [(&b""[..], ""), (b"M", "TQ=="), (b"Ma", "TWE="), (b"Man", "TWFu"), (&[0u8, 255][..], "AP8=")] { assert_eq!(base64_encode(b), s); }
        let all: Vec<u8> = (0..=255u8).cycle().take(1000).collect();
        assert_eq!(base64_decode(&base64_encode(&all)).unwrap(), all);
    }
    #[test]
    fn the_bits_fingerprint_sees_one_bit() {
        let a = vec![("x".to_string(), vec![1.0, 2.0])];
        let b = vec![("x".to_string(), vec![1.0, f64::from_bits(2.0f64.to_bits() + 1)])];
        assert_ne!(bits(&a), bits(&b));
        assert_eq!(bits(&a), bits(&a.clone()));
    }
    #[test]
    fn the_c_flight_software_and_an_obc_are_refused_by_name() {
        let e = flight_software("c").unwrap_err();
        assert!(e.message().contains("C flight software") && e.message().contains("installed application"), "{}", e.message());
        let e = flight_software("qemu").unwrap_err();
        assert!(e.message().contains("QEMU") && e.message().contains("installed application"), "{}", e.message());
        assert_eq!(flight_software("rust").unwrap(), Impl::Rust);
    }
    #[test]
    fn a_request_that_is_not_json_or_has_no_design_is_refused() {
        let v: Value = serde_json::from_str(&fly_text("{")).unwrap();
        assert_eq!(v["ok"], false);
        assert!(v["error"].as_str().unwrap().contains("not JSON"));
        let v: Value = serde_json::from_str(&fly_text(r#"{"scenario": "detumble_ais", "fsw": "rust"}"#)).unwrap();
        assert!(v["error"].as_str().unwrap().contains("the request's design: no meta"), "{v}");
    }
}
