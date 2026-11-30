//! S12.10b (E12, P12; DR-env-009, owner questions 12 and 13, the defaults, unsigned): the ENGINE's start of both of its orbits
//! (the precision orbit, POP, and the fast orbit) reads the LTAN as mean solar time and takes its elements as mean elements
//! (env_ltan_convention; env_force_model's mean_sun_ra and mean_to_osculating). adcs-pop's tests/mean_start.rs holds the
//! relations; this holds the engine's use of them, through `Truth::new` and the case's own epoch, LTAN and altitude.
//!
//! The expected values are from the sidereal-time relation of mean solar time, GMST = RA(mean Sun) + 12 h + UT (Astronomical
//! Almanac; Meeus 1998, eq. 12.4), brought to J2000 by Meeus's rotation (eq. 21.2, 21.4: zeta, z, theta), and from the closed
//! form of Lagrange's equation for a circular orbit under J2, da = 3/2 J2 Re^2/a sin^2 i cos 2u, never from the code under test.
use adcs_sim::config::Config;
use adcs_sim::run::Truth;
use std::f64::consts::PI;
use std::path::PathBuf;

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


fn build(case: &str, orbit: &str, jd: f64) -> Config {
    let r = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils");
    let c0 = Config::build(&r, "fine_hold_img", &r.join("cases").join(case), 3, &[]).unwrap();
    let ov: Vec<(String, String)> = vec![("engine.orbit".into(), orbit.into()), ("engine.epoch_days".into(), format!("{}", jd - c0.jd0)), ("engine.duration_s".into(), "60".into())];
    Config::build(&r, "fine_hold_img", &r.join("cases").join(case), 3, &ov).unwrap()
}

#[test]
fn both_orbits_start_on_the_mean_sun() {
    for orbit in ["fast", "pop"] {
        for (case, ltan) in [("ais_3u.csv", 6.0), ("ais_img_3u.csv", 10.0)] {
            for jd in [jd_of(2027.0, 2.0, 11.0, 12.0), jd_of(2027.0, 11.0, 3.0, 12.0)] {
                let c = build(case, orbit, jd);
                assert!((c.jd0 - jd).abs() < 1e-6 && (c.ltan_h - ltan).abs() < 1e-12, "{} {}", c.jd0, c.ltan_h);
                let (_t, raan) = Truth::new(&c).unwrap();
                let err = wrap180(raan/D2R - mean_sun_ra_j2000(c.jd0) - (ltan - 12.0)*15.0);
                eprintln!("{orbit} {case} JD {jd}: RAAN - mean Sun RA - (LTAN - 12) 15 deg = {err:.5} deg");
                assert!(err.abs() < 0.01, "{orbit} {case} JD {jd}: {err} deg");
            }
        }
    }
}

#[test]
fn both_orbits_start_from_mean_elements() {
    // at u0 = 0 the osculating a is the mean a (the case's Re + 550 km) plus 3/2 J2 Re^2/a sin^2 i (Lagrange, J2); the fast
    // orbit flies EGM96's J2 (1.08262668e-3, Re 6378137), POP the field's (EGM2008: 1.0826e-3, Re 6378136.3)
    for (orbit, j2, re, mu) in [("fast", 1.08262668e-3, 6378137.0, 3.986004418e14), ("pop", 1.082626e-3, 6378136.3, 3.986004415e14)] {
        let c = build("ais_3u.csv", orbit, jd_of(2027.0, 3.0, 20.0, 12.0));
        let (mut t, _) = Truth::new(&c).unwrap();
        let (r, v) = t.state(0.0).unwrap();
        let rn = (r[0]*r[0] + r[1]*r[1] + r[2]*r[2]).sqrt();
        let a = 1.0/(2.0/rn - (v[0]*v[0] + v[1]*v[1] + v[2]*v[2])/mu);
        let a_mean = 6378137.0 + 550e3;
        let want = 1.5*j2*re*re/a_mean*(c.inc_deg*D2R).sin().powi(2);
        eprintln!("{orbit}: osculating a - mean a = {:.1} m, closed form {want:.1} m", a - a_mean);
        assert!(((a - a_mean) - want).abs() < 0.03*want, "{orbit}: {} vs {want}", a - a_mean);
    }
}
