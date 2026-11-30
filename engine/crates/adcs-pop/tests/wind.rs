//! S12.10c (E15; DR-env-008, owner question 11, the default, the developer's proposal, unsigned): the air the precision orbit's
//! drag flies in moves with a thermospheric wind (env_wind_model), horizontal, by geodetic latitude and Kp, truth only; the
//! velocity relative to the air is v - omega x r - wind.
//!
//! THE MAGNITUDES ARE THE DEVELOPER'S AND UNSOURCED (HWM14 is not in the repository, the roadmap states none): the test
//! restates the stated speed, 30 + 70 sin^2(lat) + 15 Kp m/s, 0.8 of it equatorward and 0.6 eastward, written by hand here
//! as the node states it; the geometry (horizontal, east and north) is the WGS-84 local frame's closed form.
use adcs_pop::accel::{Forces, Sc, World};
use adcs_pop::frames::{Build, FrameOpt};
use adcs_pop::gravity::Field;
use adcs_pop::la::*;
use adcs_pop::spaceweather::ManualIndices;

fn world(kp: f64) -> World {
    let mut f = Forces::sils(1.3);
    f.thirdbody = None; f.srp = None; f.erp = None; f.relativity = None; f.solidtides = false; f.oceantides = false; f.empirical = None;
    let sw = ManualIndices { f107: 150.0, f107a: Some(150.0), kp: Some(adcs_pop::atmos::dtm2020::KpIn::Scalar(kp)), ap: Some(7.0), ap3: None };
    World::new([2027.0, 3.0, 20.0, 12.0, 0.0, 0.0], Build::Gmst, FrameOpt::default(), Field::default_field(), f,
        Sc { mass: 4.0, aref: 0.03, cd: Some(2.2), cr: None, r_bi: I3, srp_facets: vec![], drag_facets: None }, Some(sw), None).unwrap()
}

fn ecef(lat_deg: f64, lon_deg: f64, h: f64) -> V3 {
    let (a, f) = (6378137.0, 1.0/298.257223563);
    let e2 = f*(2.0 - f);
    let (p, l) = (lat_deg.to_radians(), lon_deg.to_radians());
    let n = a/(1.0 - e2*p.sin().powi(2)).sqrt();
    [(n + h)*p.cos()*l.cos(), (n + h)*p.cos()*l.sin(), (n*(1.0 - e2) + h)*p.sin()]
}

/// The stated speed [m/s]: the node's numbers, by hand.
fn speed(lat_deg: f64, kp: f64) -> f64 { 30.0 + 70.0*lat_deg.to_radians().sin().powi(2) + 15.0*kp }

/// The relative velocity the orbit's drag takes at 550 km over (lat, 30 deg E), the co-rotating one beside it.
fn v_rel(w: &mut World, lat_deg: f64) -> (V3, V3) {
    let c = w.earth_frame(0.0);
    let r = mv(&transpose(&c), &ecef(lat_deg, 30.0, 550e3));
    let v = scale(&unit(&cross(&[0.0, 0.0, 1.0], &r)), 7585.0);
    let (_, _, _, info) = w.accel(0.0, &r, &v).unwrap();
    let corot = sub(&v, &cross(&w.omega_eci, &r));
    (info.unwrap().v_rel, corot)
}

#[test]
fn at_550_km_70_deg_kp_6_the_relative_velocity_leaves_co_rotation_by_at_least_50_ms() {
    let mut w = world(6.0);
    w.set_wind(1.0, 6.0);
    let (vr, corot) = v_rel(&mut w, 70.0);
    let d = norm(&sub(&corot, &vr));          // v_rel = corot - wind
    eprintln!("the wind at 70 deg, Kp 6: {d:.3} m/s (stated speed {:.3})", speed(70.0, 6.0));
    assert!(d >= 50.0, "{d}");
    assert!((d - speed(70.0, 6.0)).abs() < 1e-6, "{d} vs {}", speed(70.0, 6.0));
}

#[test]
fn with_no_wind_set_the_relative_velocity_is_co_rotation_alone() {
    let mut w = world(6.0);
    let (vr, corot) = v_rel(&mut w, 70.0);
    assert_eq!(norm(&sub(&corot, &vr)), 0.0);
    w.set_wind(0.0, 6.0);
    let (vr, corot) = v_rel(&mut w, 70.0);
    assert_eq!(norm(&sub(&corot, &vr)), 0.0);
}

#[test]
fn the_wind_is_horizontal_equatorward_and_eastward_by_the_stated_shares_and_scales() {
    for (lat, kp, scale) in [(70.0, 6.0, 1.0), (-55.0, 3.0, 1.0), (10.0, 0.0, 1.0), (70.0, 6.0, 0.5), (-20.0, 9.0, 2.0)] {
        let mut w = world(kp);
        w.set_wind(scale, kp);
        let c = w.earth_frame(0.0);
        let (vr, corot) = v_rel(&mut w, lat);
        let wind_eci = sub(&corot, &vr);
        let we = mv(&c, &wind_eci);                           // the wind in the Earth-fixed frame
        let (p, l) = (lat.to_radians(), 30.0f64.to_radians());
        let east = [-l.sin(), l.cos(), 0.0];
        let north = [-p.sin()*l.cos(), -p.sin()*l.sin(), p.cos()];
        let up = [p.cos()*l.cos(), p.cos()*l.sin(), p.sin()];      // the geodetic normal
        let w0 = scale*speed(lat, kp);
        let toward_equator = if lat >= 0.0 { -1.0 } else { 1.0 };
        assert!(dot(&we, &up).abs() < 1e-9, "not horizontal at {lat}: {}", dot(&we, &up));
        assert!((dot(&we, &east) - 0.6*w0).abs() < 1e-9, "east at {lat}: {} vs {}", dot(&we, &east), 0.6*w0);
        assert!((dot(&we, &north) - toward_equator*0.8*w0).abs() < 1e-9, "north at {lat}: {} vs {}", dot(&we, &north), toward_equator*0.8*w0);
    }
}

#[test]
fn the_wind_grows_with_latitude_and_with_kp() {
    let mut w = world(2.0);
    w.set_wind(1.0, 2.0);
    let mut last = 0.0;
    for lat in [0.0, 30.0, 60.0, 85.0] {
        let (vr, corot) = v_rel(&mut w, lat);
        let d = norm(&sub(&corot, &vr));
        assert!(d > last, "{lat}: {d} <= {last}");
        last = d;
    }
    let mut hi = world(8.0);
    hi.set_wind(1.0, 8.0);
    let (vr, corot) = v_rel(&mut hi, 30.0);
    assert!(norm(&sub(&corot, &vr)) > 30.0 + 70.0*0.25 + 15.0*2.0 + 80.0);
}

#[test]
fn the_wind_slows_or_speeds_the_orbits_drag_by_the_relative_speed() {
    // drag = 1/2 Cd A rho |v_r|^2/m (Montenbruck and Gill 3.97): the wind changes |v_r|, and with it the drag
    let mut w0 = world(6.0);
    let mut w1 = world(6.0);
    w1.set_wind(1.0, 6.0);
    let c = w0.earth_frame(0.0);
    let r = mv(&transpose(&c), &ecef(70.0, 30.0, 550e3));
    let v = scale(&unit(&cross(&[0.0, 0.0, 1.0], &r)), 7585.0);
    let (_, p0, _, i0) = w0.accel(0.0, &r, &v).unwrap();
    let (_, p1, _, i1) = w1.accel(0.0, &r, &v).unwrap();
    let (i0, i1) = (i0.unwrap(), i1.unwrap());
    let want = |p: &adcs_pop::accel::Parts, vr: &V3, rho: f64| { let n = norm(vr); (0.5*2.2*0.03/4.0*rho*n*n, norm(&p.drag)) };
    let (w0n, g0) = want(&p0, &i0.v_rel, i0.rho);
    let (w1n, g1) = want(&p1, &i1.v_rel, i1.rho);
    assert!((g0/w0n - 1.0).abs() < 1e-9 && (g1/w1n - 1.0).abs() < 1e-9, "{g0}/{w0n} {g1}/{w1n}");
    assert!((i0.rho/i1.rho - 1.0).abs() < 1e-12, "the wind does not move the density");
    assert!((g1/g0 - 1.0).abs() > 1e-3, "the wind moves the drag: {g1} vs {g0}");
}
