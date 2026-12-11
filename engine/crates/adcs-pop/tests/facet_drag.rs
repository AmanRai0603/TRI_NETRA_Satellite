//! S12.10c (P10; DR-env-007, owner question 10, the default, the developer's proposal, unsigned): the precision orbit's drag
//! is the cannonball on the area the satellite's facets present to the relative flow, with the case's Cd, so the orbit and
//! the attitude torques share one shape and one Cd; the attitude the loop sets (`set_attitude`) reaches the drag.
//!
//! Every expected value is a closed form, never the code under test's: the cannonball's acceleration
//! a = 1/2 Cd A rho |v_r|^2 / m along -v_r (Montenbruck and Gill 2000, eq. 3.97) with the area a box presents to a flow whose
//! direction in the body axes is (cos a, 0, sin a): A = Lyz cos a + Lxy sin a for 0 <= a <= 90 deg (the two faces the flow
//! meets; Sentman 1961 for the projected area of a flat facet), so a 3U of 0.34 x 0.1 x 0.1 m along X presents 0.01 m^2 and
//! along Z 0.034 m^2: the ratio is 0.034/0.01 = 3.4 exactly.
use adcs_pop::accel::{Forces, InLoop, Sc, World};
use adcs_pop::drag::geom::build_box;
use adcs_pop::frames::{Build, FrameOpt};
use adcs_pop::gravity::Field;
use adcs_pop::la::*;
use adcs_pop::spaceweather::ManualIndices;

const MASS: f64 = 4.0;
const CD: f64 = 2.2;
const BOX: [f64; 3] = [0.34, 0.1, 0.1];

/// The SILS force set with drag alone (no ephemeris needed), as the engine builds it, on a 3U box.
fn world(facets: bool) -> World {
    let mut f = Forces::sils(1.3);
    f.thirdbody = None; f.srp = None; f.erp = None; f.relativity = None; f.solidtides = false; f.oceantides = false; f.empirical = None;
    let sw = ManualIndices { f107: 150.0, f107a: Some(150.0), kp: Some(adcs_pop::atmos::dtm2020::KpIn::Scalar(2.0)), ap: Some(7.0), ap3: None };
    World::new([2027.0, 3.0, 20.0, 12.0, 0.0, 0.0], Build::Gmst, FrameOpt::default(), Field::default_field(), f,
        Sc { mass: MASS, aref: 0.03, cd: Some(CD), cr: None, r_bi: I3, srp_facets: vec![], drag_facets: facets.then(|| build_box(BOX[0], BOX[1], BOX[2])) },
        Some(sw), None).unwrap()
}

/// The ECEF point of geodetic latitude, longitude [deg] and height [m] on WGS-84 (closed form).
fn ecef(lat_deg: f64, lon_deg: f64, h: f64) -> V3 {
    let (a, f) = (6378137.0, 1.0/298.257223563);
    let e2 = f*(2.0 - f);
    let (p, l) = (lat_deg.to_radians(), lon_deg.to_radians());
    let n = a/(1.0 - e2*p.sin().powi(2)).sqrt();
    [(n + h)*p.cos()*l.cos(), (n + h)*p.cos()*l.sin(), (n*(1.0 - e2) + h)*p.sin()]
}

/// A state at 550 km over the latitude: the position in J2000 through the world's Earth frame, the velocity 7585 m/s prograde
/// (about the polar axis).
pub fn state(w: &World, lat_deg: f64) -> (V3, V3) {
    let c = w.earth_frame(0.0);
    let r = mv(&transpose(&c), &ecef(lat_deg, 30.0, 550e3));
    let v = scale(&unit(&cross(&[0.0, 0.0, 1.0], &r)), 7585.0);
    (r, v)
}

/// The body-to-ECI attitude whose axes put the unit flow direction u at angle a [rad] from body +x in the body x-z plane:
/// u = cos a x_b + sin a z_b, y_b = z_b x x_b.
fn attitude(u: &V3, a: f64) -> M3 {
    let t = unit(&cross(u, &[0.0, 0.0, 1.0]));
    let xb = sub(&scale(u, a.cos()), &scale(&t, a.sin()));
    let zb = add(&scale(u, a.sin()), &scale(&t, a.cos()));
    let yb = cross(&zb, &xb);
    [[xb[0], yb[0], zb[0]], [xb[1], yb[1], zb[1]], [xb[2], yb[2], zb[2]]]
}

/// The drag acceleration [m/s^2] the orbit's world gives at an attitude, with the density and relative velocity it used.
fn drag_at(w: &mut World, r: &V3, v: &V3, r_bi: M3) -> (V3, f64, V3) {
    w.sc.r_bi = r_bi;
    let (_, parts, _, info) = w.accel(0.0, r, v).unwrap();
    let i = info.unwrap();
    (parts.drag, i.rho, i.v_rel)
}

#[test]
fn x_ram_and_z_ram_drag_in_the_ratio_of_the_areas_3_4() {
    let mut w = world(true);
    let (r, v) = state(&w, 40.0);
    let (_, _, vr) = drag_at(&mut w, &r, &v, I3);
    let u = unit(&vr);
    let (ax, rho, _) = drag_at(&mut w, &r, &v, attitude(&u, 0.0));               // +x into the flow: the 0.1 x 0.1 face
    let (az, _, _) = drag_at(&mut w, &r, &v, attitude(&u, std::f64::consts::FRAC_PI_2));   // +z into the flow: the 0.34 x 0.1 face
    let vm = norm(&vr);
    let want_x = 0.5*CD*0.01/MASS*rho*vm*vm;
    let want_z = 0.5*CD*0.034/MASS*rho*vm*vm;
    eprintln!("X-ram {:.6e} (closed form {want_x:.6e}), Z-ram {:.6e} ({want_z:.6e}), ratio {:.9}", norm(&ax), norm(&az), norm(&az)/norm(&ax));
    assert!((norm(&ax)/want_x - 1.0).abs() < 1e-9, "X-ram: {} vs {want_x}", norm(&ax));
    assert!((norm(&az)/want_z - 1.0).abs() < 1e-9, "Z-ram: {} vs {want_z}", norm(&az));
    assert!((norm(&az)/norm(&ax) - 3.4).abs() < 1e-9);
    // the drag is along the relative flow, against it
    assert!((dot(&unit(&ax), &u) + 1.0).abs() < 1e-12 && (dot(&unit(&az), &u) + 1.0).abs() < 1e-12);
}

#[test]
fn a_tilted_box_presents_the_sum_of_its_two_faces() {
    let mut w = world(true);
    let (r, v) = state(&w, 40.0);
    let (_, _, vr) = drag_at(&mut w, &r, &v, I3);
    let u = unit(&vr);
    for deg in [10.0f64, 30.0, 45.0, 70.0] {
        let a = deg.to_radians();
        let (acc, rho, _) = drag_at(&mut w, &r, &v, attitude(&u, a));
        let area = 0.01*a.cos() + 0.034*a.sin();
        let want = 0.5*CD*area/MASS*rho*norm(&vr).powi(2);
        assert!((norm(&acc)/want - 1.0).abs() < 1e-9, "{deg} deg: {} vs {want}", norm(&acc));
    }
}

#[test]
fn set_attitude_reaches_the_orbits_drag() {
    // the loop sets the attitude through InLoop::set_attitude (run.rs); the world's drag must change with it
    let w = world(true);
    let (r, v) = state(&w, 40.0);
    let mut o = InLoop::new(w, 10.0, r, v).unwrap();
    let (_, _, vr) = drag_at(&mut o.world, &r, &v, I3);
    let u = unit(&vr);
    o.set_attitude(attitude(&u, 0.0));
    let ax = norm(&o.world.accel(0.0, &r, &v).unwrap().1.drag);
    o.set_attitude(attitude(&u, std::f64::consts::FRAC_PI_2));
    let az = norm(&o.world.accel(0.0, &r, &v).unwrap().1.drag);
    assert!((az/ax - 3.4).abs() < 1e-9, "{az} / {ax}");
}

#[test]
fn without_facets_the_reference_area_is_flown_as_before() {
    // a spacecraft the force set knows no faces of keeps the cannonball on its reference area (the POP tests' spacecraft)
    let mut w = world(false);
    let (r, v) = state(&w, 40.0);
    let (_, _, vr) = drag_at(&mut w, &r, &v, I3);
    let u = unit(&vr);
    let (a0, rho, _) = drag_at(&mut w, &r, &v, attitude(&u, 0.0));
    let (a1, _, _) = drag_at(&mut w, &r, &v, attitude(&u, 1.0));
    let want = 0.5*CD*0.03/MASS*rho*norm(&vr).powi(2);
    assert!((norm(&a0)/want - 1.0).abs() < 1e-9 && (norm(&a1)/want - 1.0).abs() < 1e-9);
}
