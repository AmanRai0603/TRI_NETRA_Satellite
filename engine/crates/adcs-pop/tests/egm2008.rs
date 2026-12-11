//! EGM2008 to degree and order 20 as the precision orbit's default field (S12.8, DR-env-006; items T4 and P7 of docs/S12_INVENTORY.md).
//! The field is the design's (env_egm2008_20x20, read by tools/readers.py gfc from data/gravity_tides/EGM2008_n20.gfc, the ICGEM file
//! truncated to degree 20); these tests hold the engine's field to that file, to an independent evaluation of its potential, and to
//! what the tesserals do to a day's orbit.
use adcs_pop::accel::{coe2rv, Forces, Sc, World};
use adcs_pop::frames::{Build, FrameOpt};
use adcs_pop::gravity::{Field, GravityForceCfg, GravityModel};
use adcs_pop::integ::{self, Opts};
use adcs_pop::la::I3;
use std::path::Path;

const GFC: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/data/gravity_tides/EGM2008_n20.gfc");

/// The coefficient line `gfc n m C S ...` of the committed file, read here as text (Fortran D exponents too).
fn file_cs(n: usize, m: usize) -> (f64, f64) {
    let txt = std::fs::read_to_string(GFC).unwrap();
    for l in txt.lines() {
        let t: Vec<&str> = l.split_whitespace().collect();
        if t.len() >= 5 && t[0] == "gfc" && t[1].parse::<usize>().unwrap() == n && t[2].parse::<usize>().unwrap() == m {
            let p = |s: &str| s.replace(['D', 'd'], "e").parse::<f64>().unwrap();
            return (p(t[3]), p(t[4]));
        }
    }
    panic!("no row {n} {m} in {GFC}");
}

#[test]
fn the_default_field_is_egm2008_with_its_tesserals() {
    let f = Field::default_field();
    assert_eq!(f.nmax, 20);
    // C22 and S22 from the file, not typed in; today (a zonal field) S22 is 0
    let (c22, s22) = file_cs(2, 2);
    assert_eq!(f.c(2, 2), c22);
    assert_eq!(f.s(2, 2), s22);
    assert!(f.s(2, 2) != 0.0);
    // and they are EGM2008's published values, to the nine digits ICGEM's calculation of the coefficients gives
    assert!((f.c(2, 2) - 2.43938357e-6).abs() < 5e-15, "C22 {}", f.c(2, 2));
    assert!((f.s(2, 2) + 1.40027370e-6).abs() < 5e-15, "S22 {}", f.s(2, 2));
    // every coefficient to degree 20 is the file's, and the same file read by the engine's own .gfc reader gives the same field
    let g = Field::load_gfc(GFC, None).unwrap();
    assert_eq!((g.gm, g.re, g.nmax), (f.gm, f.re, 20));
    assert_eq!(g.cbar, f.cbar);
    assert_eq!(g.sbar, f.sbar);
    for n in 2..=20 {
        for m in 0..=n {
            let (c, s) = file_cs(n, m);
            assert_eq!((f.c(n, m), f.s(n, m)), (c, s), "degree {n} order {m}");
        }
    }
    // ICGEM's header: GM and radius
    assert_eq!(f.gm, 0.3986004415E+15);
    assert_eq!(f.re, 0.63781363E+07);
}

#[test]
fn the_former_zonal_table_is_a_close_but_not_exact_egm2008_zonal_field() {
    // The zonal field the orbit flew until S12.8 (the Octave POP's defaultField, env_gravity_default_field) was written as "EGM96 and
    // EGM2008 agree to these digits"; they do not: against EGM2008's own tide-free zonals J2 differs by 5e-7 of itself, J3 to J6 by 3e-5
    // to 2e-3 (S12.8 measured them; the old J2, 1.08262668355e-3, is the value commonly quoted for EGM96 and GRS80, from memory). It is a good zonal field, within 0.3 %, and not EGM2008's.
    let (e, z) = (Field::default_field(), Field::zonal_default_field());
    assert_eq!((e.gm, e.re), (z.gm, z.re));
    assert_eq!(e.j.len(), z.j.len().max(5));
    for (k, jz) in z.j.iter().enumerate() {
        let r = (e.j[k] / jz - 1.0).abs();
        eprintln!("J{}: EGM2008 {:e}, the former table {:e}, relative difference {r:.2e}", k + 2, e.j[k], jz);
        assert!(r < 3e-3, "J{}: {r:e}", k + 2);
    }
    assert!((e.j[0] / z.j[0] - 1.0).abs() < 1e-6);
}

#[test]
fn acceleration_matches_the_independent_sum() {
    // tests/data/egm2008_reference.txt: the acceleration of the file's potential by 60-digit arithmetic and a numerical gradient
    // (tests/data/egm2008_reference_make.py, stdlib only: nothing of this crate's recursions)
    let p = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../tests/data/egm2008_reference.txt");
    let txt = std::fs::read_to_string(p).unwrap();
    let mut g = adcs_pop::gravity::Gravity::new(Field::default_field(), GravityForceCfg { model: GravityModel::SphHarm, degree: 20, order: Some(20) }).unwrap();
    let (mut worst, mut worst_pert, mut n) = (0.0f64, 0.0f64, 0);
    for l in txt.lines().filter(|l| !l.starts_with('#') && !l.trim().is_empty()) {
        let v: Vec<f64> = l.split_whitespace().map(|x| x.parse().unwrap()).collect();
        let (r, want) = ([v[0], v[1], v[2]], [v[3], v[4], v[5]]);
        let a = g.accel_ecef(&r);
        let norm = |x: [f64; 3]| (x[0]*x[0] + x[1]*x[1] + x[2]*x[2]).sqrt();
        let rel = norm([a[0] - want[0], a[1] - want[1], a[2] - want[2]]) / norm(want);
        // the part beyond the point mass, which a total hides
        let (mu, rn) = (Field::default_field().gm, norm(r));
        let c = [-mu*r[0]/rn.powi(3), -mu*r[1]/rn.powi(3), -mu*r[2]/rn.powi(3)];
        let pert = norm([a[0] - want[0], a[1] - want[1], a[2] - want[2]]) / norm([want[0] - c[0], want[1] - c[1], want[2] - c[2]]);
        eprintln!("({:.0}, {:.0}, {:.0}): relative {rel:.2e}, of the non-central part {pert:.2e}", r[0], r[1], r[2]);
        assert!(rel < 1e-12, "acceleration at {r:?}: relative difference {rel:e}");
        worst = worst.max(rel);
        worst_pert = worst_pert.max(pert);
        n += 1;
    }
    assert!(n >= 9);
    eprintln!("{n} points, worst relative {worst:.2e}, of the non-central part {worst_pert:.2e}");
}

/// A day's gravity-only orbit at 550 km, sun-synchronous (97.593 deg), in the Earth frame of env_earth_frame_build (build A, the EOP of
/// the snapshot), from the osculating elements (RAAN, argument of latitude u0): the position after 86400 s with the field given.
fn day(field: Field, raan: f64, u0: f64) -> [f64; 3] {
    let mut f = Forces::sils(1.3);
    f.thirdbody = None; f.drag = None; f.srp = None; f.erp = None; f.relativity = None; f.solidtides = false; f.oceantides = false; f.empirical = None;
    let frame = FrameOpt { eop: Some(adcs_pop::eop::Eop::from_snapshot()), ..Default::default() };
    let (mu, re) = (field.gm, field.re);
    let mut w = World::new([2027.0, 1.0, 1.0, 6.0, 0.0, 0.0], Build::A, frame, field, f,
        Sc { mass: 4.0, aref: 0.03, cd: None, cr: None, r_bi: I3, srp_facets: vec![], drag_facets: None }, None, None).unwrap();
    let (r0, v0) = coe2rv(re + 550e3, 0.0, 97.593f64.to_radians(), raan, 0.0, u0, mu);
    let y0 = [r0[0], r0[1], r0[2], v0[0], v0[1], v0[2]];
    let o = Opts { rtol: 1e-12, atol: 1e-9, ..Opts::default() };
    let s = integ::rk78(|t, y| { let (a, ..) = w.accel(t, &[y[0], y[1], y[2]], &[y[3], y[4], y[5]]).unwrap(); [y[3], y[4], y[5], a[0], a[1], a[2]] }, 0.0, 86400.0, y0, &o).unwrap();
    let y = integ::hermite(&s, 86400.0);
    [y[0], y[1], y[2]]
}

fn apart(a: [f64; 3], b: [f64; 3]) -> f64 {
    ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt()
}

#[test]
fn a_days_position_differs_from_the_zonal_field() {
    // P7 (ORBIT_PROPAGATOR_AUDIT): "tesserals to degree 4 move a day's position by 12 km". Before S12.8 the default field was the zonal one
    // and the difference is exactly 0. The expectation is that it is a real, large-against-the-integration difference, not a number:
    // the audit's 12 km is not reproduced for the mission's own start (the measured values are printed), and the difference depends on
    // where on the orbit the osculating elements are taken, as a drift along the track does.
    const RAAN: f64 = 3.335257082351526; // the nominal 06:00 LTAN scenario's node at the epoch (adcs-pop tests/data/inloop.txt)
    let mission = apart(day(Field::default_field(), RAAN, 0.0), day(Field::zonal_default_field(), RAAN, 0.0));
    eprintln!("the mission's start (u0 0): EGM2008 20x20 against zonal J2-J6 after one day: {:.3} km", mission / 1e3);
    assert!(mission > 100.0, "{mission} m");
    let mut worst = 0.0f64;
    for k in 0..8 {
        let u0 = k as f64 * std::f64::consts::FRAC_PI_4;
        let d = apart(day(Field::default_field(), RAAN, u0), day(Field::zonal_default_field(), RAAN, u0));
        eprintln!("u0 {:3.0} deg: {:.3} km", u0.to_degrees(), d / 1e3);
        worst = worst.max(d);
    }
    eprintln!("the largest of eight starts: {:.3} km", worst / 1e3);
    assert!(worst > 1e3, "{worst} m");
}
