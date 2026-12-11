//! S12.10a (E13; DR-env-010, owner question 14, the developer's proposal, unsigned): the Earth's albedo and infrared for the
//! attitude torques are Knocke, Ries and Tapley (1988)'s zonal model over the visible Earth, with Knocke's constants. Before:
//! a point at the nadir with an albedo of 0.30 (the code's comment cited 0.31) and 237 W/m^2 (cited 235), one value the
//! world over.
//!
//! The expected constants are the source's, written here by hand, never read from the code under test: Knocke, Ries and
//! Tapley (1988), Earth radiation pressure effects on satellites, AIAA 88-4292, as Orekit 12.2 transcribes it
//! (org/orekit/forces/radiation/KnockeRediffusedForceModel.java, Apache-2.0; orekit-12.2-sources.jar from Maven Central,
//! sha256 791ffba6a4cc3abc376b9904abdd553098fe6cfd048b97f401793c39f4cb3333): A0 0.34, C0 0, C1 0.10, C2 0, A2 0.29 (the
//! albedo); E0 0.68, K0 0, K1 -0.07, K2 0, E2 -0.18 (the emissivity); the periodic terms' reference epoch 22 December 1981
//! ("without more precision ... midnight, UTC"), their pulsation 2 pi over the Julian year; the emitted flux e S / 4. The
//! paper itself was not to hand.
//!
//! The rings the point form is held to are env_erp_force's (adcs-pop's erp_knocke, 16 rings of 48 segments: the precision
//! orbit's Earth radiation pressure, an implementation separate from the torques').
use adcs_pop::gen::erp;
use adcs_sim_core::gen::{albedo, earthir, radiation};
use adcs_sim_core::torques::Facets;

const RE: f64 = 6378137.0;
const C: f64 = 299792458.0;
const TSI: f64 = 1361.0;            // env_erp_force's irradiance (de440_constants().tsi): the scale both sides take here
const AU: f64 = 149597870700.0;

/// The Julian date of a Gregorian calendar date at 0 h (Fliegel and Van Flandern 1968, the day number less a half).
fn jd_0h(y: i64, m: i64, d: i64) -> f64 {
    let a = (m - 14)/12;
    let jdn = (1461*(y + 4800 + a))/4 + (367*(m - 2 - 12*a))/12 - (3*((y + 4900 + a)/100))/4 + d - 32075;
    jdn as f64 - 0.5
}

fn unit(v: [f64; 3]) -> [f64; 3] { let n = (v[0]*v[0] + v[1]*v[1] + v[2]*v[2]).sqrt(); [v[0]/n, v[1]/n, v[2]/n] }
fn dot(a: [f64; 3], b: [f64; 3]) -> f64 { a[0]*b[0] + a[1]*b[1] + a[2]*b[2] }

/// Knocke's albedo and emissivity written from the source's constants (not the code's), at latitude lat on Julian date jd.
fn knocke_source(lat: f64, jd: f64) -> (f64, f64) {
    let x = 2.0*std::f64::consts::PI/365.25*(jd - jd_0h(1981, 12, 22));
    let s = lat.sin();
    let p2 = 0.5*(3.0*s*s - 1.0);
    let a1 = 0.0 + 0.10*x.cos() + 0.0*x.sin();
    let e1 = 0.0 - 0.07*x.cos() + 0.0*x.sin();
    (0.34 + a1*s + 0.29*p2, 0.68 + e1*s - 0.18*p2)
}

#[test]
fn knockes_constants_are_the_sources() {
    assert_eq!((albedo::KNOCKE_A0, albedo::KNOCKE_C0, albedo::KNOCKE_C1, albedo::KNOCKE_C2, albedo::KNOCKE_A2), (0.34, 0.0, 0.10, 0.0, 0.29));
    assert_eq!((earthir::KNOCKE_E0, earthir::KNOCKE_K0, earthir::KNOCKE_K1, earthir::KNOCKE_K2, earthir::KNOCKE_E2), (0.68, 0.0, -0.07, 0.0, -0.18));
    assert_eq!(albedo::KNOCKE_T0_JD, jd_0h(1981, 12, 22), "22 December 1981, 0 h UTC");
    assert_eq!(albedo::KNOCKE_T0_JD, 2444960.5);
    assert_eq!(albedo::KNOCKE_YEAR_D, 365.25, "the Julian year");
    // the zonal model as the source writes it, at several latitudes and dates
    for &jd in &[2461406.5, 2461497.25, 2461590.0, 2461700.75] {
        for &lat_deg in &[-80.0, -45.0, -10.0, 0.0, 23.0, 51.6, 89.0] {
            let lat: f64 = (lat_deg as f64).to_radians();
            let (a, e) = knocke_source(lat, jd);
            assert!((albedo::knocke_albedo(lat, jd) - a).abs() < 1e-14, "albedo at {lat_deg} deg, JD {jd}");
            assert!((earthir::knocke_emissivity(lat, jd) - e).abs() < 1e-14, "emissivity at {lat_deg} deg, JD {jd}");
        }
    }
    // the point form's infrared: e S/4 over c, times the view factor (Re/r)^2 (the source's e S/4)
    let r = [(RE + 550e3)*0.6, 0.0, (RE + 550e3)*0.8];
    let p_sun = TSI/C;
    let (_, e) = knocke_source(0.8f64.asin(), 2461406.5);
    let want = e*p_sun/4.0*(RE/(RE + 550e3)).powi(2);
    assert!((earthir::earth_ir_pressure(r, p_sun, 2461406.5)/want - 1.0).abs() < 1e-13);
}

/// A satellite 550 km up at latitude lat_deg (longitude 0 in the frame) with the Sun 60 deg from its zenith, turned az_deg
/// about it from the east: the position and the Sun's (geocentric, 1 AU).
fn geometry(lat_deg: f64, az_deg: f64) -> ([f64; 3], [f64; 3]) {
    let (la, az, z60) = (lat_deg.to_radians(), az_deg.to_radians(), 60f64.to_radians());
    let up = [la.cos(), 0.0, la.sin()];
    let east = [0.0, 1.0, 0.0];
    let north = [-la.sin(), 0.0, la.cos()];
    let h = [az.cos()*east[0] + az.sin()*north[0], az.cos()*east[1] + az.sin()*north[1], az.cos()*east[2] + az.sin()*north[2]];
    let s = unit([z60.cos()*up[0] + z60.sin()*h[0], z60.cos()*up[1] + z60.sin()*h[1], z60.cos()*up[2] + z60.sin()*h[2]]);
    let r = [(RE + 550e3)*up[0], (RE + 550e3)*up[1], (RE + 550e3)*up[2]];
    (r, [AU*s[0], AU*s[1], AU*s[2]])
}

/// The rings' pressures [Pa] on a plate facing the nadir (short wave, long wave): env_erp_force's cannonball acceleration
/// per CrA/m along the zenith, which is each element's irradiance times its cosine on that plate, over c.
fn pop_rings(r: [f64; 3], r_sun: [f64; 3], doy: f64) -> (f64, f64) { pop_rings_n(r, r_sun, doy, 16, 48) }

fn pop_rings_n(r: [f64; 3], r_sun: [f64; 3], doy: f64, nrings: i64, nseg: i64) -> (f64, f64) {
    let (_, comp) = erp::erp_knocke(r, r_sun, 1.0, doy, nrings, nseg);
    let z = unit(r);
    (dot(comp.sw, z), dot(comp.lw, z))
}

/// 2027-03-01 0 h UTC, and the day env_erp_force is given for it: env_erp_force counts its seasons from the year's start (the
/// Octave POP's zonalCoeffs, t0 = 0), Knocke from 22 December 1981, so it is given the day that puts its season at Knocke's
/// phase on that date, (jd - t0) less whole Julian years: 16505 d - 45 x 365.25 d = 68.75 d.
fn date() -> (f64, f64) {
    let jd = 2461465.5;
    let days = jd - jd_0h(1981, 12, 22);
    (jd, days - 365.25*(days/365.25).floor())
}

#[test]
fn the_point_form_is_within_ten_percent_of_the_rings_at_550_km_and_sun_zenith_60_deg() {
    let (jd, doy) = date();
    let p_sun = TSI/C;
    let mut worst: f64 = 0.0;
    for &lat in &[-60.0, -30.0, 0.0, 30.0, 60.0] {
        for &az in &[0.0, 90.0, 180.0, 270.0] {
            let (r, r_sun) = geometry(lat, az);
            let sun_rel = [r_sun[0] - r[0], r_sun[1] - r[1], r_sun[2] - r[2]];
            let (sw, lw) = pop_rings(r, r_sun, doy);
            let pa = albedo::albedo_pressure(r, sun_rel, p_sun, jd);
            let pi = earthir::earth_ir_pressure(r, p_sun, jd);
            for (name, point, rings) in [("albedo", pa, sw), ("infrared", pi, lw)] {
                let d = point/rings - 1.0;
                assert!(d.abs() < 0.10, "{name} at latitude {lat} deg, azimuth {az} deg: point {point:e} Pa, rings {rings:e} Pa ({:+.1} %)", 100.0*d);
                worst = worst.max(d.abs());
            }
        }
    }
    eprintln!("point against rings, 550 km, Sun zenith 60 deg: worst {:.2} %", 100.0*worst);
}

#[test]
fn the_torques_rings_match_env_erp_forces_rings_on_a_plate_facing_the_nadir() {
    // the torques' quadrature (radiation.pc: rings in the nadir angle seen from the satellite) against env_erp_force's
    let (jd, doy) = date();
    let p_sun = TSI/C;
    for &lat in &[-60.0, 0.0, 45.0] {
        for &az in &[0.0, 135.0] {
            let (r, r_sun) = geometry(lat, az);
            let sun_rel = [r_sun[0] - r[0], r_sun[1] - r[1], r_sun[2] - r[2]];
            let z = unit(r);
            let (sw, lw) = pop_rings_n(r, r_sun, doy, 64, 192);
            let (s16, l16) = pop_rings(r, r_sun, doy);
            let (zz, e1, e2) = radiation::earth_light_frame(r);
            let shat = unit([r_sun[0], r_sun[1], r_sun[2]]);
            let (mut psw, mut plw) = (0.0, 0.0);
            for ir in 0..radiation::EARTH_LIGHT_NETA {
                for js in 0..radiation::EARTH_LIGHT_NAZ {
                    let (u, a, b) = radiation::earth_light_element(r, zz, e1, e2, shat, p_sun, jd, ir, js);
                    let k = -dot(u, z);
                    psw += a*k;
                    plw += b*k;
                }
            }
            let _ = sun_rel;
            eprintln!("nadir plate at {lat}, {az}: ours/fine {:.4} {:.4}, 16x48/fine {:.4} {:.4}", psw/sw, plw/lw, s16/sw, l16/lw);
            assert!((psw/sw - 1.0).abs() < 0.02, "short wave at {lat}, {az}: {psw:e} against {sw:e}");
            assert!((plw/lw - 1.0).abs() < 0.02, "long wave at {lat}, {az}: {plw:e} against {lw:e}");
        }
    }
}

#[test]
fn the_earth_light_torque_is_the_rings_beams_on_the_faces() {
    // the torque of the rings (env_erp_torque_source 1) against each of env_erp_force's 16 x 48 elements as a beam on the
    // same faces (radiation_torque): the same model by another quadrature, within 3 % of the torque's size
    let g = Facets::boxed(&[0.1, 0.1, 0.34], &[0.006, 0.014, -0.013], 0.8, 0.8, 0.05, 0.6, 0.5);
    let (jd, doy) = date();
    let p_sun = TSI/C;
    for &(lat, az, ang) in &[(0.0, 0.0, 0.0), (40.0, 90.0, 0.7), (-70.0, 200.0, 2.1)] {
        let (r, r_sun) = geometry(lat, az);
        let sun_rel = [r_sun[0] - r[0], r_sun[1] - r[1], r_sun[2] - r[2]];
        // an attitude turned ang rad about a skew axis
        let ax = unit([0.3, -0.5, 0.8]);
        let (s, c) = (ang as f64).sin_cos();
        let mut rm = [[0.0; 3]; 3];
        for i in 0..3 { for j in 0..3 {
            let k = [[0.0, -ax[2], ax[1]], [ax[2], 0.0, -ax[0]], [-ax[1], ax[0], 0.0]];
            rm[i][j] = if i == j { c } else { 0.0 } + (1.0 - c)*ax[i]*ax[j] - s*k[i][j];
        } }
        let tau = radiation::earth_light_torque(rm, r, sun_rel, p_sun, jd, g, radiation::EARTHLIGHTSOURCE_RINGS);
        let (zhat, e1, e2, shat, rho_max) = erp::cap_frame(r, r_sun);
        let mut want = [0.0; 3];
        for ir in 1..=16 { for js in 1..=48 {
            let (vis, n_el, es, cos_e, da, rho, la) = erp::cap_element(r, zhat, e1, e2, rho_max, ir, js, 16, 48);
            if !vis { continue; }
            let (a, e) = erp::zonal_coeffs(la, doy);
            let (msw, mlw, geo) = erp::cap_exitance(a, e, n_el, shat, cos_e, da, rho);
            let u = [-es[0], -es[1], -es[2]];
            let ub = [dot(rm[0], u), dot(rm[1], u), dot(rm[2], u)];
            let t = radiation::radiation_torque(g, ub, (msw + mlw)*geo/C);
            for i in 0..3 { want[i] += t[i]; }
        } }
        let d = [tau[0] - want[0], tau[1] - want[1], tau[2] - want[2]];
        let rel = dot(d, d).sqrt()/dot(want, want).sqrt();
        eprintln!("torque at {lat}, {az}, {ang}: {:.3e} N m, {:.4} of it off env_erp_force's elements", dot(want, want).sqrt(), rel);
        assert!(rel < 0.03, "at {lat}, {az}, {ang}: {tau:?} against {want:?} ({rel:.4})");
    }
}

#[test]
fn the_engine_states_the_rings_as_the_torques_source() {
    let root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils");
    let c = adcs_sim::config::Config::build(&root, "fine_hold_img", &root.join("cases/ais_img_3u.csv"), 3, &[]).unwrap();
    assert_eq!(c.erp_torque_source, radiation::EARTHLIGHTSOURCE_RINGS, "env_erp_torque_source states 1, the rings");
}
