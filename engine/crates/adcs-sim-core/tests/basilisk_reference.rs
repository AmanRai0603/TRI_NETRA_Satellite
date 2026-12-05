//! The attitude plant against an outside referent (S13.12, TS12-BSK; docs/references.toml row att_basilisk; DR-vv-009): Basilisk
//! (bsk 2.12.2, PyPI, ISC; AVS Lab, University of Colorado), flown on four shared scenarios that need no SPICE kernel and no
//! downloaded field. The referent's histories are in tests/data/basilisk_reference.txt, written by
//! tests/data/basilisk_reference_make.py, which states each scenario and what Basilisk computes in it; nothing in that file is
//! this project's code.
//!
//! Here the engine flies the same scenarios with its own plant (`plant::step`, RK4 with the inputs held over the step, the
//! engine's 0.1 s), its gravity-gradient torque (`gravgrad`), its truth field cut to degree 1 (`field::eci`, the IGRF-14
//! synthesis) and its dipole torque (`dipoletorque`). What is the test's own, and the same on both sides (stated in the
//! fixture): the circular orbit's position (the closed form of the two-body circle the referent integrates), the B-dot law
//! m = k (w x B_body) and the wheel PD law (an error vector from the attitude matrix, u = -(-Kp e - Kd w) per axis), each
//! sampled at 0.1 s and held. The engine's wheel input is the rate of the wheel's relative momentum; Basilisk's is the motor
//! torque, which also turns the wheel with the body (Js g.wdot): the two differ by about Js / J of the torque and the test
//! takes the engine's input as Basilisk's command, so that difference is in the measured numbers.
//!
//! The bound is the inventory's (docs/S13_INVENTORY.md, TS12-BSK): attitude histories within about 0.1 deg. The measured worst
//! is printed (`cargo test -p adcs-sim-core --test basilisk_reference -- --nocapture`); it is reported, not tuned.
use adcs_sim_core::field;
use adcs_sim_core::gen::{dipoletorque, gravgrad};
use adcs_sim_core::la::*;
use adcs_sim_core::plant::{self, Body, Geometry, State};
use adcs_sim_core::{NG, NR};
use std::collections::HashMap;

const REF: &str = include_str!("../../../../tests/data/basilisk_reference.txt");
const DT: f64 = 0.1;
const BOUND_DEG: f64 = 0.1;

struct Scenario {
    p: HashMap<String, Vec<f64>>,
    rows: Vec<Vec<f64>>,
}

fn scenarios() -> HashMap<String, Scenario> {
    let mut out: HashMap<String, Scenario> = HashMap::new();
    for l in REF.lines().filter(|l| !l.starts_with('#') && !l.trim().is_empty()) {
        let t: Vec<&str> = l.split_whitespace().collect();
        let s = out.entry(t[1].to_string()).or_insert(Scenario { p: HashMap::new(), rows: vec![] });
        match t[0] {
            "S" => { s.p.insert(t[2].to_string(), t[3..].iter().map(|x| x.parse::<f64>().unwrap()).collect()); }
            "D" => s.rows.push(t[2..].iter().map(|x| x.parse::<f64>().unwrap()).collect()),
            k => panic!("unknown line kind {k}"),
        }
    }
    out
}

fn m3(v: &[f64]) -> M3 { [[v[0], v[1], v[2]], [v[3], v[4], v[5]], [v[6], v[7], v[8]]] }
fn v3(v: &[f64]) -> V3 { [v[0], v[1], v[2]] }

impl Scenario {
    fn get(&self, k: &str) -> &[f64] { self.p.get(k).unwrap_or_else(|| panic!("the fixture states no {k}")) }
}

/// The angle [deg] between the engine's attitude and the referent's matrix C_BN of a row.
fn att_err_deg(q: &Q, row: &[f64]) -> f64 { qangle(q, &fromdcm(&m3(&row[1..10]))).to_degrees() }

fn rate_err_dps(w: &V3, row: &[f64]) -> f64 { norm(&sub(w, &v3(&row[10..13]))).to_degrees() }

/// Fly `n` steps of DT from the scenario's start, calling `torque(t, x)` for the external torque and `rotor(t, x)` for the
/// rotors' momentum rates at the start of each step (held over it); compare at every referent row.
fn fly(s: &Scenario, b: &Body, mut torque: impl FnMut(f64, &State) -> V3, mut rotor: impl FnMut(f64, &State) -> [f64; NR], extra: impl Fn(&State, &[f64]) -> f64) -> (f64, f64, f64) {
    let mut x = State { q: fromdcm(&m3(s.get("C0"))), w: v3(s.get("w0")), ..Default::default() };
    let (mut wa, mut ww, mut we) = (0.0f64, 0.0f64, 0.0f64);
    let mut k = 0usize;
    for row in &s.rows {
        let target = (row[0]/DT).round() as usize;
        while k < target {
            let t = k as f64*DT;
            let tau = torque(t, &x);
            let tr = rotor(t, &x);
            x = plant::step(&x, DT, b, &tau, &tr, &[0.0; NG]);
            k += 1;
        }
        wa = wa.max(att_err_deg(&x.q, row));
        ww = ww.max(rate_err_dps(&x.w, row));
        we = we.max(extra(&x, row));
    }
    (wa, ww, we)
}

/// The circular two-body orbit the referent integrates, in closed form: r(t) = r0 cos(nt) + (v0/n) sin(nt).
fn circle(s: &Scenario, t: f64) -> V3 {
    let (r0, v0, mu) = (v3(s.get("r0")), v3(s.get("v0")), s.get("mu")[0]);
    let n = (mu/norm(&r0).powi(3)).sqrt();
    add(&scale(&r0, (n*t).cos()), &scale(&v0, (n*t).sin()/n))
}

fn report(name: &str, s: &Scenario, (wa, ww, we): (f64, f64, f64), what: &str) {
    let tend = s.rows.last().unwrap()[0];
    println!("basilisk {name}: {} rows to {tend} s; attitude worst {wa:.3e} deg, rate worst {ww:.3e} deg/s{what}{}", s.rows.len(),
             if what.is_empty() { String::new() } else { format!(" {we:.3e}") });
    assert!(wa <= BOUND_DEG, "{name}: the engine's attitude is {wa} deg from Basilisk's (bound {BOUND_DEG} deg)");
}

#[test]
fn a_torque_free_body_follows_basilisk() {
    let all = scenarios();
    let s = &all["torque_free"];
    let b = Body::rigid(m3(s.get("I")), Geometry::new(&[], &[], &[]));
    let r = fly(s, &b, |_, _| [0.0; 3], |_, _| [0.0; NR], |_, _| 0.0);
    report("torque_free", s, r, "");
}

#[test]
fn a_gravity_gradient_libration_follows_basilisk() {
    let all = scenarios();
    let s = &all["gg_libration"];
    let i = m3(s.get("I"));
    let mu = s.get("mu")[0];
    let b = Body::rigid(i, Geometry::new(&[], &[], &[]));
    let r = fly(s, &b, |t, x| gravgrad::gravity_gradient_torque(dcm(&x.q), circle(s, t), i, mu), |_, _| [0.0; NR], |_, _| 0.0);
    report("gg_libration", s, r, "");
}

#[test]
fn a_bdot_detumble_in_a_centred_dipole_follows_basilisk() {
    let all = scenarios();
    let s = &all["bdot_dipole"];
    let b = Body::rigid(m3(s.get("I")), Geometry::new(&[], &[], &[]));
    let k = s.get("k")[0];
    let gh = field::gh(s.get("igrf_epoch")[0]);
    let eye = diag(&[1.0, 1.0, 1.0]);
    // the planet does not turn in the referent (no SPICE): ECEF = ECI; the engine's synthesis cut to degree 1 is the dipole
    let b_eci = |t: f64| field::eci(&circle(s, t), &eye, &gh, 1, None);
    let r = fly(s, &b, |t, x| {
        let be = b_eci(t);
        let bb = mv(&dcm(&x.q), &be);
        let m = scale(&cross(&x.w, &bb), k);
        dipoletorque::residual_dipole_torque(dcm(&x.q), m, be)
    }, |_, _| [0.0; NR], |_, row| {
        // the field the referent's dipole gives at the row's time, against the engine's synthesis to degree 1 [nT]
        norm(&sub(&b_eci(row[0]), &v3(&row[13..16])))*1e9
    });
    report("bdot_dipole", s, r, ", field difference worst [nT]");
    assert!(r.2 < 1.0, "the engine's degree-1 field is {} nT from Basilisk's centred dipole", r.2);
}

#[test]
fn a_wheel_pd_hold_follows_basilisk() {
    let all = scenarios();
    let s = &all["wheel_pd"];
    let js = s.get("Js")[0];
    let g = s.get("gs");
    let axes: Vec<V3> = (0..3).map(|k| v3(&g[3*k..3*k + 3])).collect();
    // Basilisk's balanced wheels add only Js Omega g to the momentum: its totRotAngMomPntC_N at rest wheels is IHubPntBc_B w
    // exactly, so the hub's inertia is the whole body's, the engine's convention (H = J w + sum h a, h = Js Omega); the
    // check below holds the engine's body to that number, not to this reading of it
    let b = Body::rigid(m3(s.get("I_hub")), Geometry::new(&axes, &[], &[0, 0, 0]));
    let (kp, kd) = (s.get("Kp")[0], s.get("Kd")[0]);
    let h0 = s.get("H0_N");
    let x0 = State { q: fromdcm(&m3(s.get("C0"))), w: v3(s.get("w0")), ..Default::default() };
    let hn = mtv(&dcm(&x0.q), &plant::momentum(&x0, &b));
    let dh = norm(&sub(&hn, &v3(h0)));
    println!("basilisk wheel_pd: the engine's initial momentum is {dh:.3e} N m s from Basilisk's totRotAngMomPntC_N (|H| {:.3e})", norm(&v3(h0)));
    assert!(dh <= 1e-9*norm(&v3(h0)).max(1e-12) + 1e-15, "the wheel body is not Basilisk's: momentum {hn:?} against {h0:?}");
    let r = fly(s, &b, |_, _| [0.0; 3], |_, x| {
        let c = dcm(&x.q);
        let e = [0.5*(c[1][2] - c[2][1]), 0.5*(c[2][0] - c[0][2]), 0.5*(c[0][1] - c[1][0])];
        let mut u = [0.0; NR];
        for k in 0..3 { u[k] = kp*e[k] + kd*x.w[k]; }
        u
    }, |x, row| {
        // wheel speed relative to the body [rad/s]: the engine's h / Js against Basilisk's Omega
        (0..3).map(|k| (x.h[k]/js - row[13 + k]).abs()).fold(0.0, f64::max)
    });
    report("wheel_pd", s, r, ", wheel speed worst [rad/s]");
}
