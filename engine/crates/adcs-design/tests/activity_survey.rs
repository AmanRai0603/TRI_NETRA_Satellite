//! S12.9b (P6; DR-env-003, owner question 2, the developer's proposal, unsigned): the sizing survey's solar activity is a level of
//! env's one activity table: its high entry carries the table's Ap (Kp 5) and not Kp 2, and the survey always flies the precision
//! orbit, whose density is DTM2020. Before: the high survey was F10.7 250 with Kp 2 and the low one 65; on the precision orbit the
//! aerodynamic torque's peak moved by 4 % between them (4.105e-7 and 4.273e-7 N m), and on the fast orbit (exponential density,
//! no F10.7) by none.
use adcs_design::{demand, survey_sets, Knobs};
use std::path::PathBuf;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils") }

#[test]
fn a_survey_carries_the_levels_f107_mean_kp_and_ap_and_always_the_precision_orbit() {
    let s = survey_sets(91.3, 250.0, 250.0, 5.0, 45.0);
    let get = |k: &str| s.iter().find(|(n, _)| n == k).map(|(_, v)| v.as_str());
    assert_eq!(get("engine.orbit"), Some("pop"));
    assert_eq!((get("engine.f107"), get("engine.f107a"), get("engine.kp"), get("engine.ap")), (Some("250"), Some("250"), Some("5"), Some("45")));
    assert_eq!(get("engine.epoch_days"), Some("91.3"));
}

/// The survey's density at the first sample, as its own orbit gives it, and DTM2020's at that place with the stated indices
/// (computed independently from the World's own probe point).
fn density_at_start(sets: &[(String, String)]) -> (f64, f64, adcs_pop::atmos::Geo) {
    let c = adcs_design::survey_config(&root(), &root().join("cases/ais_3u.csv"), sets).unwrap();
    assert_eq!(c.orbit_model, "pop");
    let (mut orb, _) = adcs_sim::run::Truth::new(&c).unwrap();
    let (r, v) = orb.state(0.0).unwrap();
    match &mut orb {
        adcs_sim::run::Truth::Pop(o) => { let i = o.world.accel(0.0, &r, &v).unwrap().3.unwrap(); (i.rho, c.f107, i.geo) }
        _ => unreachable!(),
    }
}

fn dtm(geo: &adcs_pop::atmos::Geo, f107: f64, kp: f64) -> f64 {
    use adcs_pop::atmos::{self, dtm2020::KpIn, AtmosDrivers, AtmosModel};
    let sw = adcs_pop::spaceweather::SpaceWeather { f107, f107a: f107, kp: KpIn::Scalar(kp), ap: 0.0, ap3: 0.0, aph: [0.0; 7], f107_today: f107,
        origin: adcs_pop::spaceweather::SwOrigin::Manual, aph_source: "", f107_lag: None };
    atmos::density(AtmosModel::Dtm2020, geo, &AtmosDrivers::Sw(&sw)).unwrap().rho
}

#[test]
fn the_high_survey_is_denser_than_the_low_one_by_the_dtm2020_density_ratio_of_the_levels() {
    // the aerodynamic torque is linear in the density at one place and attitude, so its peak rises by this ratio
    let low = density_at_start(&survey_sets(0.0, 70.0, 70.0, 0.0, 0.0));
    let high = density_at_start(&survey_sets(0.0, 250.0, 250.0, 5.0, 45.0));
    let want = dtm(&high.2, 250.0, 5.0) / dtm(&low.2, 70.0, 0.0);
    let got = high.0 / low.0;
    println!("survey density, high / low: {got} (DTM2020 at the levels: {want}); before, F10.7 250 / 65 with Kp 2: {}",
             dtm(&high.2, 250.0, 2.0) / dtm(&low.2, 65.0, 2.0));
    assert!((got / want - 1.0).abs() < 1e-3, "{got} against {want}");
    assert!(got > 5.0);
    // before: the activity moved the density by F10.7 alone, with Kp 2 held
    assert!(got > 1.3 * dtm(&high.2, 250.0, 2.0) / dtm(&low.2, 65.0, 2.0));
}

#[test]
fn the_sweep_is_the_tables_low_and_high_levels() {
    // the shipped case states none of the lines the sizing needs (S12.12): the fixture states them
    let d = demand(&root(), &PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/data/ais_3u_stated.csv"), &Knobs::default()).unwrap();
    assert_eq!(d.sweep.len(), 8);
    let f = |i: usize, k: &str| d.sweep[i][k].as_f64().unwrap();
    for i in 0..8 {
        let high = i % 2 == 1;
        // the activity table's low and high levels (F10.7 70 and 250, Ap 0 and 45, Kp 0 and 5), the 81-day mean the same
        let (f107, ap, kp) = if high { (250.0, 45.0, 5.0) } else { (70.0, 0.0, 0.0) };
        assert_eq!((f(i, "f107"), f(i, "f107a"), f(i, "ap"), f(i, "kp")), (f107, f107, ap, kp), "survey {i}");
    }
}
