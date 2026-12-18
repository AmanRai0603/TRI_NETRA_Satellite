//! adcs-web REQUEST.json: the page's engine built natively (S8.14). It flies the request the page would hand the engine built for
//! WebAssembly and prints the answer (JSON); exit 1 when the answer is a refusal or a failure. tests/test_engine_wasm.py holds the
//! WebAssembly to it, bit for bit, and it to `adcs run`. Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
fn main() {
    let Some(f) = std::env::args().nth(1) else {
        eprintln!("usage: adcs-web REQUEST.json (the request the page hands the engine; see engine/crates/adcs-web/src/lib.rs)");
        std::process::exit(2);
    };
    let req = match std::fs::read_to_string(&f) {
        Ok(t) => t,
        Err(e) => { eprintln!("adcs-web: {f}: {e}"); std::process::exit(2); }
    };
    let out = adcs_web::fly_text(&req);
    println!("{out}");
    if !out.starts_with(r#"{"ok":true"#) { std::process::exit(1); }
}
