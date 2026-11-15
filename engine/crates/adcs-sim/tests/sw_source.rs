//! S12.9a (P1, T6/E9; DR-env-004, owner question 8, the developer's proposal, unsigned): which indices the precision orbit's density
//! takes is a stated env node, env_sw_source: 0 the manual values (the default), 1 the dated CelesTrak SW-All table, 2 JB2008's
//! SET indices; `--set engine.sw_source=manual|dated|jb2008` chooses another for a run. Before: the loop flew the manual indices
//! only (adcs-pop's World held `sw_manual` alone, JB2008 returned MissingDriver) and no run could be dated.
use adcs_fsw_abi::Impl;
use adcs_pop::gen::swindex as swi;
use adcs_sim::config::Config;
use adcs_sim::run::{self, Truth};
use std::path::PathBuf;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils") }

fn build(overrides: &[(&str, &str)]) -> Result<Config, adcs_sim::error::Error> {
    let r = root();
    let ov: Vec<(String, String)> = overrides.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect();
    Config::build(&r, "fine_hold_img", &r.join("cases/ais_img_3u.csv"), 3, &ov)
}

/// The days to add to the case's epoch to start at a UTC Julian date.
fn days_to(jd: f64) -> String { format!("{}", jd - build(&[]).unwrap().jd0) }

const JD_2025_01_10_12H: f64 = 2460686.0;     // 2025-01-10 12:00 UTC
const JD_2025_07_20_12H: f64 = 2460877.0;     // 2025-07-20 12:00 UTC, the last observed day of SW-All
const JD_2026_05_01_00H: f64 = 2461161.5;     // 2026-05-01 0 h UTC, inside JB2008's SET indices

#[test]
fn the_manual_indices_are_the_default() {
    let c = build(&[]).unwrap();
    assert_eq!(c.sw_source, swi::SWSOURCE_MANUAL, "env_sw_source states 0");
    assert_eq!((c.f107, c.kp), (130.0, 2.0));
    for (k, v) in [("manual", swi::SWSOURCE_MANUAL), ("dated", swi::SWSOURCE_DATED), ("jb2008", swi::SWSOURCE_JB2008)] {
        // the case's own epoch (2027) is past both tables: only the manual source holds it
        let r = build(&[("engine.sw_source", k)]);
        if v == swi::SWSOURCE_MANUAL { assert_eq!(r.unwrap().sw_source, v); } else { assert!(r.is_err(), "{k} at the case's epoch"); }
    }
    let e = build(&[("engine.sw_source", "wrong")]).err().unwrap().to_string();
    assert!(e.contains("manual | dated | jb2008"), "{e}");
}

#[test]
fn a_run_outside_the_tables_is_refused_by_name() {
    // the case's epoch, 2027: past SW-All's last observed day and past JB2008's SET indices
    let e = build(&[("engine.sw_source", "dated")]).err().unwrap().to_string();
    assert!(e.contains("engine.sw_source = dated") && e.contains("dated_past_observed_end"), "{e}");
    let e = build(&[("engine.sw_source", "jb2008")]).err().unwrap().to_string();
    assert!(e.contains("engine.sw_source = jb2008") && e.contains("jb_past_indices"), "{e}");
    // a run that begins on the last observed day and ends on the next one is refused as well
    let c = build(&[("engine.sw_source", "dated"), ("engine.epoch_days", &days_to(JD_2025_07_20_12H - 0.25)), ("engine.duration_s", "600")]).unwrap();
    assert_eq!(c.epoch_utc[..3], [2025.0, 7.0, 20.0]);
    let e = build(&[("engine.sw_source", "dated"), ("engine.epoch_days", &days_to(JD_2025_07_20_12H + 0.49)), ("engine.duration_s", "3600")]).err().unwrap().to_string();
    assert!(e.contains("dated_past_observed_end"), "{e}");
    // and one before the table's first usable day
    let e = build(&[("engine.sw_source", "dated"), ("engine.epoch_days", &days_to(2458849.5))]).err().unwrap().to_string();   // 2020-01-01
    assert!(e.contains("dated_before_table"), "{e}");
    // the fast orbit takes no indices
    let e = build(&[("engine.sw_source", "dated"), ("engine.orbit", "fast"), ("engine.epoch_days", &days_to(JD_2025_01_10_12H))]).err().unwrap().to_string();
    assert!(e.contains("fast orbit"), "{e}");
}

fn density_at_start(c: &Config) -> (f64, f64) {
    let (mut orb, _) = Truth::new(c).unwrap();
    let (r, v) = orb.state(0.0).unwrap();
    let rho_env = orb.env(0.0, c.jd0, &r, &v, &adcs_sim_core::field::gh(adcs_sim_core::time::decyear(c.jd0)), c.igrf_nmax, None).rho;
    let rho_world = match &mut orb { Truth::Pop(o) => o.world.accel(0.0, &r, &v).unwrap().3.unwrap().rho, _ => unreachable!() };
    (rho_env, rho_world)
}

#[test]
fn the_dated_source_reaches_the_loops_density() {
    let day = days_to(JD_2025_01_10_12H);
    let manual = build(&[("engine.epoch_days", &day)]).unwrap();
    let dated = build(&[("engine.epoch_days", &day), ("engine.sw_source", "dated")]).unwrap();
    assert_eq!(dated.epoch_utc[..3], [2025.0, 1.0, 10.0]);
    let (m_env, m_world) = density_at_start(&manual);
    let (d_env, d_world) = density_at_start(&dated);
    assert!((m_env / m_world - 1.0).abs() < 1e-12 && (d_env / d_world - 1.0).abs() < 1e-12);
    // the January 2025 flux (F10.7 162 the day before, mean 191) against the manual 130: denser by about 2
    assert!(d_env / m_env > 1.5 && d_env / m_env < 3.0, "dated / manual = {}", d_env / m_env);
    // a short run flies it and says so
    let c = build(&[("engine.epoch_days", &day), ("engine.sw_source", "dated"), ("engine.duration_s", "30")]).unwrap();
    let rec = run::run(&c, &run::Opts { fsw: Impl::Rust, quiet: true, realtime: false, oils: None }).unwrap();
    assert!(rec.rows.iter().all(|r| r.rho.is_finite() && r.rho > 0.0));
    assert!((rec.rows[0].rho / d_env - 1.0).abs() < 1e-9);
}

#[test]
fn jb2008_reaches_the_loops_density() {
    let day = days_to(JD_2026_05_01_00H);
    let manual = build(&[("engine.epoch_days", &day)]).unwrap();
    let jb = build(&[("engine.epoch_days", &day), ("engine.sw_source", "jb2008")]).unwrap();
    let (m_env, _) = density_at_start(&manual);
    let (j_env, j_world) = density_at_start(&jb);
    assert!((j_env / j_world - 1.0).abs() < 1e-12);
    assert!(j_env.is_finite() && j_env > 0.0 && j_env != m_env, "jb2008 {j_env}, manual {m_env}");
    // JB2008 and DTM2020 are two models of the same air: within a factor of 3 of each other at 550 km
    assert!(j_env / m_env > 0.3 && j_env / m_env < 3.0, "jb2008 / dtm2020 = {}", j_env / m_env);
}
