//! S12.10a (E11; no owner decision): the attitude loop's shadow (l3_dist_row_10, shadow_fraction) is POP's 'fine' model, an
//! oblate Earth (WGS-84) with an opaque atmosphere 12 km high (env_srp_force's srp_eclipse, model fine), not a sphere of
//! 6378137 m. Before: the conical shadow of the sphere, its entry and exit seconds from POP's fine shadow.
//!
//! The expected times are POP's (adcs-pop's srp_eclipse, generated from env_srp_force, an implementation separate from the
//! loop's shadow), found the same way on the same orbit.
use adcs_pop::gen::srp;
use adcs_sim_core::gen::shadow::shadow_fraction;

const MU: f64 = 3.986004418e14;
const RE: f64 = 6378137.0;
const AU: f64 = 149597870700.0;

/// 550 km circular at beta 0: the Sun along +x, the orbit's node on x, inclined 97.6 deg (a sun-synchronous plane holding
/// the Sun). Position [m] at t seconds from the node.
fn pos(t: f64) -> [f64; 3] {
    let a = RE + 550e3;
    let u = (MU/(a*a*a)).sqrt()*t;
    let i = 97.6f64.to_radians();
    [a*u.cos(), a*u.sin()*i.cos(), a*u.sin()*i.sin()]
}

const SUN: [f64; 3] = [AU, 0.0, 0.0];

fn pop_fine(r: [f64; 3]) -> f64 {
    let (re, rp, rsun, h) = srp::eclipse_default();
    srp::srp_eclipse(r, SUN, srp::ECLIPSEMODEL_FINE, re, rp, rsun, h)
}

/// The time in [t0, t1] at which f(pos(t)) - level changes sign, by bisection to 1e-6 s.
fn crossing(f: &dyn Fn([f64; 3]) -> f64, level: f64, mut t0: f64, mut t1: f64) -> f64 {
    let s0 = f(pos(t0)) > level;
    assert!(s0 != (f(pos(t1)) > level), "no crossing of {level} in [{t0}, {t1}]");
    while t1 - t0 > 1e-6 {
        let tm = 0.5*(t0 + t1);
        if (f(pos(tm)) > level) == s0 { t0 = tm } else { t1 = tm }
    }
    0.5*(t0 + t1)
}

/// Entry and exit, each the crossing of level, in one orbit (the shadow is about the half-orbit point).
fn entry_exit(f: &dyn Fn([f64; 3]) -> f64, level: f64) -> (f64, f64) {
    let a = RE + 550e3;
    let half = std::f64::consts::PI/(MU/(a*a*a)).sqrt();
    (crossing(f, level, 0.3*half, half), crossing(f, level, half, 1.7*half))
}

#[test]
fn entry_and_exit_are_pops_fine_shadow_within_half_a_second() {
    let ours = |r: [f64; 3]| shadow_fraction(r, SUN);
    // the half-lit point, and the edges of the penumbra (first and last contact, the umbra's start and end)
    for &level in &[0.5, 0.999, 0.001] {
        let (e0, x0) = entry_exit(&pop_fine, level);
        let (e1, x1) = entry_exit(&ours, level);
        eprintln!("level {level}: entry {e1:.3} s against POP fine {e0:.3} s ({:+.3}), exit {x1:.3} against {x0:.3} ({:+.3})", e1 - e0, x1 - x0);
        assert!((e1 - e0).abs() < 0.5, "entry at nu = {level}: {e1:.3} s against POP fine {e0:.3} s");
        assert!((x1 - x0).abs() < 0.5, "exit at nu = {level}: {x1:.3} s against POP fine {x0:.3} s");
    }
}

#[test]
fn the_shadow_agrees_with_pops_fine_model_along_the_orbit() {
    // sampled every 2 s over the shadow's half-orbit: the lit fraction itself, not only its crossings
    let mut worst: f64 = 0.0;
    for k in 0..1500 {
        let r = pos(1000.0 + 2.0*k as f64);
        worst = worst.max((shadow_fraction(r, SUN) - pop_fine(r)).abs());
    }
    assert!(worst < 1e-6, "worst difference of the lit fraction {worst:e}");
}
