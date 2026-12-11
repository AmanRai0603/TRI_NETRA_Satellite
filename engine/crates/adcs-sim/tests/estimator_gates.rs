//! S13.5 (G10 and S6; decision DR-nav-002, owner questions 9 and 10, the developer's proposal): the estimator's two gates are the
//! 99.9 % points of the chi-square of the measurement's own rank.
//!
//! G10. A vector measurement (the Sun, the field, the Earth) is a unit direction: of rank 2, the tangent plane of the filter's
//! predicted direction, so the innovation y' S^-1 y is chi-square with 2 degrees of freedom, whose survival function is exp(-g/2)
//! (Johnson, Kotz and Balakrishnan, Continuous Univariate Distributions vol. 1, the exponential case of the gamma), and the
//! 99.9 % point is g = 2 ln 1000 = 13.8155. Counted at 3 degrees of freedom (16.27) the false-refusal rate is exp(-16.27/2) = 2.9e-4,
//! not the 1e-3 stated.
//! S6. The star tracker's quaternion is of rank 3: its gate is chi2.ppf(0.999, 3) = 16.2662 (scipy.stats.chi2, scipy 1.11), whose
//! survival function at the stated 16.27 is 9.99e-4 (scipy: chi2.sf(16.27, 3) = 0.00099...).
//! The expected values are those closed forms and scipy's, never the flight code's own output.
use adcs_fsw::est::Mekf;
use adcs_fsw::math::*;
use adcs_sim::config::Config;
use std::path::PathBuf;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils") }

fn params() -> adcs_fsw::Params {
    let r = root();
    Config::build(&r, "fine_hold_img", &r.join("cases/ais_img_3u.csv"), 3, &[]).unwrap().params
}

struct Rng(u64);
impl Rng {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^= z >> 31;
        ((z >> 11) as f64 + 0.5) / (1u64 << 53) as f64
    }
    fn normal(&mut self) -> f64 { (-2.0*self.next().ln()).sqrt()*(2.0*std::f64::consts::PI*self.next()).cos() }
}

/// The refusals in `n` single vector updates of a filter whose attitude error and measurement noise are drawn from its own
/// covariance (sa = sigma = 1e-3, so that the linearisation is good to 1e-3 and the chi-square is the chi-square).
fn vector_refusals(gate: f64, n: u32) -> u32 {
    let (sa, sig): (f64, f64) = (1e-3, 1e-3);
    let mut g = Rng(12345);
    let r = unit(&[0.3, -0.5, 0.8]);
    let mut refused = 0;
    for _ in 0..n {
        let qt = qnorm(&[g.normal(), g.normal(), g.normal(), g.normal()]);
        let q0 = qnorm(&qmult(&qt, &fromrotvec(&[sa*g.normal(), sa*g.normal(), sa*g.normal()])));
        let mut k = Mekf::new(&q0, sa, 0.0, 1e-5, 0.0);
        let u = mat3_vec(&dcm(&qt), &r);
        let bm = [u[0] + sig*g.normal(), u[1] + sig*g.normal(), u[2] + sig*g.normal()];
        if !k.vector(&bm, &r, sig, gate) { refused += 1; }
    }
    refused
}

#[test]
fn the_stated_vector_gate_is_the_99_9_percent_point_of_two_degrees_of_freedom() {
    let gate = params().mekf_gate;
    let want = 2.0*1000f64.ln();
    assert!((gate - want).abs() < 1e-4, "the stated vector gate is {gate}, 2 ln 1000 = {want:.5}");
}

#[test]
fn a_consistent_vector_update_is_refused_one_time_in_a_thousand() {
    let gate = params().mekf_gate;
    let n = 1_000_000u32;
    let refused = vector_refusals(gate, n) as f64;
    let expect = n as f64*(-gate/2.0).exp();     // the 2-dof survival function
    let sd = expect.sqrt();
    assert!((refused - expect).abs() < 4.0*sd, "at the stated gate {gate} {refused} of {n} consistent updates were refused; exp(-g/2) says {expect:.0} +- {sd:.0}, and the 1e-3 stated is 1000");
    assert!((refused - 1000.0).abs() < 4.0*1000f64.sqrt(), "{refused} refusals of {n}, the stated rate of 1e-3 is 1000 +- 32");
}

#[test]
fn a_3_9_sigma_error_in_the_tangent_plane_is_refused_only_by_the_two_degree_gate() {
    // chi-square 15.2 on 2 degrees of freedom: between 2 ln 1000 = 13.8155 and 16.27. Built by hand: the filter's attitude
    // covariance sa^2 I and the measurement's sigma^2 give S = (sa^2 + sig^2) in the plane, so an in-plane innovation of
    // y = sqrt(15.2 (sa^2 + sig^2)) has y' S^-1 y = 15.2 exactly (the plane's second axis zero).
    let (sa, sig): (f64, f64) = (1e-3, 1e-3);
    let q = qnorm(&[0.1, 0.5, -0.3, 0.8]);
    let r = unit(&[0.3, -0.5, 0.8]);
    let y = (15.2*(sa*sa + sig*sig)).sqrt();
    let bh = mat3_vec(&dcm(&q), &r);
    let e = unit(&cross(&bh, &[0.0, 0.0, 1.0]));        // a direction in the tangent plane of bh
    let bm = [bh[0] + y*e[0], bh[1] + y*e[1], bh[2] + y*e[2]];
    let gate = params().mekf_gate;
    let mut k = Mekf::new(&q, sa, 0.0, 1e-5, 0.0);
    let took = k.vector(&bm, &r, sig, gate);
    assert!(!took, "an in-plane error of chi-square 15.2 was taken at the stated gate {gate}");
    let mut k = Mekf::new(&q, sa, 0.0, 1e-5, 0.0);
    assert!(k.vector(&bm, &r, sig, 16.27), "the same error is refused by 16.27, which the test says the 3-dof gate lets pass");
}

#[test]
fn the_stated_tracker_gate_is_the_99_9_percent_point_of_three_degrees_of_freedom() {
    let gate = params().mekf_gate_st;
    assert!((gate - 16.2662).abs() < 0.01, "the stated tracker gate is {gate}, chi2.ppf(0.999, 3) = 16.2662");
}
