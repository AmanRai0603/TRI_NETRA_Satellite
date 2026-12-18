//! S12.10c (E15 and P10; DR-env-008 and DR-env-007, the defaults, the developer's proposal, unsigned): what the ENGINE's loop reads
//! of the wind and of the facets, through `Truth::new` and `Truth::env` on the case's own configuration.
//!  - the velocity relative to the air the attitude torques take (Env.v_rel) is co-rotation less the wind, on both orbits: at 550 km,
//!    70 deg latitude, Kp 6 it differs from co-rotation by at least 50 m/s with the wind on, by 0 with `engine.wind_scale = 0`;
//!  - the wind scale is a stated default (env_wind_scale_default, 1) and a key of the run (engine.wind_scale), like the density's;
//!  - the precision orbit's drag, with the case's Cd and the case's box (0.34 x 0.1 x 0.1 for the 3U class), is 3.4 times
//!    greater along Z than along X (the closed form: the areas 0.034 and 0.01 m^2 the box presents).
//! The stated speed, 30 + 70 sin^2(lat) + 15 Kp m/s (the developer's, unsourced), is restated by hand.
use adcs_sim::config::Config;
use adcs_sim::run::Truth;
use adcs_sim_core::la::*;
use adcs_sim_core::{field, time};
use std::path::PathBuf;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils") }

fn build(orbit: &str, extra: &[(&str, &str)]) -> Config {
    let r = root();
    let mut ov: Vec<(String, String)> = vec![("engine.orbit".into(), orbit.into()), ("engine.kp".into(), "6".into()), ("engine.duration_s".into(), "60".into()),
        ("initial.arg_lat_deg".into(), "71.6".into())];       // sin(lat) = sin(i) sin(u): about 70 deg on the 97.6 deg orbit
    for (k, v) in extra { ov.push((k.to_string(), v.to_string())); }
    Config::build(&r, "fine_hold_img", &r.join("cases/ais_3u.csv"), 3, &ov).unwrap()
}

/// The relative velocity the loop's environment gives at t = 0 and the co-rotating one, and the geodetic latitude [deg].
fn rel(c: &Config) -> (V3, V3, f64) {
    let (mut o, _) = Truth::new(c).unwrap();
    let (r, v) = o.state(0.0).unwrap();
    let gh = field::gh(time::decyear(c.jd0));
    let e = o.env(0.0, c.jd0, &r, &v, &gh, c.igrf_nmax, None);
    // co-rotation, as the loop's environment takes it (the IERS nominal rate about the z axis): v - omega x r, by hand
    let w = 7.292115e-5;
    let corot = [v[0] + w*r[1], v[1] - w*r[0], v[2]];
    let ec = mv(&o.earth_frame(0.0).0, &r);
    let (lat, _, _) = adcs_pop::geodetic::geodetic(&ec);
    (e.v_rel, corot, lat.to_degrees())
}

#[test]
fn on_both_orbits_the_relative_velocity_leaves_co_rotation_by_the_wind() {
    for orbit in ["pop", "fast"] {
        let c = build(orbit, &[]);
        assert_eq!(c.wind_scale, 1.0, "env_wind_scale_default");
        let (vr, corot, lat) = rel(&c);
        let d = norm(&sub(&corot, &vr));
        let want = 30.0 + 70.0*lat.to_radians().sin().powi(2) + 15.0*6.0;
        eprintln!("{orbit}: latitude {lat:.2} deg, |v_rel - co-rotation| = {d:.3} m/s, stated speed {want:.3}");
        assert!(lat > 65.0 && lat < 75.0, "{lat}");
        assert!(d >= 50.0, "{orbit}: {d}");
        let off = build(orbit, &[("engine.wind_scale", "0")]);
        let (vr0, corot0, _) = rel(&off);
        assert!(norm(&sub(&corot0, &vr0)) < 1e-3, "{orbit}: with the wind off {}", norm(&sub(&corot0, &vr0)));
    }
}

#[test]
fn the_wind_scale_scales_the_wind_and_follows_kp() {
    let (a, b) = (build("fast", &[("engine.wind_scale", "0.5")]), build("fast", &[("engine.kp", "2")]));
    let (va, ca, lat) = rel(&a);
    let (vb, cb, _) = rel(&b);
    let half = norm(&sub(&ca, &va));
    let kp2 = norm(&sub(&cb, &vb));
    assert!((half - 0.5*(30.0 + 70.0*lat.to_radians().sin().powi(2) + 90.0)).abs() < 1e-3, "{half}");
    assert!((kp2 - (30.0 + 70.0*lat.to_radians().sin().powi(2) + 30.0)).abs() < 1e-3, "{kp2}");
}

#[test]
fn the_precision_orbits_drag_is_3_4_times_greater_along_z_than_along_x_on_the_cases_box() {
    let c = build("pop", &[]);
    assert!((c.box_m[0] - 0.34).abs() < 1e-12 && (c.box_m[1] - 0.1).abs() < 1e-12 && (c.box_m[2] - 0.1).abs() < 1e-12, "the 3U box: {:?}", c.box_m);
    let (mut o, _) = Truth::new(&c).unwrap();
    let (r, v) = o.state(0.0).unwrap();
    let gh = field::gh(time::decyear(c.jd0));
    // the flow the orbit's own drag sees (v - omega_eci x r - wind): the attitudes put a body axis exactly along it
    let vr = { let Truth::Pop(p) = &mut o else { panic!("the precision orbit") }; p.world.accel(0.0, &r, &v).unwrap().3.unwrap().v_rel };
    let u = unit(&vr);
    let t = unit(&cross(&u, &[0.0, 0.0, 1.0]));
    let n = cross(&u, &t);
    let x_ram = [[u[0], t[0], n[0]], [u[1], t[1], n[1]], [u[2], t[2], n[2]]];      // body +x along the flow
    let z_ram = [[t[0], n[0], u[0]], [t[1], n[1], u[1]], [t[2], n[2], u[2]]];      // body +z along the flow
    let Truth::Pop(p) = &mut o else { panic!("the precision orbit") };
    p.set_attitude(x_ram);
    let ax = norm(&p.world.accel(0.0, &r, &v).unwrap().1.drag);
    p.set_attitude(z_ram);
    let az = norm(&p.world.accel(0.0, &r, &v).unwrap().1.drag);
    eprintln!("drag X-ram {ax:.6e} Z-ram {az:.6e} ratio {:.9}", az/ax);
    assert!((az/ax - 3.4).abs() < 1e-9, "{az} / {ax}");
    // and the closed form: 1/2 Cd A rho |v_r|^2 / m with the case's Cd and mass
    let rho = o.env(0.0, c.jd0, &r, &v, &gh, c.igrf_nmax, None).rho;
    let want = 0.5*c.cd*0.01/c.mass_kg*rho*norm(&vr).powi(2);
    assert!((ax/want - 1.0).abs() < 1e-6, "{ax} vs {want}");
}
