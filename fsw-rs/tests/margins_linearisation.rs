//! S13.7 (T1, DR-ctl-002): the flight pointing law linearised about zero error, by central differences of the law itself,
//! against the small-angle forms the design's margins read (design/revisions/S13.7/margins.pc, mg_attitude_gains). The
//! expected values are the hand derivation: the error vector is sin(theta/2), theta/2 for a small rotation, so for the PID
//! the torque per radian is Kp/2 and per radian per second Kd, per unit of the integrator Ki; for the LQR the error is
//! taken twice (K2 per radian, K1 per unit of its integrator of 2e, K3 per rad/s); for the sliding mode inside its boundary
//! layer -J (lambda w/2 + Gs (w + lambda theta/2)/phi). Written from the derivation, not from a run.
#![allow(clippy::needless_range_loop)]
use adcs_fsw::ctl::{self, Gains};
use adcs_fsw::math::*;

const J: M3 = [[0.0067, 0.0, 0.0], [0.0, 0.042, 0.0], [0.0, 0.0, 0.042]];
const KP: V3 = [0.010854, 0.06804, 0.06804];
const KD: V3 = [0.02412, 0.1512, 0.1512];
const KI: V3 = [0.00146529, 0.0091854, 0.0091854];
const KLQR: M3 = [[0.0097686, 0.01905626, 0.01707966], [0.061236, 0.11945716, 0.10706653], [0.061236, 0.11945716, 0.10706653]];
const GS: V3 = [0.00072; 3];
const LAMBDA: f64 = 0.45;
const PHI: f64 = 0.0002;

fn gains(law: u8) -> Gains {
    Gains { law, kp: KP, kd: KD, ki: KI, klqr: KLQR, lambda: LAMBDA, phi: PHI, gs: GS, err_max: 0.5, int_max: 0.5 }
}

/// The flight law's torque on axis `ax` for a rotation `theta` about it, a rate `w` about it and an integrator state `iq`.
fn torque(law: u8, ax: usize, theta: f64, w: f64, iq: f64) -> f64 {
    let mut axis = [0.0; 3];
    axis[ax] = 1.0;
    let q = [(theta / 2.0).sin() * axis[0], (theta / 2.0).sin() * axis[1], (theta / 2.0).sin() * axis[2], (theta / 2.0).cos()];
    let mut wv = [0.0; 3];
    wv[ax] = w;
    let mut i_q = [0.0; 3];
    i_q[ax] = iq;
    // dt tiny: the integrator's own step adds e dt, below the differences' resolution
    ctl::control_law(&q, &wv, &[0.0, 0.0, 0.0, 1.0], &[0.0; 3], &mut i_q, 1e-12, &gains(law), &J, &[0.0; 3], &[0.0; 3])[ax]
}

fn slope(f: impl Fn(f64) -> f64, h: f64) -> f64 { (f(h) - f(-h)) / (2.0 * h) }

#[test]
fn pid_is_half_the_rotation_per_radian() {
    for ax in 0..3 {
        let d_theta = slope(|x| torque(0, ax, x, 0.0, 0.0), 1e-6);
        let d_w = slope(|x| torque(0, ax, 0.0, x, 0.0), 1e-6);
        let d_i = slope(|x| torque(0, ax, 0.0, 0.0, x), 1e-6);
        assert!((d_theta + KP[ax] / 2.0).abs() < 1e-9, "axis {ax}: d tau / d theta {d_theta}");
        assert!((d_w + KD[ax]).abs() < 1e-9, "axis {ax}: d tau / d w {d_w}");
        assert!((d_i + KI[ax]).abs() < 1e-9, "axis {ax}: d tau / d i_q {d_i} (i_q integrates e = theta/2, so Ki/2 per integral of theta)");
    }
}

#[test]
fn lqr_takes_twice_the_error() {
    for ax in 0..3 {
        let d_theta = slope(|x| torque(1, ax, x, 0.0, 0.0), 1e-6);
        let d_w = slope(|x| torque(1, ax, 0.0, x, 0.0), 1e-6);
        let d_i = slope(|x| torque(1, ax, 0.0, 0.0, x), 1e-6);
        assert!((d_theta + KLQR[ax][1]).abs() < 1e-9, "axis {ax}: d tau / d theta {d_theta}");
        assert!((d_w + KLQR[ax][2]).abs() < 1e-9, "axis {ax}: d tau / d w {d_w}");
        assert!((d_i + KLQR[ax][0]).abs() < 1e-9, "axis {ax}: d tau / d i_q {d_i} (i_q integrates 2e = theta)");
    }
}

#[test]
fn sliding_mode_inside_its_boundary_layer() {
    for ax in 0..3 {
        let j = J[ax][ax];
        let d_theta = slope(|x| torque(2, ax, x, 0.0, 0.0), 1e-6);
        let d_w = slope(|x| torque(2, ax, 0.0, x, 0.0), 1e-6);
        let kp = j * GS[ax] * LAMBDA / (2.0 * PHI);
        let kd = j * (LAMBDA / 2.0 + GS[ax] / PHI);
        assert!((d_theta + kp).abs() < 1e-9 * kp.max(1.0), "axis {ax}: d tau / d theta {d_theta} against {}", -kp);
        assert!((d_w + kd).abs() < 1e-9 * kd.max(1.0), "axis {ax}: d tau / d w {d_w} against {}", -kd);
    }
}
