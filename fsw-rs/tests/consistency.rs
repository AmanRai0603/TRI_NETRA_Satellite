//! TS2 (S13.5, docs/S13_INVENTORY.md): the flight filter's consistency, by the two tests of Bar-Shalom, Li and Kirubarajan
//! (Estimation with Applications to Tracking and Navigation, Wiley 2001, section 5.4): the normalised estimation error squared
//! (NEES, e' P^-1 e over the 6 states) and the normalised innovation squared (NIS, y' S^-1 y of each update) are chi-square
//! with the state's and the measurement's degrees of freedom, so their mean over N independent samples lies in
//! [chi2.ppf(0.025, n N)/N, chi2.ppf(0.975, n N)/N] with probability 95 %.
//!
//! The truth is drawn from the filter's own model (a gyro with angle walk arw and rate walk rrw, vector measurements with the
//! stated sigmas, a tracker with its cross-boresight and roll noises), over three orbits' geometries; 50 seeds (the independent
//! samples) each. The expected values are the chi-square's, not the filter's: the band's edges are scipy.stats.chi2.ppf
//! (scipy 1.x), written below with the call that gave them, and the closed form P(0) + arw^2 t for the unobservable axis is
//! the integral of the angle random walk. Nothing in this file is tuned: if a band is missed it is a finding.
#![allow(clippy::needless_range_loop)]
use adcs_fsw::est::Mekf;
use adcs_fsw::math::*;

const SEEDS: usize = 50;

/// The 95 % band of the mean of 50 samples of a chi-square variable with `dof` degrees of freedom:
/// `[chi2.ppf(0.025, dof*50)/50, chi2.ppf(0.975, dof*50)/50]`, from scipy.stats.chi2 (scipy 1.11).
fn band(dof: usize) -> (f64, f64) {
    match dof {
        2 => (1.4844385494984746, 2.5912239437167317),
        3 => (2.359690308058058, 3.716008940075865),
        6 => (5.078246452049795, 6.997489376598305),
        _ => unreachable!(),
    }
}

struct Rng(u64);
impl Rng {
    fn new(seed: u64, orbit: u64, stream: u64) -> Rng { Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ orbit.wrapping_mul(0xBF58_476D_1CE4_E5B9) ^ stream.wrapping_mul(0x94D0_49BB_1331_11EB) ^ 0x1234_5678_9ABC_DEF1) }
    fn next(&mut self) -> f64 {   // splitmix64 -> (0, 1)
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^= z >> 31;
        ((z >> 11) as f64 + 0.5) / (1u64 << 53) as f64
    }
    fn normal(&mut self) -> f64 { (-2.0*self.next().ln()).sqrt()*(2.0*std::f64::consts::PI*self.next()).cos() }
    fn v3(&mut self) -> V3 { [self.normal(), self.normal(), self.normal()] }
}

/// One orbit's geometry: a circular orbit (right ascension of the node 0) of inclination inc at altitude alt, the Sun fixed in
/// the inertial frame, a tilted dipole for the field's direction (the Earth's rotation is left out: 20 minutes).
struct Orbit { n: f64, inc: f64, u0: f64, sun: V3, dip: V3 }
const ORBITS: [(f64, f64, f64, V3, V3); 3] = [
    (400e3, 51.6, 0.3, [0.9, 0.3, 0.3], [0.17, 0.0, -0.985]),
    (550e3, 97.6, 1.9, [0.2, -0.8, 0.55], [0.05, 0.17, -0.984]),
    (800e3, 45.0, 4.1, [-0.5, 0.5, 0.7], [-0.17, 0.10, -0.98]),
];
fn orbit(i: usize) -> Orbit {
    let (alt, inc, u0, sun, dip) = ORBITS[i];
    let a = 6378.137e3 + alt;
    Orbit { n: (3.986004418e14/(a*a*a)).sqrt(), inc: inc.to_radians(), u0, sun: unit(&sun), dip: unit(&dip) }
}
impl Orbit {
    fn rhat(&self, t: f64) -> V3 { let u = self.u0 + self.n*t; [u.cos(), u.sin()*self.inc.cos(), u.sin()*self.inc.sin()] }
    fn field(&self, t: f64) -> V3 {
        let r = self.rhat(t);
        let d = self.dip[0]*r[0] + self.dip[1]*r[1] + self.dip[2]*r[2];
        unit(&[3.0*d*r[0] - self.dip[0], 3.0*d*r[1] - self.dip[1], 3.0*d*r[2] - self.dip[2]])
    }
    fn nadir(&self, t: f64) -> V3 { scale3(&self.rhat(t), -1.0) }
}

type M3 = [[f64; 3]; 3];
fn inv3(a: &M3) -> M3 {
    let c = |i: usize, j: usize| { let (i1, i2, j1, j2) = ((i + 1) % 3, (i + 2) % 3, (j + 1) % 3, (j + 2) % 3); a[i1][j1]*a[i2][j2] - a[i1][j2]*a[i2][j1] };
    let det = a[0][0]*c(0, 0) + a[0][1]*c(0, 1) + a[0][2]*c(0, 2);
    let mut r = [[0.0; 3]; 3];
    for i in 0..3 { for j in 0..3 { r[i][j] = c(j, i)/det; } }
    r
}
fn quad(y: &V3, s: &M3) -> f64 { let si = inv3(s); let mut x = 0.0; for i in 0..3 { for j in 0..3 { x += y[i]*si[i][j]*y[j]; } } x }
fn skew3(a: &V3) -> M3 { [[0.0, -a[2], a[1]], [a[2], 0.0, -a[0]], [-a[1], a[0], 0.0]] }
fn att_block(k: &Mekf) -> M3 { let mut p = [[0.0; 3]; 3]; for i in 0..3 { for j in 0..3 { p[i][j] = k.p[i][j]; } } p }

/// The NIS of a vector update, written out from its definition (not read from the filter): H = [skew(bh) 0] on the attitude
/// block, R = sigma^2 I, y = unit(bm) - bh; S = H P H' + R. The measured vector is of rank 2 (the tangent plane of bh).
fn nis_vector(k: &Mekf, bm: &V3, rr: &V3, sigma: f64) -> (f64, V3, M3) {
    let bh = mat3_vec(&dcm(&k.q), &unit(rr));
    let y = sub3(&unit(bm), &bh);
    let h = skew3(&bh);
    let p = att_block(k);
    let mut s = [[0.0; 3]; 3];
    for i in 0..3 { for j in 0..3 {
        s[i][j] = if i == j { sigma*sigma } else { 0.0 };
        for a in 0..3 { for b in 0..3 { s[i][j] += h[i][a]*p[a][b]*h[j][b]; } }
    } }
    (quad(&y, &s), y, s)
}

/// The NIS of a tracker update: H = [I 0], R = sc^2 I + (sr^2 - sc^2) bs bs', y = 2 vec(conj(q) qm).
fn nis_tracker(k: &Mekf, qm: &Q, sc: f64, sr: f64, bs: &V3) -> (f64, V3, M3) {
    let dq = qmult(&qconj(&k.q), qm);
    let sg = if dq[3] < 0.0 { -1.0 } else { 1.0 };
    let y = [2.0*sg*dq[0], 2.0*sg*dq[1], 2.0*sg*dq[2]];
    let p = att_block(k);
    let mut s = p;
    for i in 0..3 { for j in 0..3 { s[i][j] += (if i == j { sc*sc } else { 0.0 }) + (sr*sr - sc*sc)*bs[i]*bs[j]; } }
    (quad(&y, &s), y, s)
}

fn nees(k: &Mekf, qt: &Q, bt: &V3, scale: f64) -> f64 {
    let dq = qmult(&qconj(qt), &k.q);
    let sg = if dq[3] < 0.0 { -1.0 } else { 1.0 };
    let e = [2.0*sg*dq[0], 2.0*sg*dq[1], 2.0*sg*dq[2], k.b[0] - bt[0], k.b[1] - bt[1], k.b[2] - bt[2]];
    // solve P x = e by Gauss-Jordan elimination (P scaled by `scale`)
    let mut a = [[0.0; 7]; 6];
    for i in 0..6 { for j in 0..6 { a[i][j] = k.p[i][j]*scale; } a[i][6] = e[i]; }
    for c in 0..6 {
        let piv = (c..6).max_by(|&x, &y| a[x][c].abs().partial_cmp(&a[y][c].abs()).unwrap()).unwrap();
        a.swap(c, piv);
        for r in 0..6 { if r != c { let f = a[r][c]/a[c][c]; for j in c..7 { a[r][j] -= f*a[c][j]; } } }
    }
    (0..6).map(|i| e[i]*a[i][6]/a[i][i]).sum()
}

const ARW: f64 = 1e-4;       // rad/sqrt(s)
const RRW: f64 = 1e-6;       // rad/s/sqrt(s)
const DT: f64 = 1.0;
const T_END: usize = 1200;   // s: NEES and NIS are read here, one sample per seed
const SIG_SUN: f64 = 5e-3;
const SIG_MAG: f64 = 1e-2;
const SIG_ES: f64 = 1e-2;
const ST_C: f64 = 3e-5;
const ST_R: f64 = 3e-4;
const BS: V3 = [0.0, 0.0, 1.0];

struct Run { nees: f64, nis: Vec<(usize, f64)>, innov: Vec<Vec<f64>> }   // NIS at T_END by sensor; the innovations' component series by sensor
struct Truth { q: Q, b: V3, w: V3 }
impl Truth {
    fn new(g: &mut Rng) -> Truth {
        let q = qnorm(&[g.normal(), g.normal(), g.normal(), g.normal()]);
        Truth { q, b: scale3(&g.v3(), 2e-4), w: [0.01, -0.02, 0.015] }
    }
    fn step(&mut self, g: &mut Rng) -> V3 {   // the gyro's reading over the step
        self.q = qnorm(&qmult(&self.q, &fromrotvec(&scale3(&self.w, DT))));
        self.b = add3(&self.b, &scale3(&g.v3(), RRW*DT.sqrt()));
        add3(&add3(&self.w, &self.b), &scale3(&g.v3(), ARW/DT.sqrt()))
    }
}

/// A filter that starts 0.05 rad off in attitude with the covariance it states (sa = 0.05, sb = 2e-4): the truth's own draw.
fn start(t: &Truth, g: &mut Rng) -> Mekf {
    let (sa, sb) = (0.05, 2e-4);
    let off = [sa*g.normal(), sa*g.normal(), sa*g.normal()];
    let q0 = qnorm(&qmult(&t.q, &fromrotvec(&off)));
    let mut k = Mekf::new(&q0, sa, sb, ARW, RRW);
    k.b = add3(&t.b, &[sb*g.normal(), sb*g.normal(), sb*g.normal()]);
    k
}

/// The sensors of the vector update (Sun, field, Earth), in the order of the flight's tick; sensor 0, 1, 2.
fn fly_vectors(orb: &Orbit, seed: u64, oi: u64, p_scale: f64) -> Run {
    let mut g = Rng::new(seed, oi, 1);
    let mut t = Truth::new(&mut g);
    let mut k = start(&t, &mut g);
    let sig = [SIG_SUN, SIG_MAG, SIG_ES];
    let mut run = Run { nees: 0.0, nis: vec![], innov: vec![vec![]; 3] };
    for step in 1..=T_END {
        let ts = step as f64*DT;
        let wm = t.step(&mut g);
        k.predict(&wm, DT, false);
        let refs = [orb.sun, orb.field(ts), orb.nadir(ts)];
        for s in 0..3 {
            let u = mat3_vec(&dcm(&t.q), &refs[s]);
            let bm = add3(&u, &scale3(&g.v3(), sig[s]));
            let (chi, y, sm) = nis_vector(&k, &bm, &refs[s], sig[s]);
            if step == T_END { run.nis.push((s, chi)); }
            if step > 600 && seed <= SEEDS as u64 { run.innov[s].push(y[0]/sm[0][0].sqrt()); }
            k.vector(&bm, &refs[s], sig[s], 0.0);
        }
    }
    run.nees = nees(&k, &t.q, &t.b, p_scale);
    run
}

/// The star tracker alone (with the gyro): sensor 0.
fn fly_tracker(seed: u64, oi: u64) -> Run {
    let mut g = Rng::new(seed, oi, 2);
    let mut t = Truth::new(&mut g);
    let mut k = start(&t, &mut g);
    let mut run = Run { nees: 0.0, nis: vec![], innov: vec![vec![]; 1] };
    for step in 1..=T_END {
        let wm = t.step(&mut g);
        k.predict(&wm, DT, false);
        let n = g.v3();   // cross-boresight noise about x and y, roll about the boresight z
        let qm = qnorm(&qmult(&t.q, &fromrotvec(&[ST_C*n[0], ST_C*n[1], ST_R*n[2]])));
        let (chi, y, sm) = nis_tracker(&k, &qm, ST_C, ST_R, &BS);
        if step == T_END { run.nis.push((0, chi)); }
        if step > 600 && seed <= SEEDS as u64 { run.innov[0].push(y[0]/sm[0][0].sqrt()); }
        k.quat(&qm, ST_C, ST_R, &BS, 0.0);
    }
    run.nees = nees(&k, &t.q, &t.b, 1.0);
    run
}

fn mean(x: &[f64]) -> f64 { x.iter().sum::<f64>()/x.len() as f64 }

/// 100 disjoint sets of 50 seeds. A quantity is consistent when its mean over a set lies in the exact 95 % band of 50 samples
/// in 95 % of the sets; the count of sets in band is Binomial(100, 0.95), so that fewer than 87 is a 0.05 % event under
/// consistency (scipy.stats.binom.cdf(86, 100, 0.95) = 4.6e-4) and 87 is the least count the test accepts. A single set of 50
/// seeds misses its band 5 % of the time by chance alone (twelve NIS means and six NEES means are read per run of this file, and
/// two of the twelve missed at seeds 1 to 50: the survey below reads 5,000 seeds a quantity and shows the means at their values).
/// A filter whose covariance is 20 % off lands in band in about 72 sets of 100 (a binomial 99.9 % event to fall below 87).
const SETS: u64 = 100;
const LEAST_IN_BAND: usize = 87;

struct Survey { nees: Vec<f64>, nis: Vec<Vec<f64>> }   // per set: the mean NEES, and the mean NIS of each sensor

fn survey_vectors(oi: usize) -> Survey {
    let o = orbit(oi);
    let (mut nees_m, mut nis_m) = (vec![], vec![vec![]; 3]);
    for set in 0..SETS {
        let runs: Vec<Run> = (1..=SEEDS as u64).map(|s| fly_vectors(&o, set*SEEDS as u64 + s, oi as u64, 1.0)).collect();
        nees_m.push(mean(&runs.iter().map(|r| r.nees).collect::<Vec<_>>()));
        for s in 0..3 { nis_m[s].push(mean(&runs.iter().map(|r| r.nis.iter().find(|x| x.0 == s).unwrap().1).collect::<Vec<_>>())); }
    }
    Survey { nees: nees_m, nis: nis_m }
}
fn survey_tracker(oi: usize) -> Survey {
    let (mut nees_m, mut nis_m) = (vec![], vec![vec![]; 1]);
    for set in 0..SETS {
        let runs: Vec<Run> = (1..=SEEDS as u64).map(|s| fly_tracker(set*SEEDS as u64 + s, oi as u64)).collect();
        nees_m.push(mean(&runs.iter().map(|r| r.nees).collect::<Vec<_>>()));
        nis_m[0].push(mean(&runs.iter().map(|r| r.nis[0].1).collect::<Vec<_>>()));
    }
    Survey { nees: nees_m, nis: nis_m }
}
fn in_band(name: &str, means: &[f64], dof: usize, out: &mut Vec<String>) {
    let (lo, hi) = band(dof);
    let n = means.iter().filter(|m| **m > lo && **m < hi).count();
    eprintln!("{name}: mean {:.4} over {} seeds (expected {dof}), {n} of {SETS} sets of {SEEDS} in the 95 % band {lo:.3} .. {hi:.3}", mean(means), SETS as usize*SEEDS);
    if n < LEAST_IN_BAND { out.push(format!("{name}: {n} of {SETS} sets in band, at least {LEAST_IN_BAND} expected")); }
}

#[test]
fn the_vector_filter_is_consistent_the_nees_and_each_sensors_nis_in_their_chi_square_bands_on_three_orbits() {
    let mut missed = vec![];
    for oi in 0..3 {
        let s = survey_vectors(oi);
        in_band(&format!("vector filter NEES, orbit {oi}"), &s.nees, 6, &mut missed);
        for (i, name) in ["Sun", "magnetometer", "Earth sensor"].iter().enumerate() { in_band(&format!("{name} NIS (2 dof), orbit {oi}"), &s.nis[i], 2, &mut missed); }
    }
    assert!(missed.is_empty(), "{missed:?}");
}

#[test]
fn the_tracker_filter_is_consistent_the_nees_and_the_nis_in_their_chi_square_bands_on_three_orbits() {
    let mut missed = vec![];
    for oi in 0..3 {
        let s = survey_tracker(oi);
        in_band(&format!("tracker filter NEES, orbit {oi}"), &s.nees, 6, &mut missed);
        in_band(&format!("star tracker NIS (3 dof), orbit {oi}"), &s.nis[0], 3, &mut missed);
    }
    assert!(missed.is_empty(), "{missed:?}");
}

#[test]
fn the_innovations_are_white_lag_one_autocorrelation_below_0_1() {
    for oi in 0..3 {
        let o = orbit(oi);
        let mut worst: f64 = 0.0;
        let vr: Vec<Run> = (1..=SEEDS as u64).map(|s| fly_vectors(&o, s, oi as u64, 1.0)).collect();
        let tr: Vec<Run> = (1..=SEEDS as u64).map(|s| fly_tracker(s, oi as u64)).collect();
        let sets: Vec<Vec<&Vec<f64>>> = vec![vr.iter().map(|r| &r.innov[0]).collect(), vr.iter().map(|r| &r.innov[1]).collect(),
                                              vr.iter().map(|r| &r.innov[2]).collect(), tr.iter().map(|r| &r.innov[0]).collect()];
        for (n, set) in sets.iter().enumerate() {
            let (mut num, mut den) = (0.0, 0.0);
            for x in set { for i in 1..x.len() { num += x[i]*x[i - 1]; } for i in 0..x.len() { den += x[i]*x[i]; } }
            let rho = num/den;
            worst = worst.max(rho.abs());
            assert!(rho.abs() < 0.1, "orbit {oi}, sensor {n}: lag-1 autocorrelation {rho:.4}, held below 0.1");
        }
        eprintln!("orbit {oi}: worst |lag-1 autocorrelation| {worst:.4}");
    }
}

#[test]
fn the_axis_a_constant_field_cannot_see_grows_as_p0_plus_arw_squared_t() {
    // A magnetometer alone, in a field constant in the inertial frame, on a body that does not turn: the attitude about the
    // field is unobservable. With the gyro reading zero, the bias known (variance 0) and no rate walk, the angle random walk
    // alone grows its variance: P(t) = P(0) + arw^2 t (the integral of white noise of power arw^2).
    let (sa, arw) = (0.02, 3e-4);
    let r = unit(&[0.3, -0.5, 0.8]);
    // The measurement is the true vector (no noise draw): the closed form is then exact. With a noise draw the estimate's
    // axis wanders by the in-plane error, the covariance (kept in the body frame, not turned with the estimate) gains a
    // cross term between the old axis and the new plane, and the update takes a little of the axis's variance (the
    // diagnostic below measures it); that is the filter's linearisation, not the closed form's.
    let mut worst: f64 = 0.0;
    for seed in 1..=SEEDS as u64 {
        let mut g = Rng::new(seed, 9, 3);
        let q = qnorm(&[g.normal(), g.normal(), g.normal(), g.normal()]);
        let mut k = Mekf::new(&q, sa, 0.0, arw, 0.0);
        let u = mat3_vec(&dcm(&q), &r);   // the unobservable axis in the body frame
        for step in 1..=1000 {
            k.predict(&[0.0; 3], 1.0, false);
            k.vector(&u, &r, 1e-3, 0.0);
            let pa = att_block(&k);
            let mut puu = 0.0;
            for i in 0..3 { for j in 0..3 { puu += u[i]*pa[i][j]*u[j]; } }
            let want = sa*sa + arw*arw*step as f64;
            worst = worst.max(((puu - want)/want).abs());
        }
    }
    assert!(worst < 1e-9, "P along the unobservable axis off P(0) + arw^2 t by {worst:.2e} relative");
}

#[test]
#[ignore = "a diagnostic, run by hand: what the measurement noise does to the unobservable axis's variance"]
fn diagnostic_the_unobservable_axis_with_noisy_measurements() {
    let (sa, arw) = (0.02, 3e-4);
    let r = unit(&[0.3, -0.5, 0.8]);
    for sigma in [1e-4, 1e-3, 1e-2] {
        let mut worst: f64 = 0.0;
        for seed in 1..=SEEDS as u64 {
            let mut g = Rng::new(seed, 9, 3);
            let q = qnorm(&[g.normal(), g.normal(), g.normal(), g.normal()]);
            let mut k = Mekf::new(&q, sa, 0.0, arw, 0.0);
            let u = mat3_vec(&dcm(&q), &r);
            for step in 1..=1000 {
                k.predict(&[0.0; 3], 1.0, false);
                k.vector(&add3(&u, &scale3(&g.v3(), sigma)), &r, sigma, 0.0);
                let pa = att_block(&k);
                let mut puu = 0.0;
                for i in 0..3 { for j in 0..3 { puu += u[i]*pa[i][j]*u[j]; } }
                let want = sa*sa + arw*arw*step as f64;
                worst = worst.max(((puu - want)/want).abs());
            }
        }
        eprintln!("sigma {sigma:e}: the axis's variance off its closed form by {worst:.3e} relative at the worst of 50 seeds x 1000 s");
    }
}
