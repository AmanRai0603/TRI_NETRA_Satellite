//! The orbit propagator against an outside referent (S13.12, TS12-OREKIT and VAL item 3; docs/references.toml row
//! orbit_orekit; DR-vv-009, DR-vv-010): Orekit 13.1.9 (orekit-jpype 13.1.9.0 from PyPI, Apache 2.0; its jars run on the
//! machine's Java 21). The referent's numbers are in tests/data/orekit_reference.txt, written by
//! tests/data/orekit_reference_make.py, which states what Orekit was given: no orekit-data zip (gitlab.orekit.org is not
//! reachable), but IERS's finals2000A.all and Leap_Second.dat as astropy-iers-data ships them and the repository's EGM2008
//! 20x20 file. Nothing in the fixture is this project's code.
//!
//! What is compared, each with the inventory's bound (docs/S13_INVENTORY.md, TS12-OREKIT):
//!  * GCRF to ITRF (IERS 2010 conventions, no tidal EOP: Orekit's `simpleEOP`) against the engine's build A on the design's EOP
//!    snapshot, under 1 mas; the EOP values Orekit interpolated are in the fixture too, so a difference in the rotation and one in
//!    the EOP are told apart. With the sub-daily tidal EOP (Orekit's non-simple ITRF, the engine's `FrameOpt::tidal`; ledger row
//!    env_tidal_eop) the difference is printed and held to the same bound, and the tidal part alone (each side's tidal EOP less
//!    its own simple EOP) is printed;
//!  * the forces one at a time at stated states, to 1e-12 relative: EGM2008 20x20 (Holmes-Featherstone, Earth-fixed), the
//!    Schwarzschild term of relativity, and the cannonball drag on a shared density (Orekit's exponential atmosphere's value at the
//!    point, handed to the engine's `drag::cannonball` with its own Earth rate: it still fails the bound, kept as an expected failure
//!    (2.1e-8 at S13.12; 1.9e-9 since S13.16 made the Earth's rate the frame's exact rotation; the rest is the EOP's);
//!  * a 7-day orbit with matched forces (the 20x20 field alone, on the frames above), along-track within 100 m.
//! The measured worst values are printed (`cargo test -p adcs-pop --test orekit_reference -- --nocapture`); they are reported, not
//! tuned. The Sun and Moon are not compared: Orekit reads JPL ephemerides only in their binary DE form, no registry ships one, and
//! the repository's DE440 is an SPK kernel (the make script records Orekit's refusal).
use adcs_pop::accel::{Forces, Sc, World};
use adcs_pop::drag;
use adcs_pop::eop::Eop;
use adcs_pop::frames::{self, Build, FrameOpt};
use adcs_pop::gravity::{accel_ecef, Field, GravityForceCfg, GravityModel};
use adcs_pop::integ::{self, Opts};
use adcs_pop::la::*;
use adcs_pop::relativity;

const REF: &str = include_str!("../../../../tests/data/orekit_reference.txt");
const MAS: f64 = std::f64::consts::PI/180.0/3600.0/1000.0;

fn lines(kind: &str) -> Vec<Vec<f64>> {
    REF.lines().filter(|l| l.split_whitespace().next() == Some(kind))
        .map(|l| l.split_whitespace().skip(1).map(|x| x.parse::<f64>().unwrap()).collect()).collect()
}

fn param(name: &str) -> Vec<f64> {
    REF.lines().find(|l| { let t: Vec<&str> = l.split_whitespace().collect(); t.len() > 1 && t[0] == "P" && t[1] == name })
        .unwrap_or_else(|| panic!("the fixture states no {name}"))
        .split_whitespace().skip(2).map(|x| x.parse::<f64>().unwrap()).collect()
}

fn m3(v: &[f64]) -> M3 { [[v[0], v[1], v[2]], [v[3], v[4], v[5]], [v[6], v[7], v[8]]] }
fn v3(v: &[f64]) -> V3 { [v[0], v[1], v[2]] }

/// The rotation angle [rad] of a' b (two rotation matrices).
fn angle(a: &M3, b: &M3) -> f64 {
    let d = mm(&transpose(a), b);
    let s = 0.5*((d[2][1] - d[1][2]).powi(2) + (d[0][2] - d[2][0]).powi(2) + (d[1][0] - d[0][1]).powi(2)).sqrt();
    let c = 0.5*(d[0][0] + d[1][1] + d[2][2] - 1.0);
    s.atan2(c)
}

fn opt(tidal: bool) -> FrameOpt { FrameOpt { eop: Some(Eop::from_snapshot()), tidal, ..FrameOpt::default() } }

fn rel(got: &V3, want: &V3) -> f64 { norm(&sub(got, want))/norm(want) }

#[test]
fn gcrf_to_itrf_is_orekits_within_a_milliarcsecond() {
    let rows = lines("F");
    assert!(rows.len() >= 10, "the fixture holds the frame epochs");
    let (simple, tidal) = (opt(false), opt(true));
    let (mut ws, mut wt, mut wut1, mut wpole, mut wnut) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let (mut tut1, mut tpole) = (0.0f64, 0.0f64);
    for r in &rows {
        let utc = [r[0], r[1], r[2], r[3], r[4], r[5]];
        let (c, _, info) = frames::try_eci2ecef(utc, Build::A, &simple).expect("build A on the snapshot");
        let (ct, _, it) = frames::try_eci2ecef(utc, Build::A, &tidal).expect("build A, tidal");
        let (a_s, a_t) = (angle(&c, &m3(&r[6..15])), angle(&ct, &m3(&r[15..24])));
        let e = &r[24..29];
        let et = &r[29..32];
        ws = ws.max(a_s); wt = wt.max(a_t);
        wut1 = wut1.max((info.dut1 - e[0]).abs());
        wpole = wpole.max((info.xp - e[1]).abs().max((info.yp - e[2]).abs()));
        wnut = wnut.max((info.dx - e[3]).abs().max((info.dy - e[4]).abs()));
        // the tidal part alone (env_tidal_eop): each side's tidal EOP less its own simple EOP
        let (du, dxp, dyp) = ((it.dut1 - info.dut1) - (et[0] - e[0]), (it.xp - info.xp) - (et[1] - e[1]), (it.yp - info.yp) - (et[2] - e[2]));
        tut1 = tut1.max(du.abs()); tpole = tpole.max(dxp.abs().max(dyp.abs()));
        println!("orekit frame {:04}-{:02}-{:02} {:02}:{:02}:{:06.3}: simple {:.4} mas, tidal {:.4} mas; UT1-UTC {:+.2e} s, pole {:+.2e} {:+.2e} mas, dX dY {:+.2e} {:+.2e} mas; tidal part: UT1 {:+.2e} s (Orekit's {:+.2e}), pole {:+.2e} {:+.2e} mas",
                 r[0], r[1], r[2], r[3], r[4], r[5], a_s/MAS, a_t/MAS, info.dut1 - e[0], (info.xp - e[1])/MAS, (info.yp - e[2])/MAS, (info.dx - e[3])/MAS, (info.dy - e[4])/MAS,
                 du, et[0] - e[0], dxp/MAS, dyp/MAS);
    }
    println!("orekit frame worst over {} epochs: simple {:.4} mas, tidal {:.4} mas; EOP: UT1-UTC {:.2e} s, pole {:.4} mas, dX/dY {:.4} mas; the tidal EOP's own part: UT1 {:.2e} s, pole {:.4} mas",
             rows.len(), ws/MAS, wt/MAS, wut1, wpole/MAS, wnut/MAS, tut1, tpole/MAS);
    assert!(ws < MAS, "GCRF to ITRF (no tidal EOP) is {} mas from Orekit's", ws/MAS);
    assert!(wt < MAS, "GCRF to ITRF with the tidal EOP is {} mas from Orekit's", wt/MAS);
}

#[test]
fn the_forces_one_at_a_time_are_orekits_to_1e_12() {
    let f = Field::default_field();
    let mu = f.gm;
    let mu_ref = param("mu")[0];
    assert_eq!(mu, mu_ref, "the engine's EGM2008 GM and the one Orekit read from the same file");
    let mut wg = 0.0f64;
    for r in lines("G") {
        let a = accel_ecef(&f, &v3(&r[0..3]), 20, 20);
        wg = wg.max(rel(&a, &v3(&r[3..6])));
    }
    let mut wr = 0.0f64;
    for r in lines("R") {
        let a = relativity::schwarzschild(&v3(&r[0..3]), &v3(&r[3..6]), mu, 1.0, 1.0);
        wr = wr.max(rel(&a, &v3(&r[6..9])));
    }
    println!("orekit forces: EGM2008 20x20 {wg:.3e}, Schwarzschild {wr:.3e} (relative, worst)");
    assert!(wg < 1e-12, "the 20x20 field is {wg:e} of its acceleration from Orekit's Holmes-Featherstone");
    assert!(wr < 1e-12, "the Schwarzschild term is {wr:e} from Orekit's");
}

/// The cannonball drag on a shared density, held to the inventory's 1e-12 and still failing it: a finding (S13.12), kept as an
/// expected failure (`should_panic`: once the disagreement is gone the test stops panicking and fails, so it is revisited then).
/// S13.16 (the owner's approval, 7 Dec 2026) took the Earth's rate from a +-15 s central difference of the frame, (omega d)^2 / 6
/// (2e-7) short, to the frame's exact rotation (design/revisions/S13.16/earthframes.pc; tests/earth_rate_exact.rs holds it to
/// a known rotation): the drag differs from Orekit's by 1.9e-9 now, not 2.1e-8, and |omega| from Orekit's transform's by up to
/// 2.8e-8, not 2e-7. What is left is not the formula: the same Earth rate read from the two sides' Earth orientation data
/// (the EOP interpolation: UT1 - UTC, linear here and of higher order in Orekit, and so its rate); it is not diagnosed further
/// here and the bound is not moved. Both numbers are printed, neither is adjusted.
#[test]
#[should_panic(expected = "the cannonball drag is")]
fn the_cannonball_drag_on_a_shared_density_is_orekits_to_1e_12() {
    let (mut wd, mut wo) = (0.0f64, 0.0f64);
    let rates = lines("W");
    for (k, r) in lines("D").iter().enumerate() {
        let utc = [r[0], r[1], r[2], r[3], r[4], r[5]];
        let omega = frames::earth_rate_eci(utc, Build::A, &opt(false)).expect("the Earth's rate on build A");
        let (rr, vv, rho, cd, area, mass) = (v3(&r[6..9]), v3(&r[9..12]), r[12], r[13], r[14], r[15]);
        let out = drag::cannonball(&rr, &vv, rho, cd, area, mass, &[0.0; 3], &omega);
        wd = wd.max(rel(&out.a, &v3(&r[16..19])));
        assert_eq!(&rates[k][..6], &r[..6], "a W row per D row");
        wo = wo.max((norm(&omega)/rates[k][6] - 1.0).abs());
        println!("orekit drag {:04}-{:02}-{:02}: relative {:.3e}; |omega| engine/Orekit - 1 = {:+.3e}", r[0], r[1], r[2],
                 rel(&out.a, &v3(&r[16..19])), norm(&omega)/rates[k][6] - 1.0);
    }
    println!("orekit drag: cannonball on a shared density {wd:.3e} relative (worst); the engine's |omega| is {wo:.3e} of itself from Orekit's");
    assert!(wd < 1e-12, "the cannonball drag is {wd:e} from Orekit's on the same density");
}

#[test]
fn a_seven_day_orbit_follows_orekit_within_100_m_along_track() {
    let ep = param("orbit_epoch_utc");
    let y0 = param("orbit_state0");
    let mut fc = Forces::sils(1.3);
    fc.gravity = GravityForceCfg { model: GravityModel::SphHarm, degree: 20, order: Some(20) };
    fc.thirdbody = None; fc.drag = None; fc.srp = None; fc.erp = None; fc.relativity = None; fc.solidtides = false; fc.oceantides = false; fc.empirical = None;
    let mut w = World::new([ep[0], ep[1], ep[2], ep[3], ep[4], ep[5]], Build::A, opt(false), Field::default_field(), fc,
        Sc { mass: 4.0, aref: 0.03, cd: None, cr: None, r_bi: I3, srp_facets: vec![], drag_facets: None }, None, None).unwrap();
    let o = Opts { rtol: 1e-13, atol: 1e-7, ..Opts::default() };
    let mut y = [y0[0], y0[1], y0[2], y0[3], y0[4], y0[5]];
    let (mut t, mut wr, mut wt, mut wn, mut w3) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let rows = lines("O");
    for r in &rows {
        if r[0] > t {
            let s = integ::rk78(|tt, yy| { let (a, ..) = w.accel(tt, &[yy[0], yy[1], yy[2]], &[yy[3], yy[4], yy[5]]).unwrap(); [yy[3], yy[4], yy[5], a[0], a[1], a[2]] },
                                t, r[0], y, &o).unwrap();
            y = *s.y.last().unwrap();
            t = r[0];
        }
        // the difference in the referent's radial, along-track, cross-track axes
        let (rr, vv) = (v3(&r[1..4]), v3(&r[4..7]));
        let d = sub(&[y[0], y[1], y[2]], &rr);
        let er = scale(&rr, 1.0/norm(&rr));
        let h = cross(&rr, &vv);
        let en = scale(&h, 1.0/norm(&h));
        let et = cross(&en, &er);
        wr = wr.max(dot(&d, &er).abs()); wt = wt.max(dot(&d, &et).abs()); wn = wn.max(dot(&d, &en).abs()); w3 = w3.max(norm(&d));
    }
    println!("orekit 7-day orbit ({} states to {} s): worst radial {wr:.4} m, along-track {wt:.4} m, cross-track {wn:.4} m, 3-D {w3:.4} m",
             rows.len(), rows.last().unwrap()[0]);
    assert!(wt < 100.0, "along-track {wt} m from Orekit after 7 days");
}
