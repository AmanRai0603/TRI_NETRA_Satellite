//! S12.12 (Y14, Y15, Y17, Y18; DR-design-004, DR-gdn-002, DR-design-005, DR-design-003; owner questions 18, 19, 20, 21 and 24,
//! the developer's proposals, unsigned). The sizing takes no value the case does not state: every blank it needs is refused by name
//! (the invented 60 s slew, the 10 deg/s tip-off, the quarter orbit, the 3 years are gone); a value the developer's reference
//! proposes (a `proposal.*` row of the case) is not a requirement and is refused too; the tip-off is a range sized at its top; the
//! slew profile is named cycloidal; the propellant's factors are named values.
//! Expected values are written by hand here, never read from the code under test.
use adcs_design::{demand, rcs, Demand, Knobs};
use std::path::PathBuf;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils") }

/// A fixture case with the lines blank (the shipped ais_3u as S12.12 left it, before the user stated them) with some rows set: (key, value, lo, hi). A row of the shipped case is replaced where it exists, added where not.
fn blanks() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/data/ais_3u_blanks.csv") }

fn case_with(name: &str, set: &[(&str, &str, &str, &str)]) -> PathBuf {
    let text = std::fs::read_to_string(blanks()).unwrap();
    let mut out = vec![];
    let mut done = vec![false; set.len()];
    for (i, l) in text.lines().enumerate() {
        let f: Vec<&str> = l.splitn(9, ',').collect();
        let hit = if i == 0 { None } else { set.iter().position(|s| f.get(1) == Some(&s.0)) };
        match hit {
            Some(h) => { done[h] = true; out.push(format!("{},{},{},{},{},{},{},{},test fixture", f[0], f[1], f[2], f[3], set[h].1, set[h].2, set[h].3, f[7])); }
            None => out.push(l.to_string()),
        }
    }
    for (h, s) in set.iter().enumerate() { if !done[h] { out.push(format!("req,{},,,{},{},{},,test fixture", s.0, s.1, s.2, s.3)); } }
    let p = std::env::temp_dir().join(format!("adcs-s1212-{}-{name}.csv", std::process::id()));
    std::fs::write(&p, out.join("\n") + "\n").unwrap();
    p
}

/// Every line the sizing needs, stated by the test (as an owner's case would): the slew 30 deg in 60 s under a 2 deg/s body-rate
/// limit, 10 slews a day, the dump interval, the life, the tip-off 0 to 30 deg/s.
const STATED: [(&str, &str, &str, &str); 9] = [("req.dump", "6", "", ""), ("req.ake", "5", "", ""), ("req.detumble", "284", "", ""), ("mission.life", "3", "", ""), ("req.slew", "60", "", ""),
    ("req.wmax", "2.0", "", ""), ("mission.sangle", "30", "", ""), ("mission.spd", "10", "", ""), ("mission.w0", "", "0", "30")];

fn refused(p: &PathBuf) -> String { demand(&root(), p, &Knobs::default()).err().expect("the sizing refuses").message().to_string() }

#[test]
fn every_blank_the_sizing_needs_is_refused_by_name() {
    // a case that states none of them (the fixture): the invented defaults (60 s, 10 deg/s, a quarter orbit, 3 years) are gone
    let m = refused(&blanks());
    for k in ["req.dump", "req.ake", "req.detumble", "mission.life", "req.slew", "req.wmax", "mission.sangle", "mission.spd", "mission.w0"] { assert!(m.contains(k), "{k} not named in: {m}"); }
}

#[test]
fn the_shipped_cases_state_every_line_and_are_sized() {
    // S12.19: the user stated the lines (4 Dec 2026), so neither shipped case is refused; the tip-off range is 1 to 30, sized at 30
    for c in ["ais_3u", "ais_img_3u"] {
        let d = demand(&root(), &root().join(format!("cases/{c}.csv")), &Knobs::default()).unwrap_or_else(|e| panic!("{c}: {}", e.message()));
        assert!(d.notes.is_empty(), "{c}: {:?}", d.notes);
        assert_eq!((d.w0_deg_s, d.life_yr, d.slews_per_day), (30.0, 3.0, 10.0), "{c}");
    }
}

#[test]
fn one_blank_is_named_and_only_it() {
    for (i, blank) in STATED.iter().enumerate() {
        let mut set: Vec<_> = STATED.to_vec();
        set[i] = (blank.0, "", "", "");
        let m = refused(&case_with(&format!("one{i}"), &set));
        assert!(m.contains(blank.0), "{}: {m}", blank.0);
        for other in STATED.iter().filter(|o| o.0 != blank.0) { assert!(!m.contains(other.0), "{} named though stated: {m}", other.0); }
    }
}

#[test]
fn the_developers_proposal_is_not_a_requirement() {
    // every value as a proposal row, none stated: refused, as with nothing
    let set: Vec<(&str, &str, &str, &str)> = vec![("proposal.req.slew", "60", "", ""), ("proposal.req.wmax", "2", "", ""), ("proposal.mission.w0", "10", "0", "30"),
        ("proposal.mission.sangle", "30", "", ""), ("proposal.mission.spd", "10", "", ""), ("proposal.req.dump", "6", "", ""), ("proposal.mission.life", "3", "", ""), ("proposal.req.ake", "5", "", ""), ("proposal.req.detumble", "284", "", "")];
    let m = refused(&case_with("proposals", &set));
    for k in ["req.slew", "req.wmax", "mission.w0", "mission.sangle", "mission.spd", "req.dump", "mission.life", "req.ake", "req.detumble"] { assert!(m.contains(k), "{k}: {m}"); }
}

#[test]
fn a_tipoff_stated_as_one_number_is_not_a_range() {
    let mut set: Vec<_> = STATED.to_vec();
    set.retain(|s| s.0 != "mission.w0");
    set.push(("mission.w0", "10", "", ""));
    let m = refused(&case_with("onenum", &set));
    assert!(m.contains("mission.w0"), "{m}");
}

#[test]
fn a_reference_slew_faster_than_the_stated_body_rate_is_refused() {
    // 30 deg in 60 s peaks at 2 theta / T = 1 deg/s; a limit of 0.5 deg/s cannot hold it
    let mut set: Vec<_> = STATED.to_vec();
    for s in set.iter_mut() { if s.0 == "req.wmax" { s.1 = "0.5"; } }
    let m = refused(&case_with("wmax", &set));
    assert!(m.contains("req.wmax") && m.contains("req.slew"), "{m}");
}

fn stated_demand() -> Demand { demand(&root(), &case_with("all", &STATED), &Knobs::default()).expect("every line stated: the sizing runs") }

#[test]
fn the_stated_case_is_sized_on_the_top_of_the_tipoff_range_and_a_cycloidal_slew() {
    let d = stated_demand();
    assert!(d.notes.is_empty(), "nothing is taken where the case is blank: {:?}", d.notes);
    let jmax = 0.042;
    assert_eq!(d.j[0].max(d.j[1]).max(d.j[2]), jmax);
    // Y15: sized at the top, 30 deg/s, never at the 10 deg/s the plan had
    assert_eq!(d.w0_deg_s, 30.0);
    assert!((d.h_detumble - jmax*30.0*std::f64::consts::PI/180.0).abs() < 1e-15, "{}", d.h_detumble);
    // Y17: the profile is the cycloid, peak rate 2 theta/T and peak acceleration 2 pi theta/T^2; pi/2 times the bang-bang's 4 theta/T^2
    let (theta, t) = (30f64.to_radians(), 60.0);
    assert!((d.w_slew - 2.0*theta/t).abs() < 1e-15);
    let bang = 4.0*jmax*theta/(t*t);
    assert!((d.tau_slew - std::f64::consts::FRAC_PI_2*bang).abs() < 1e-12*bang, "{} against {}", d.tau_slew, std::f64::consts::FRAC_PI_2*bang);
    assert!((d.tau_slew/bang - 1.5707963267948966).abs() < 1e-9, "57 % more torque than bang-bang");
    // the held momentum is the stated 6 hours of the secular momentum, the life the stated 3 years
    assert_eq!(d.life_yr, 3.0);
    assert_eq!(d.slews_per_day, 10.0);
}

#[test]
fn the_slew_profile_is_named_cycloidal() {
    use adcs_design::sizedemand as gd;
    assert_eq!(gd::slew_profile(), gd::SLEWPROFILE_CYCLOIDAL);
    assert_ne!(gd::slew_profile(), gd::SLEWPROFILE_BANG_BANG);
}

#[test]
fn the_propellant_holds_the_stated_detumbles_margin_and_time() {
    // the factors are named values of the design (DR-design-003, owner question 21): 2 detumbles (LEOP and one recovery),
    // a margin 1.2 and a detumble in 600 s, the last two the developer's, unsourced, unsigned
    use adcs_design::sizercs as gc;
    assert_eq!((gc::rcs_detumble_count(), gc::rcs_propellant_margin(), gc::rcs_detumble_time()), (2.0, 1.2, 600.0));
    // and the propellant is made of them: a hand-written case, 3U box, h_detumble 8.8e-3 N m s, no secular momentum, no slews
    let d = Demand { case: "t".into(), k_h: 2.0, h_req: 2e-3, tau_req: 1e-6, h_detumble: 8.8e-3, h_secular: 0.0, slews_per_day: 0.0, h_slew: 0.0,
        life_yr: 3.0, period_s: 5740.0, j: [0.0067, 0.042, 0.042], ..Default::default() };
    let p = rcs(&d, &Knobs::default(), [0.34, 0.10, 0.10]);
    let arms = [0.45*0.10, 0.45*0.34, 0.45*0.34]; // the existing law: the couple on axis i acts across 0.45 of the other long side
    let arm_eff = 3.0/(1.0/arms[0] + 1.0/arms[1] + 1.0/arms[2]);
    let it_det: f64 = 2.0*8.8e-3/arm_eff;
    let want: f64 = 1.2*it_det/(60.0*9.80665);
    let got = p["nominal"]["propellant_kg"].as_f64().unwrap();
    assert!((got/want.max(0.01) - 1.0).abs() < 1e-12, "{got} against {want}");
    assert!((p["sizing"]["impulse_detumble_Ns"].as_f64().unwrap() - it_det).abs() < 1e-12*it_det);
    // the thrust: a detumble in 600 s on the largest moment is alpha = h/(600 J_max) when the torque asks less
    let alpha = 8.8e-3/600.0/0.042;
    let f_req = (0.0067*alpha/(2.0*arms[0])).max(0.042*alpha/(2.0*arms[1])).max(0.042*alpha/(2.0*arms[2]));
    assert!((p["sizing"]["F_req_N"].as_f64().unwrap() - f_req).abs() < 1e-12*f_req, "{}", p["sizing"]["F_req_N"]);
}
