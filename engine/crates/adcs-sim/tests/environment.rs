//! S12.15 (ENV-beta, ENV-storm, ENV-season; owner decisions 23 and 8, the defaults, the developer's proposal, unsigned): a scenario's
//! `environment` block, and the scenarios that use it. The block states the epoch (years after J2000.0, as the case's mission.epoch),
//! the orbit's LTAN [h], F10.7 and its 81-day mean [sfu], Kp and Ap; each is checked against the range the engine models, an unknown
//! key is refused by name, and a key left out keeps the case's or the design's value.
//!
//! The expected values are not the engine's:
//!  - the Sun's place is Meeus's low-precision Sun (Astronomical Algorithms, 2nd ed., ch. 25 and 28), the beta angle is the angle
//!    between the Sun and the orbit's plane for a node at the mean-Sun's right ascension plus 15 deg per hour of LTAN from noon;
//!  - the eclipse fractions 0.223 (ais_3u at its epoch) and 0 (91.3 days later) are the inventory's (docs/S12_INVENTORY.md, ENV-season),
//!    held beside the cylindrical shadow's closed form, acos(sqrt(h^2 + 2 R h)/((R + h) cos beta))/pi;
//!  - the dates of the solstices and equinoxes are the Sun's apparent ecliptic longitude 90, 180, 270 and 0 degrees.
use adcs_sim::config::Config;
use adcs_sim::run::Truth;
use adcs_sim_core::la::*;
use adcs_sim_core::{field, time};
use std::f64::consts::PI;
use std::path::PathBuf;

const D2R: f64 = PI/180.0;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils") }
fn case_file(case: &str) -> PathBuf { root().join("cases").join(format!("{case}.csv")) }

fn build(scen: &str, case: &str, sets: &[(&str, &str)]) -> Result<Config, adcs_sim::Error> {
    let sets: Vec<(String, String)> = sets.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect();
    Config::build(&root(), scen, &case_file(case), 1, &sets)
}

fn refused(scen: &str, case: &str, sets: &[(&str, &str)], says: &[&str]) {
    match build(scen, case, sets) {
        Ok(_) => panic!("{sets:?} was accepted"),
        Err(e) => {
            for s in says { assert!(e.message().contains(s), "{sets:?}: {e:?} does not say {s:?}"); }
            assert_eq!(e.kind, adcs_sim::Kind::Refused, "{sets:?}: refused, not failed");
        }
    }
}

/// Meeus ch. 7, the Gregorian calendar: the Julian date of a date and the hour.
fn jd_of(y: f64, mo: f64, d: f64, h: f64) -> f64 {
    let (y, m) = if mo <= 2.0 { (y - 1.0, mo + 12.0) } else { (y, mo) };
    let a = (y/100.0).floor();
    let b = 2.0 - a + (a/4.0).floor();
    (365.25*(y + 4716.0)).floor() + (30.6001*(m + 1.0)).floor() + d + b - 1524.5 + h/24.0
}

/// The case's epoch unit: Julian years after J2000.0 of a Julian date.
fn years_of(jd: f64) -> f64 { (jd - 2451545.0)/365.25 }

/// Meeus ch. 25 and 28: the Sun's apparent right ascension and declination [rad], the apparent ecliptic longitude [deg], and the mean
/// Sun's right ascension (the mean longitude less the aberration constant) [rad], at a Julian date (UTC taken as TT, 69 s = 3e-3 deg).
fn sun(jd: f64) -> (f64, f64, f64, f64) {
    let t = (jd - 2451545.0)/36525.0;
    let l0 = 280.46646 + 36000.76983*t + 0.0003032*t*t;
    let m = (357.52911 + 35999.05029*t - 0.0001537*t*t)*D2R;
    let c = (1.914602 - 0.004817*t - 0.000014*t*t)*m.sin() + (0.019993 - 0.000101*t)*(2.0*m).sin() + 0.000289*(3.0*m).sin();
    let om = (125.04 - 1934.136*t)*D2R;
    let lam = l0 + c - 0.00569 - 0.00478*om.sin();
    let eps = (23.439291 - 0.0130042*t + 0.00256*om.cos())*D2R;
    let l = lam*D2R;
    let ra = (eps.cos()*l.sin()).atan2(l.cos());
    let dec = (eps.sin()*l.sin()).asin();
    (ra, dec, lam.rem_euclid(360.0), (l0 - 0.0057183)*D2R)
}

/// The beta angle [deg] of a sun-synchronous orbit of inclination inc_deg with its node at ltan_h (mean solar time) at a Julian date.
fn beta(jd: f64, ltan_h: f64, inc_deg: f64) -> f64 {
    let (ra, dec, _, ra_mean) = sun(jd);
    let d_om = ra_mean - ra + (ltan_h - 12.0)*15.0*D2R;       // the node less the true Sun's right ascension
    let i = inc_deg*D2R;
    (i.sin()*dec.cos()*d_om.sin() + dec.sin()*i.cos()).asin()/D2R
}

/// The cylindrical shadow's share of a circular orbit at altitude h [m] and beta [deg].
fn cylinder_fraction(h: f64, beta_deg: f64) -> f64 {
    let re = 6378137.0;
    let x = ((h*h + 2.0*re*h).sqrt()/((re + h)*(beta_deg*D2R).cos())).min(1.0);
    x.acos()/PI
}

const CASES: [(&str, &str, f64); 2] = [("ais", "ais_3u", 6.0), ("img", "ais_img_3u", 10.0)];

#[test]
fn the_block_sets_the_epoch_the_ltan_and_the_activity() {
    let c = build("nadir_hold_ais", "ais_3u", &[("environment.epoch", "27.25"), ("environment.ltan", "10.5"), ("environment.f107", "70"),
        ("environment.f107a", "75"), ("environment.kp", "4"), ("environment.ap", "27")]).unwrap();
    let want = 2451545.0 + 27.25*365.25;
    assert!((c.jd0 - want).abs() < 0.5/86400.0, "jd0 {} against {want}", c.jd0);     // the epoch's seconds are rounded
    assert_eq!(c.ltan_h, 10.5);
    assert_eq!((c.f107, c.f107a, c.kp, c.ap), (70.0, 75.0, 4.0, 27.0));
    // the flight software's epoch moves with the truth's
    assert!((c.params.jd0 - c.jd0).abs() < 1e-9, "the blob's jd0 {} is not the run's {}", c.params.jd0, c.jd0);
}

#[test]
fn a_key_left_out_keeps_the_case_and_the_design() {
    let c = build("nadir_hold_ais", "ais_3u", &[("environment.kp", "4")]).unwrap();
    let d = build("nadir_hold_ais", "ais_3u", &[]).unwrap();
    assert_eq!(c.kp, 4.0);
    assert_eq!((c.jd0, c.ltan_h, c.f107, c.f107a, c.ap), (d.jd0, d.ltan_h, d.f107, d.f107a, d.ap));
    assert_eq!(d.ltan_h, 6.0, "ais_3u's own LTAN");
    assert_eq!((d.f107, d.kp), (130.0, 2.0), "the design's manual default");
}

#[test]
fn the_block_is_read_from_the_scenario_file_and_the_campaign_knobs_move_what_it_states() {
    // a scenario file with the block: engine.* (the campaigns' knobs) is applied after it, as before
    let s: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(root().join("data/scenarios/nadir_hold_ais.json")).unwrap()).unwrap();
    let mut s = s;
    s["environment"] = serde_json::json!({"epoch": 27.25, "ltan": 9.0, "f107": 200.0, "kp": 5.0});
    let dir = std::env::temp_dir().join(format!("trinetra_env_block_{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let f = dir.join("with_block.json");
    std::fs::write(&f, serde_json::to_string_pretty(&s).unwrap()).unwrap();
    let go = |sets: &[(&str, &str)]| {
        let sets: Vec<(String, String)> = sets.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect();
        Config::build(&root(), f.to_str().unwrap(), &case_file("ais_3u"), 1, &sets).unwrap()
    };
    let c = go(&[]);
    assert_eq!((c.ltan_h, c.f107, c.kp), (9.0, 200.0, 5.0));
    let base = c.jd0;
    let d = go(&[("engine.epoch_days", "10"), ("engine.ltan_h", "7"), ("engine.kp", "1")]);
    assert!((d.jd0 - base - 10.0).abs() < 1.0/86400.0, "the season shift is from the block's epoch");
    assert_eq!((d.ltan_h, d.f107, d.kp), (7.0, 200.0, 1.0));
    // an unknown key of the block is refused by name, in a file as under --set
    s["environment"]["bogus"] = serde_json::json!(1.0);
    std::fs::write(&f, serde_json::to_string_pretty(&s).unwrap()).unwrap();
    let e = Config::build(&root(), f.to_str().unwrap(), &case_file("ais_3u"), 1, &[]).unwrap_err();
    assert!(e.message().contains("environment.bogus"), "{e:?}");
    // a misspelt key (the twin's old word) is refused too
    s["environment"] = serde_json::json!({"F107": 70.0});
    std::fs::write(&f, serde_json::to_string_pretty(&s).unwrap()).unwrap();
    let e = Config::build(&root(), f.to_str().unwrap(), &case_file("ais_3u"), 1, &[]).unwrap_err();
    assert!(e.message().contains("environment.F107"), "{e:?}");
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn an_unknown_key_under_set_is_refused_by_name() {
    refused("nadir_hold_ais", "ais_3u", &[("environment.bogus", "1")], &["environment.bogus"]);
    refused("nadir_hold_ais", "ais_3u", &[("environment.f107", "abc")], &["environment.f107"]);
}

#[test]
fn every_value_is_checked_against_its_range_and_named() {
    for (key, bad) in [("ltan", "24"), ("ltan", "-0.5"), ("kp", "9.5"), ("kp", "-0.1"), ("f107", "401"), ("f107", "-1"), ("f107a", "401"),
                       ("f107a", "-1"), ("ap", "401"), ("ap", "-1")] {
        refused("nadir_hold_ais", "ais_3u", &[(&format!("environment.{key}"), bad)], &[&format!("environment.{key}")]);
    }
    // the limits themselves are in range
    build("nadir_hold_ais", "ais_3u", &[("environment.kp", "9"), ("environment.f107", "400"), ("environment.ltan", "0"), ("environment.ap", "400")]).unwrap();
}

#[test]
fn the_storm_of_10_may_2024_is_refused_by_name() {
    // SW-All holds the storm (design/revisions/S12.9a); the truth's EOP snapshot, the leap-second table and the flight software's span
    // start at 2025.0 (env_epoch_span, env_flight_epoch_span), so the run is refused, not flown on extrapolated Earth orientation
    let yrs = years_of(jd_of(2024.0, 5.0, 10.0, 18.0));
    refused("nadir_hold_ais", "ais_3u", &[("environment.epoch", &format!("{yrs:.9}"))], &["environment.epoch", "env_epoch_span"]);
    // the engine's valid span is 2025-01-01 to 2027-06-28: its ends are in, a day beyond is out
    let first = years_of(jd_of(2025.0, 1.0, 1.0, 0.0));
    build("nadir_hold_ais", "ais_3u", &[("environment.epoch", &format!("{:.9}", first + 1e-7))]).unwrap();
    refused("nadir_hold_ais", "ais_3u", &[("environment.epoch", &format!("{:.9}", years_of(jd_of(2027.0, 6.0, 29.0, 0.0))))], &["environment.epoch"]);
}

/// The scenarios the step adds: id, its case, and what each states.
fn shipped(id: &str) -> serde_json::Value {
    let f = root().join("data/scenarios").join(format!("{id}.json"));
    serde_json::from_str(&std::fs::read_to_string(&f).unwrap_or_else(|e| panic!("{}: {e}", f.display()))).unwrap()
}

fn epoch_of(id: &str) -> f64 { shipped(id)["environment"]["epoch"].as_f64().unwrap_or_else(|| panic!("{id} states no environment.epoch")) }

const SEASONS: [(&str, f64); 4] = [("mar", 0.0), ("jun", 90.0), ("sep", 180.0), ("dec", 270.0)];

#[test]
fn the_seasons_are_the_suns_ecliptic_longitude_at_0_90_180_and_270_degrees() {
    for (short, case, _) in CASES {
        for (season, lon) in SEASONS {
            let id = format!("env_season_{short}_{season}");
            let s = shipped(&id);
            assert_eq!(s["case"].as_str(), Some(case), "{id}");
            let jd = 2451545.0 + epoch_of(&id)*365.25;
            let (_, _, lam, _) = sun(jd);
            let off = (lam - lon + 180.0).rem_euclid(360.0) - 180.0;
            eprintln!("{id}: JD {jd:.4}, the Sun's longitude {lam:.4} deg, {off:+.4} deg from {lon}");
            assert!(off.abs() < 0.05, "{id}: the Sun is at {lam:.3} deg, not {lon} (a day is 1 deg)");
            // inside the engine's span, so the stated epoch is not refused
            build(&id, case, &[]).unwrap_or_else(|e| panic!("{id}: {e}"));
        }
    }
}

#[test]
fn the_beta_extremes_are_the_years_smallest_and_largest_beta_at_the_cases_own_ltan() {
    // the year the design's data holds: the 365 days to the end of env_epoch_span (28 June 2027)
    let end = 2461584.5;
    for (short, case, ltan) in CASES {
        let c0 = build("nadir_hold_ais", case, &[]).unwrap();
        assert_eq!(c0.ltan_h, ltan);
        let inc = c0.inc_deg;
        let scan: Vec<f64> = (0..=365*24).map(|k| beta(end - 365.0 + k as f64/24.0, ltan, inc).abs()).collect();
        let (lo, hi) = scan.iter().fold((f64::MAX, 0.0f64), |(a, b), &x| (a.min(x), b.max(x)));
        eprintln!("{case}: the year's |beta| runs {lo:.3} to {hi:.3} deg");
        for (which, want) in [("min", lo), ("max", hi)] {
            let id = format!("env_beta_{which}_{short}");
            let s = shipped(&id);
            assert_eq!(s["case"].as_str(), Some(case), "{id}");
            assert!(s["environment"].get("ltan").is_none(), "{id}: the case's own LTAN is not restated");
            let jd = 2451545.0 + epoch_of(&id)*365.25;
            assert!(jd > end - 365.0 && jd < end, "{id}: JD {jd} is outside the year");
            let b = beta(jd, ltan, inc).abs();
            eprintln!("{id}: JD {jd:.4}, |beta| {b:.3} deg against the year's {want:.3}");
            assert!((b - want).abs() < 0.05, "{id}: |beta| {b:.3} deg, the year's {which} is {want:.3}");
            // the engine's own orbit agrees: the angle between the Sun and the plane of its state at the epoch, within the frame's
            // precession (J2000 against the date's equator: 0.37 deg of inclination in 2027)
            let c = build(&id, case, &[]).unwrap();
            let (mut o, _) = Truth::new(&c).unwrap();
            let (r, v) = o.state(0.0).unwrap();
            let gh = field::gh(time::decyear(c.jd0));
            let e = o.env(0.0, c.jd0, &r, &v, &gh, c.igrf_nmax, None);
            let h = unit(&cross(&r, &v));
            let bt = dot(&h, &unit(&e.sun_rel)).asin()/D2R;
            eprintln!("{id}: the engine's orbit has beta {bt:.3} deg");
            assert!((bt.abs() - b).abs() < 0.5, "{id}: the engine's |beta| {:.3} deg, the formula's {b:.3}", bt.abs());
        }
    }
}

/// The share of one orbit the Sun is hidden, the mean of 1 - nu over the truth orbit's states every second.
fn eclipse_fraction(c: &Config) -> f64 {
    let (mut o, _) = Truth::new(c).unwrap();
    let gh = field::gh(time::decyear(c.jd0));
    let n = c.period_s.round() as usize;
    let mut dark = 0.0;
    for k in 0..n {
        let t = k as f64;
        let (r, v) = o.state(t).unwrap();
        dark += 1.0 - o.env(t, c.jd0, &r, &v, &gh, c.igrf_nmax, None).nu;
    }
    dark/n as f64
}

#[test]
fn ais_3u_is_in_eclipse_0_223_of_its_orbit_at_its_epoch_and_not_at_all_91_3_days_later() {
    let mut f = [0.0; 2];
    for (k, days) in ["0", "91.3"].iter().enumerate() {
        let c = build("nadir_hold_ais", "ais_3u", &[("engine.epoch_days", days)]).unwrap();
        f[k] = eclipse_fraction(&c);
        let b = beta(c.jd0, 6.0, c.inc_deg);
        let cyl = cylinder_fraction(c.alt_km*1e3, b);
        eprintln!("ais_3u epoch + {days} d: beta {b:.2} deg, eclipse fraction {:.4} (the cylinder's {cyl:.4})", f[k]);
        assert!((f[k] - cyl).abs() < 0.01, "+{days} d: the engine's {:.4} against the cylinder's closed form {cyl:.4}", f[k]);
    }
    // the inventory states 0.223 to three decimals: held to one unit of its last digit. The engine's share is 0.2222 (the cylinder's
    // closed form 0.2219 at the same beta), 0.0008 under the inventory's figure (recorded in docs/S12_PROGRESS.md)
    assert!((f[0] - 0.223).abs() <= 0.001, "at its epoch: {:.4}, the inventory's 0.223", f[0]);
    assert!(f[1] == 0.0, "91.3 days later: {:.4}, the inventory's 0", f[1]);
}

#[test]
fn the_three_activity_levels_state_f107_and_kp_and_the_density_follows() {
    // TEST_STRATEGY section 4: F10.7 70, 150, 250 sfu with Kp 0, 4, 9; the 81-day mean the daily value (the activity table's rule),
    // Ap the standard Kp-ap table's node of that Kp (0, 27, 400); the truth's field error is on (env_field_error_on)
    let levels = [("low", 70.0, 0.0, 0.0), ("moderate", 150.0, 4.0, 27.0), ("high", 250.0, 9.0, 400.0)];
    for (short, case, _) in CASES {
        let mut rho = vec![];
        for (level, f107, kp, ap) in levels {
            let id = format!("env_activity_{level}_{short}");
            let s = shipped(&id);
            assert_eq!(s["case"].as_str(), Some(case), "{id}");
            assert!(s["environment"].get("epoch").is_none(), "{id}: the case's own epoch");
            let c = build(&id, case, &[]).unwrap();
            assert_eq!((c.f107, c.f107a, c.kp, c.ap), (f107, f107, kp, ap), "{id}");
            assert!(c.field_error, "{id}: with the field error");
            let (mut o, _) = Truth::new(&c).unwrap();
            let (r, v) = o.state(0.0).unwrap();
            let gh = field::gh(time::decyear(c.jd0));
            rho.push(o.env(0.0, c.jd0, &r, &v, &gh, c.igrf_nmax, None).rho);
        }
        eprintln!("{case}: density low, moderate, high {:?}", rho);
        assert!(rho[0] > 0.0 && rho[0] < rho[1] && rho[1] < rho[2], "{case}: the density does not rise with the activity: {rho:?}");
        assert!(rho[2]/rho[0] > 10.0, "{case}: high over low is {:.1} at 550 km", rho[2]/rho[0]);
    }
}
