//! S12.10b (P12, E12; DR-env-009, owner questions 12 and 13, the defaults, the developer's proposal, unsigned): the
//! sun-synchronous start takes its RAAN from the LTAN as MEAN solar time (the mean Sun's right ascension, not the apparent
//! Sun's, so the equation of time is out of it) and its elements as MEAN elements of J2 (Kozai/Brouwer first-order, near
//! circular), converted to the osculating state the integrator starts from.
//!
//! Every expected value here is from a source or a closed form stated in the test, never from the code under test:
//!  - the mean Sun's right ascension from the sidereal-time relation of mean solar time, GMST = RA(mean Sun) + 12 h + UT
//!    (Astronomical Almanac; Meeus, Astronomical Algorithms, 2nd ed., ch. 12 eq. 12.4 for GMST and ch. 28), brought from the
//!    equator of date to J2000 by the rotation of Meeus eq. 21.2 and 21.4 (zeta, z, theta), whole, not the small-angle sum
//!    the design uses;
//!  - the short-period term of a circular orbit's semi-major axis, integrated from Lagrange's planetary equation for the J2
//!    disturbing function: da = 3/2 J2 Re^2/a sin^2 i cos 2u;
//!  - the time average of the osculating elements of a J2 orbit, which is what a mean element is (Kozai 1959);
//!  - the sun-synchronous node rate, 360 deg per tropical year (Vallado 2013, section 9.6).
use adcs_pop::accel::{sso_initial, Forces, Sc, World};
use adcs_pop::frames::{Build, FrameOpt};
use adcs_pop::gravity::{Field, GravityForceCfg, GravityModel};
use adcs_pop::integ::{self, Opts};
use adcs_pop::la::I3;
use std::f64::consts::PI;

const D2R: f64 = PI/180.0;

fn jd_of(y: f64, mo: f64, d: f64, h: f64) -> f64 {
    // Meeus ch. 7, the Gregorian calendar
    let (y, m) = if mo <= 2.0 { (y - 1.0, mo + 12.0) } else { (y, mo) };
    let a = (y/100.0).floor();
    let b = 2.0 - a + (a/4.0).floor();
    (365.25*(y + 4716.0)).floor() + (30.6001*(m + 1.0)).floor() + d + b - 1524.5 + h/24.0
}

fn wrap180(x: f64) -> f64 { let r = x.rem_euclid(360.0); if r > 180.0 { r - 360.0 } else { r } }

/// Meeus eq. 21.2 and 21.4: (RA, Dec) at J2000 to the mean equator and equinox of date, T Julian centuries from J2000.
fn precess(a0: f64, d0: f64, t: f64) -> (f64, f64) {
    let s = D2R/3600.0;
    let zeta = (2306.2181*t + 0.30188*t*t + 0.017998*t*t*t)*s;
    let z = (2306.2181*t + 1.09468*t*t + 0.018203*t*t*t)*s;
    let th = (2004.3109*t - 0.42665*t*t - 0.041833*t*t*t)*s;
    let a = d0.cos()*(a0 + zeta).sin();
    let b = th.cos()*d0.cos()*(a0 + zeta).cos() - th.sin()*d0.sin();
    let c = th.sin()*d0.cos()*(a0 + zeta).cos() + th.cos()*d0.sin();
    (a.atan2(b) + z, c.asin())
}

/// The mean Sun's right ascension at J2000 [deg] at a UTC Julian date (UT1 taken as UTC, 0.9 s at most = 4e-5 deg).
fn mean_sun_ra_j2000(jd: f64) -> f64 {
    let t = (jd - 2451545.0)/36525.0;
    let gmst = 280.46061837 + 360.98564736629*(jd - 2451545.0) + 0.000387933*t*t - t*t*t/38710000.0;       // Meeus 12.4
    let ut = 360.0*(jd + 0.5 - (jd + 0.5).floor());
    let ra_date = (gmst - 180.0 - ut)*D2R;                  // GMST = RA(mean Sun) + 12 h + UT, the mean Sun on the equator of date
    // the point (ra_date, 0) of the equator of date at J2000: the image of the J2000 unit vectors under Meeus's rotation, transposed
    let img = |a: f64, d: f64| { let (ra, de) = precess(a, d, t); [de.cos()*ra.cos(), de.cos()*ra.sin(), de.sin()] };
    let (ex, ey, ez) = (img(0.0, 0.0), img(PI/2.0, 0.0), img(0.0, PI/2.0));
    let u = [ra_date.cos(), ra_date.sin(), 0.0];
    let v = [ex[0]*u[0] + ex[1]*u[1] + ex[2]*u[2], ey[0]*u[0] + ey[1]*u[1] + ey[2]*u[2], ez[0]*u[0] + ez[1]*u[1] + ez[2]*u[2]];
    v[1].atan2(v[0])/D2R
}

fn world(epoch: [f64; 6], gravity: GravityForceCfg) -> World {
    let mut f = Forces::sils(1.3);
    f.gravity = gravity;
    f.thirdbody = None; f.drag = None; f.srp = None; f.erp = None; f.relativity = None; f.solidtides = false; f.oceantides = false; f.empirical = None;
    World::new(epoch, Build::Gmst, FrameOpt::default(), Field::default_field(), f,
        Sc { mass: 4.0, aref: 0.03, cd: None, cr: None, r_bi: I3, srp_facets: vec![], drag_facets: None }, None, None).unwrap()
}

/// The world the start is taken in: the epoch alone is read from it (the SILS force set, as the engine builds it).
fn start_world(epoch: [f64; 6]) -> World {
    World::new(epoch, Build::Gmst, FrameOpt::default(), Field::default_field(), Forces::sils(1.3),
        Sc { mass: 4.0, aref: 0.03, cd: None, cr: None, r_bi: I3, srp_facets: vec![], drag_facets: None }, None, None).unwrap()
}

#[test]
fn ltan_is_mean_solar_time() {
    // the two dates the apparent Sun is farthest from the mean (the equation of time near its extremes), and four more
    for (y, mo, d, h) in [(2027.0, 2.0, 11.0, 12.0), (2027.0, 11.0, 3.0, 12.0), (2027.0, 5.0, 14.0, 0.0), (2027.0, 7.0, 26.0, 6.0), (2026.0, 12.0, 25.0, 18.0), (2030.0, 4.0, 15.0, 9.0)] {
        let jd = jd_of(y, mo, d, h);
        let w = start_world([y, mo, d, h, 0.0, 0.0]);
        for ltan in [6.0, 10.5, 22.5] {
            let (_, _, raan) = sso_initial(&w, 550.0, 0.0, 97.593, ltan, 0.0, 0.0).unwrap();
            let err = wrap180(raan/D2R - mean_sun_ra_j2000(jd) - (ltan - 12.0)*15.0);
            eprintln!("{y}-{mo}-{d} {h} h, LTAN {ltan}: RAAN - mean Sun RA - (LTAN - 12) 15 deg = {err:.5} deg");
            assert!(err.abs() < 0.01, "{y}-{mo}-{d} {h} h, LTAN {ltan}: {err} deg");
        }
    }
}

/// The osculating a, i, e [m, rad, -] of a state.
fn osc(r: [f64; 3], v: [f64; 3], mu: f64) -> (f64, f64, f64) {
    let dot = |a: [f64; 3], b: [f64; 3]| a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
    let h = [r[1]*v[2] - r[2]*v[1], r[2]*v[0] - r[0]*v[2], r[0]*v[1] - r[1]*v[0]];
    let (rn, v2) = (dot(r, r).sqrt(), dot(v, v));
    let a = 1.0/(2.0/rn - v2/mu);
    let rv = dot(r, v);
    let ev = [(v2 - mu/rn)*r[0]/mu - rv*v[0]/mu, (v2 - mu/rn)*r[1]/mu - rv*v[1]/mu, (v2 - mu/rn)*r[2]/mu - rv*v[2]/mu];
    (a, (h[2]/dot(h, h).sqrt()).acos(), dot(ev, ev).sqrt())
}

/// Fly the world from (r0, v0) for `t_end` s; the osculating nodes on a 10 s grid: (t, a, i, e, node unwrapped).
fn fly(w: &mut World, r0: [f64; 3], v0: [f64; 3], t_end: f64, mu: f64) -> Vec<(f64, f64, f64, f64, f64)> {
    let y0 = [r0[0], r0[1], r0[2], v0[0], v0[1], v0[2]];
    let o = Opts { rtol: 1e-12, atol: 1e-9, ..Opts::default() };
    let s = integ::rk78(|t, y| { let (a, ..) = w.accel(t, &[y[0], y[1], y[2]], &[y[3], y[4], y[5]]).unwrap(); [y[3], y[4], y[5], a[0], a[1], a[2]] }, 0.0, t_end, y0, &o).unwrap();
    let (mut out, mut t, mut prev, mut om) = (vec![], 0.0, f64::NAN, 0.0);
    while t <= t_end {
        let y = integ::hermite(&s, t);
        let (r, v) = ([y[0], y[1], y[2]], [y[3], y[4], y[5]]);
        let h = [r[1]*v[2] - r[2]*v[1], r[2]*v[0] - r[0]*v[2]];
        let now = h[0].atan2(-h[1]);
        om = if prev.is_nan() { now } else { let mut d = now - prev; while d > 3.0 { d -= 2.0*PI; } while d < -3.0 { d += 2.0*PI; } om + d };
        prev = now;
        let (a, i, e) = osc(r, v, mu);
        out.push((t, a, i, e, om));
        t += 10.0;
    }
    out
}

#[test]
fn the_start_is_mean_elements_converted_to_osculating() {
    let field = Field::default_field();
    let (mu, re, j2) = (field.gm, field.re, field.j[0]);
    let ws = start_world([2027.0, 3.0, 20.0, 12.0, 0.0, 0.0]);
    let mut w = world([2027.0, 3.0, 20.0, 12.0, 0.0, 0.0], GravityForceCfg { model: GravityModel::Zonal(2), degree: 2, order: None });
    let inc = 97.593;
    let a_mean = adcs_pop::gen::de440::de440_constants().re_earth + 550e3;
    // (1) at u = 0 and u = 90 deg the osculating a is the mean a plus the closed-form short-period term (Lagrange, J2)
    for (u0, cos2u) in [(0.0, 1.0), (90.0, -1.0), (45.0, 0.0)] {
        let (r, v, _) = sso_initial(&ws, 550.0, 0.0, inc, 6.0, 0.0, u0).unwrap();
        let (a, ..) = osc(r, v, mu);
        let want = 1.5*j2*re*re/a_mean*(inc*D2R).sin().powi(2)*cos2u;
        eprintln!("u0 {u0}: osculating a - mean a = {:.1} m, closed form {want:.1} m", a - a_mean);
        assert!(((a - a_mean) - want).abs() < 0.02*want.abs().max(100.0), "u0 {u0}: {} vs {want}", a - a_mean);
    }
    // (2) flown under J2, the time average of the osculating a and i over 15 orbits is the mean a and i asked for
    let n = (mu/a_mean.powi(3)).sqrt();
    let t_end = 15.0*2.0*PI/n;
    for u0 in [0.0, 90.0] {
        let (r, v, _) = sso_initial(&ws, 550.0, 0.0, inc, 6.0, 0.0, u0).unwrap();
        let s = fly(&mut w, r, v, t_end, mu);
        let m = s.len() as f64;
        let (a, i) = (s.iter().map(|x| x.1).sum::<f64>()/m, s.iter().map(|x| x.2).sum::<f64>()/m);
        eprintln!("u0 {u0}: mean of the osculating a {:.1} m from the mean asked ({:.1} m); i {:.5} deg from {inc}", a - a_mean, a_mean, i/D2R - inc);
        assert!((a - a_mean).abs() < 40.0, "u0 {u0}: mean a off by {} m", a - a_mean);
        assert!((i/D2R - inc).abs() < 3e-4, "u0 {u0}: mean i off by {} deg", i/D2R - inc);
    }
}

/// The slope [deg/day] of (the flown node - the mean Sun's right ascension) over `days`, the osculating node on a 10 s grid
/// (least squares, so the short-period terms average out), for a start at argument of latitude u0 on the zonal field of degree `zd`.
fn drift(zd: usize, u0: f64, days: f64) -> f64 {
    let mu = Field::default_field().gm;
    let epoch = [2027.0, 2.0, 11.0, 12.0, 0.0, 0.0];
    let ws = start_world(epoch);
    let mut w = world(epoch, GravityForceCfg { model: GravityModel::Zonal(zd), degree: zd, order: None });
    let jd0 = jd_of(2027.0, 2.0, 11.0, 12.0);
    let (r, v, _) = sso_initial(&ws, 550.0, 0.0, 97.593, 6.0, 0.0, u0).unwrap();
    let s = fly(&mut w, r, v, days*86400.0, mu);
    let sun0 = mean_sun_ra_j2000(jd0);
    let (mut ts, mut dv) = (vec![], vec![]);
    for x in &s {
        let mut ds = mean_sun_ra_j2000(jd0 + x.0/86400.0) - sun0; while ds > 180.0 { ds -= 360.0; } while ds < -180.0 { ds += 360.0; }
        ts.push(x.0/86400.0);
        dv.push((x.4 - s[0].4)/D2R - ds);
    }
    let m = ts.len() as f64;
    let (mt, md) = (ts.iter().sum::<f64>()/m, dv.iter().sum::<f64>()/m);
    ts.iter().zip(&dv).map(|(t, d)| (t - mt)*(d - md)).sum::<f64>()/ts.iter().map(|t| (t - mt).powi(2)).sum::<f64>()
}

#[test]
fn the_node_drift_against_the_mean_sun_does_not_depend_on_where_the_start_is_taken() {
    // POP J2-J6, 550 km, 30 days. Osculating elements taken as mean put the mean a 9.4 km off at u0 = 0 and the other way at 90
    // deg (the drift goes as a^-3.5: +-0.005 deg/day); mean elements take the same mean orbit from any phase. The drift of the
    // case's inclination itself is not zero: the closed form 97.593 deg is J2's first order (see the next test).
    let d: Vec<f64> = [0.0, 90.0, 180.0, 270.0].iter().map(|&u| drift(6, u, 30.0)).collect();
    eprintln!("node drift against the mean Sun, J2-J6, 30 days, u0 0 90 180 270: {d:.6?} deg/day");
    let (lo, hi) = (d.iter().cloned().fold(f64::INFINITY, f64::min), d.iter().cloned().fold(f64::NEG_INFINITY, f64::max));
    assert!(hi - lo < 3e-4, "the drift moves by {} deg/day with the start's phase", hi - lo);
}

#[test]
fn the_node_keeps_the_mean_sun_to_the_second_order_of_j2() {
    // the first-order sun-synchronous inclination (97.593 deg) holds the node on the mean Sun on a J2 field to J2's second
    // order (Kozai 1959: Omega-dot has terms in J2^2 about 1e-3 of itself, 0.001 deg/day): 0.0008 measured, 0.001 the limit.
    // J2-J6 adds J4 and J6's own secular terms (-0.0022 deg/day in all at 97.593): the case's inclination is the J2
    // closed form, which a J2-J6 sun-synchronous orbit would not take (S12_PROGRESS, S12.10b).
    let d2 = drift(2, 0.0, 30.0);
    eprintln!("node drift against the mean Sun, J2 only, 30 days: {d2:.6} deg/day");
    assert!(d2.abs() < 1e-3, "J2 only: {d2} deg/day");
}

#[test]
fn the_cases_inclination_is_the_j2_sun_synchronous_closed_form_at_the_mean_a() {
    // Vallado 2013, 9.6: cos i = -rate / (3/2 n J2 (Re/a)^2), rate = 2 pi per tropical year, n = sqrt(mu/a^3), a the MEAN a
    let f = Field::default_field();
    let a = adcs_pop::gen::de440::de440_constants().re_earth + 550e3;
    let n = (f.gm/(a*a*a)).sqrt();
    let rate = 2.0*PI/(365.2422*86400.0);
    let inc = (-rate/(1.5*n*f.j[0]*(f.re/a).powi(2))).acos()/D2R;
    let case = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../matlab_sils/cases/ais_3u.csv")).unwrap();
    let line = case.lines().find(|l| l.starts_with("orbit,orbit.inc,")).unwrap();
    let stated: f64 = line.split(',').nth(4).unwrap().parse().unwrap();
    eprintln!("closed form {inc:.4} deg, the case states {stated}");
    assert!((inc - stated).abs() < 0.002, "{inc} vs {stated}");
}
