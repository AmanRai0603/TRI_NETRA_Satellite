//! S13.16: the Earth's rate is the frame's rotation extracted exactly (design/revisions/S13.16/earthframes.pc), not a central
//! difference of it, which read (omega d)^2 / 6 of itself short (S13.12's finding, docs/S13_PROGRESS.md).
//!
//! Referents (none from the code under test): a frame that turns about a known axis by a known rate has exactly that rate (the
//! rotation matrix by Rodrigues' formula, written here), and the central difference's own shortfall is (omega d)^2 / 6 by
//! the Taylor series of the sine (written here).
use adcs_pop::gen::earthframes::earth_rate_from;

/// Rodrigues' rotation about the unit axis `a` by `th` (the active rotation: the frame's turn).
fn rodrigues(a: [f64; 3], th: f64) -> [[f64; 3]; 3] {
    let (s, c) = (th.sin(), th.cos());
    let k = [[0.0, -a[2], a[1]], [a[2], 0.0, -a[0]], [-a[1], a[0], 0.0]];
    let mut r = [[0.0; 3]; 3];
    for i in 0..3 {
        for j in 0..3 {
            let kk: f64 = (0..3).map(|m| k[i][m] * k[m][j]).sum();
            r[i][j] = (if i == j { 1.0 } else { 0.0 }) + s * k[i][j] + (1.0 - c) * kk;
        }
    }
    r
}

#[test]
fn a_uniform_turn_has_exactly_its_rate() {
    let w0 = 7.292115e-5; // rad/s, the Earth's mean rate (IERS Conventions 2010, table 1.1), as a number to turn by
    let d = 15.0;
    let n = [1.0 / 3.0, 2.0 / 3.0, 2.0 / 3.0]; // a unit axis
    for t0 in [0.0, 1234.5, 40000.0] {
        let (ctp, ctm) = (rodrigues(n, w0 * (t0 + d)), rodrigues(n, w0 * (t0 - d)));
        let w = earth_rate_from(ctp, ctm, d);
        for k in 0..3 {
            assert!((w[k] - w0 * n[k]).abs() < 1e-12 * w0, "axis {k} at {t0}: {} against {}", w[k], w0 * n[k]);
        }
    }
}

#[test]
fn the_old_central_difference_was_short_by_omega_d_squared_over_six() {
    // for a turn about z: ((Ct(+d) - Ct(-d)) / 2 d) C0 reads sin(omega d) / d, so (omega d)^2 / 6 short; the exact rate has none
    let (w0, d): (f64, f64) = (7.292115e-5, 15.0);
    let short = (w0 * d).powi(2) / 6.0;
    assert!(short > 1.9e-7 && short < 2.1e-7, "{short:e}");
    let (ctp, ctm) = (rodrigues([0.0, 0.0, 1.0], w0 * d), rodrigues([0.0, 0.0, 1.0], -w0 * d));
    let w = earth_rate_from(ctp, ctm, d);
    assert!((w[2] / w0 - 1.0).abs() < 1e-12, "{:e} of itself from the true rate, the old reading was {short:e} short", w[2] / w0 - 1.0);
}

#[test]
fn a_frame_that_does_not_turn_has_no_rate() {
    let i = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    assert_eq!(earth_rate_from(i, i, 15.0), [0.0, 0.0, 0.0]);
}
