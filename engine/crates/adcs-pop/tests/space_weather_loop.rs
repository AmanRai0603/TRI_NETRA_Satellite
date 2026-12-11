//! S12.9a (docs/S12_INVENTORY.md P1, P3, T6/E9; decision DR-env-004, owner questions 8 and 9, the developer's proposal, unsigned):
//! the loop's density takes its indices from a stated source (env_sw_source): the manual values, the dated CelesTrak SW-All
//! table (env's `dated_sw`) or JB2008's own SET indices. Each test failed before the change (no `sw_sources`, no `sw_dated`, a
//! World with JB2008 drag gave `MissingDriver("jb_idx")`, the table branch gave DTM2020 the daily-mean Kp in both slots and the
//! same day's F10.7). The expected values are computed here from the files and from the rule as the decision states it, never
//! by the design's own relation.
use adcs_pop::accel::{Forces, Sc, World};
use adcs_pop::atmos::dtm2020::KpIn;
use adcs_pop::atmos::{self, AtmosDrivers, AtmosError, AtmosModel, Geo};
use adcs_pop::drag::{self, DragError, SwSources};
use adcs_pop::frames::{Build, FrameOpt};
use adcs_pop::gen::swindex as swi;
use adcs_pop::gravity::Field;
use adcs_pop::la::I3;
use adcs_pop::spaceweather::{self, ManualIndices, SpaceWeather, SwError, SwOpts, SwOrigin, SwTable};

const ROOT: &str = env!("CARGO_MANIFEST_DIR");

/// A World without the Sun, the Moon and solar pressure (no ephemeris needed): drag and gravity only.
fn world(epoch: [f64; 6]) -> World {
    let mut f = Forces::sils(1.3);
    f.thirdbody = None;
    f.srp = None;
    let sc = Sc { mass: 4.0, aref: 0.03, cd: Some(2.2), cr: Some(1.3), r_bi: I3, srp_facets: vec![], drag_facets: None };
    World::new(epoch, Build::Gmst, FrameOpt::default(), Field::default_field(), f, sc, Some(ManualIndices::SILS), None).unwrap()
}

fn geo(utc: [f64; 6]) -> Geo {
    // 550 km over the equator at 14 h local solar time, the density bundle's place (atmosbundle.pc)
    Geo { alt_km: 550.0, lat_deg: 0.0, lon_deg: 0.0, lst_h: 14.0, doy: 10.0, utc }
}

fn rel(a: f64, b: f64) -> f64 { ((a - b) / b).abs() }

/// One day of CelesTrak's SW-All.txt by its tokens (not the design's reader): the eight Kp (tenths), the eight ap, the daily ap,
/// the observed F10.7 and its centred 81-day mean.
struct Day { kp: [f64; 8], ap: [f64; 8], ap_daily: f64, f107_obs: f64, f107_ctr81: f64 }

fn sw_all_day(y: u32, m: u32, d: u32) -> Day {
    let text = std::fs::read_to_string(format!("{ROOT}/data/atmos_drag/SW-All.txt")).unwrap();
    for line in text.lines() {
        let t: Vec<&str> = line.split_whitespace().collect();
        if t.len() == 33 && t[0] == y.to_string() && t[1].parse::<u32>() == Ok(m) && t[2].parse::<u32>() == Ok(d) {
            let n = |i: usize| t[i].parse::<f64>().unwrap();
            let mut kp = [0.0; 8];
            let mut ap = [0.0; 8];
            for i in 0..8 { kp[i] = n(5 + i) / 10.0; ap[i] = n(14 + i); }
            // year month day BSRN ND Kp x8 sum Ap x8 avg Cp C9 ISN F10.7adj Q ctr81 lst81 obs ctr81 lst81
            return Day { kp, ap, ap_daily: n(22), f107_obs: n(30), f107_ctr81: n(31) };
        }
    }
    panic!("no observed row for {y}-{m}-{d}");
}

/// The rule of DR-env-004 as the developer states it, written out here: at an epoch in the 3-hour interval j of its day, the
/// Kp delayed by 3 h is the previous interval's, the 24 h slot the mean of the eight intervals before the epoch's own, the F10.7
/// the previous day's observed value, its 81-day mean the epoch's day's centred one.
fn expected(y: u32, m: u32, d: u32, prev: (u32, u32, u32), hour: f64) -> SpaceWeather {
    let (today, before) = (sw_all_day(y, m, d), sw_all_day(prev.0, prev.1, prev.2));
    let j = (hour / 3.0).floor() as usize;
    let all: Vec<f64> = before.kp.iter().chain(today.kp.iter()).copied().collect();
    let hist = &all[j..j + 8];
    let akp = [hist[7], 0.0, hist.iter().sum::<f64>() / 8.0, 0.0];
    SpaceWeather { f107: before.f107_obs, f107a: today.f107_ctr81, kp: KpIn::Akp(akp), ap: today.ap_daily, ap3: today.ap[j], aph: [today.ap_daily; 7],
                   f107_today: today.f107_obs, origin: SwOrigin::Table, aph_source: "", f107_lag: None }
}

fn density(sw: &SpaceWeather, g: &Geo) -> f64 { atmos::density(AtmosModel::Dtm2020, g, &AtmosDrivers::Sw(sw)).unwrap().rho }

// ------------------------------------------------------------------------------------------------------------------ P1

#[test]
fn a_world_with_jb2008_drag_gives_the_models_density() {
    let mut w = world([2025.0, 1.0, 10.0, 12.0, 0.0, 0.0]);
    let g = geo([2025.0, 1.0, 10.0, 12.0, 0.0, 0.0]);
    // before: the switch finds no driver and names it
    let none = SwSources { manual: Some(&ManualIndices::SILS), ..Default::default() };
    assert_eq!(drag::density(AtmosModel::Jb2008, &g, &none).unwrap_err(), DragError::Atmos(AtmosError::MissingDriver("jb_idx")));
    w.set_sw_source(swi::SWSOURCE_JB2008);
    assert_eq!(w.forces.drag.as_ref().unwrap().atmos, AtmosModel::Jb2008);
    // the Octave POP's JB2008 vectors (tests/data/atmos_drag.json): the world's switch equals them on every case the SET indices hold
    let text = std::fs::read_to_string(format!("{ROOT}/tests/data/atmos_drag.json")).unwrap();
    let data: serde_json::Value = serde_json::from_str(&text).unwrap();
    let (mut n, mut refused) = (0, 0);
    for c in data["jb2008"].as_array().unwrap() {
        let u: Vec<f64> = c["utc"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect();
        let geo = Geo { alt_km: c["alt"].as_f64().unwrap(), lat_deg: c["lat"].as_f64().unwrap(), lon_deg: c["lon"].as_f64().unwrap(), lst_h: 0.0, doy: 1.0,
                        utc: [u[0], u[1], u[2], u[3], u[4], u[5]] };
        match drag::density(AtmosModel::Jb2008, &geo, &w.sw_sources()) {
            Ok((out, _)) => { assert!(rel(out.rho, c["rho"].as_f64().unwrap()) < 1e-12, "{:?}", geo.utc); n += 1; }
            // three of the vectors are on 20 May 2026, past the SET indices' last day (17 May): refused by name, not extrapolated
            Err(DragError::SpaceWeather(SwError::Refused(m))) => { assert!(m.starts_with("jb_past_indices"), "{m}"); assert_eq!(geo.utc[0], 2026.0); refused += 1; }
            Err(e) => panic!("{e:?}"),
        }
    }
    assert!(n > 250, "{n} cases held");
    assert_eq!(refused, 3);
    // and through the world's own force: a finite density and a drag acceleration
    let (r, v) = ([6.928e6, 0.0, 0.0], [0.0, 1.9e3, 7.3e3]);
    let (a, _, _, info) = w.accel(0.0, &r, &v).unwrap();
    let i = info.unwrap();
    assert!(i.rho.is_finite() && i.rho > 0.0 && a.iter().all(|x| x.is_finite()));
}

#[test]
fn a_world_on_the_dated_table_flies_dtm2020_on_the_files_indices() {
    let epoch = [2025.0, 1.0, 10.0, 12.0, 0.0, 0.0];
    let mut w = world(epoch);
    w.set_sw_source(swi::SWSOURCE_DATED);
    assert!(w.sw_dated);
    assert_eq!(w.forces.drag.as_ref().unwrap().atmos, AtmosModel::Dtm2020);
    let g = geo(epoch);
    let (out, used) = drag::density(AtmosModel::Dtm2020, &g, &w.sw_sources()).unwrap();
    let want = expected(2025, 1, 10, (2025, 1, 9), 12.0);
    assert!(rel(out.rho, density(&want, &g)) < 1e-12);
    match used { drag::SwUsed::Sw(s) => assert_eq!((s.f107, s.f107a, s.kp), (want.f107, want.f107a, want.kp)), _ => panic!("the dated indices") }
    // against the manual 130 / Kp 2 of every present run, on that day and place (measured: not the inventory's 0.50)
    let manual = drag::density(AtmosModel::Dtm2020, &g, &SwSources { manual: Some(&ManualIndices::SILS), ..Default::default() }).unwrap().0.rho;
    let ratio = out.rho / manual;
    println!("dated / manual on 2025-01-10 12:00 at 550 km, 0 N, 14 h: {ratio}");
    assert!(ratio > 1.5 && ratio < 6.0, "dated / manual = {ratio}");
    // the loop's own force
    let (r, v) = ([6.928e6, 0.0, 0.0], [0.0, 1.9e3, 7.3e3]);
    let (_, _, _, info) = w.accel(0.0, &r, &v).unwrap();
    assert!(info.unwrap().rho.is_finite());
    // the manual source stays the default: a world that was not asked for the dated table flies the manual values
    let m = world(epoch);
    assert!(!m.sw_dated);
    assert_eq!(drag::density(AtmosModel::Dtm2020, &g, &m.sw_sources()).unwrap().0.rho, manual);
}

// ------------------------------------------------------------------------------------------------------------------ P3

fn synthetic() -> SwTable {
    // two days, daily Kp 3, the eight 3-hourly ap [7 x4, 207 x4] on the second, F10.7 100 and 150, mean 120
    let mut t = SwTable { source: "synthetic".into(), ..Default::default() };
    for (k, f) in [(0.0, 100.0), (1.0, 150.0)] {
        t.mjd.push(60000.0 + k);
        t.f107obs.push(f);
        t.f107c81.push(120.0);
        t.kp.push(3.0);
        t.ap_daily.push(107.0);
        t.ap.push([7.0, 7.0, 7.0, 7.0, 207.0, 207.0, 207.0, 207.0]);
    }
    t
}

#[test]
fn on_the_dated_path_dtm2020_gets_the_3_hourly_kp_in_its_two_slots_and_the_previous_days_f107() {
    let t = synthetic();
    // MJD 60001 is 2023-02-26 (the table's second day); 15:30 UTC is in the interval 15-18 h
    let utc = [2023.0, 2.0, 26.0, 15.0, 30.0, 0.0];
    let sw = spaceweather::from_table(&t, &utc, SwOpts::default()).unwrap();
    // the Kp of the 12-15 h interval (ap 207) is 8 (the standard table: 8o = 207), not the daily 3
    let kp8 = 8.0;
    let kp2 = 2.0; // ap 7 is Kp 2 on the standard table
    // the eight intervals before the 15-18 h one: the day before's last three (ap 207 too, the table's first day is the same shape)
    // and the day's first five: ap 7 x4 then 207
    let hist = [kp8, kp8, kp8, kp2, kp2, kp2, kp2, kp8];
    let mean = hist.iter().sum::<f64>() / 8.0;
    match sw.kp {
        KpIn::Akp(a) => { assert_eq!(a[0], kp8); assert_eq!(a[1], 0.0); assert!((a[2] - mean).abs() < 1e-12); assert_eq!(a[3], 0.0); }
        KpIn::Scalar(k) => panic!("daily-mean Kp {k} in both slots, as before the change"),
    }
    assert_eq!(sw.f107, 100.0, "the previous day's F10.7, not the day's 150");
    assert_eq!(sw.f107_today, 150.0);
    assert_eq!(sw.f107a, 120.0);
    // the table's first day (MJD 60000) has no day before it: refused, naming the missing day, not answered with its own
    let first = [2023.0, 2.0, 25.0, 15.0, 30.0, 0.0];
    assert_eq!(spaceweather::from_table(&t, &first, SwOpts::default()), Err(SwError::NoData(59999.0)));
}

#[test]
fn the_dated_kp_follows_a_storm_onset_within_3_hours() {
    // 11 May 2024: the first interval of the day is Kp 9 (ap 400); a day-mean Kp would smear it
    let d = sw_all_day(2024, 5, 11);
    assert_eq!(d.kp[0], 9.0);
    let w = spaceweather::dated(&[2024.0, 5.0, 11.0, 3.0, 30.0, 0.0]).unwrap();   // in the interval 3-6 h
    let want = expected(2024, 5, 11, (2024, 5, 10), 3.5);
    assert_eq!(w.kp, want.kp);
    match w.kp { KpIn::Akp(a) => assert_eq!(a[0], d.kp[0], "the interval before the epoch's own"), _ => panic!() }
    assert_eq!(w.f107, sw_all_day(2024, 5, 10).f107_obs);
}

// ------------------------------------------------------------------------------------------------------------------ T6/E9

#[test]
fn a_dated_run_on_11_may_2024_is_at_least_three_times_the_kp_2_density_at_night() {
    // 550 km, 12:00 UTC on the storm's second day: Ap 236-400 in its 3-hourly values (the daily Ap is 271), Kp 8-9. The density
    // against DTM2020 at the same F10.7 and Kp 2 (the manual default's Kp): 3.78 at the equator at 2 h local solar time, 3.60 at
    // 75 S at 3 h, 2.98 at 75 N at 14 h and 1.89 at the equator at 14 h, where the diurnal bulge dominates (measured; the
    // inventory's "at least 3 times" holds on the night side and at the poles, not at the bulge: stated in S12_PROGRESS.md).
    let utc = [2024.0, 5.0, 11.0, 12.0, 0.0, 0.0];
    let storm = spaceweather::dated(&utc).unwrap();
    let want = expected(2024, 5, 11, (2024, 5, 10), 12.0);
    assert_eq!(storm.kp, want.kp);
    let quiet = SpaceWeather { kp: KpIn::Scalar(2.0), ..storm };
    let at = |lat: f64, lst: f64| {
        let g = Geo { lat_deg: lat, lst_h: lst, doy: 132.0, ..geo(utc) };
        density(&storm, &g) / density(&quiet, &g)
    };
    assert!(at(0.0, 2.0) >= 3.0, "night, equator: {}", at(0.0, 2.0));
    assert!(at(-75.0, 3.0) >= 3.0, "night, 75 S: {}", at(-75.0, 3.0));
    assert!(at(0.0, 14.0) > 1.5 && at(0.0, 14.0) < 3.0, "the bulge: {}", at(0.0, 14.0));
    // the dated world's drag takes the storm's indices at the storm's epoch, not the manual 130 / Kp 2 (equal before the change)
    let g = Geo { lat_deg: 0.0, lst_h: 2.0, doy: 132.0, ..geo(utc) };
    let mut w = world(utc);
    w.set_sw_source(swi::SWSOURCE_DATED);
    let got = drag::density(AtmosModel::Dtm2020, &g, &w.sw_sources()).unwrap().0.rho;
    assert!(rel(got, density(&storm, &g)) < 1e-12);
    let manual = drag::density(AtmosModel::Dtm2020, &g, &world(utc).sw_sources()).unwrap().0.rho;
    assert!(got / manual > 3.0, "dated / manual = {}", got / manual);
}

#[test]
fn a_dated_epoch_past_the_observed_end_or_before_the_table_is_refused_by_name() {
    // SW-All's observed rows end on 20 July 2025; the file goes on with predictions that hold no Kp or Ap
    let last = spaceweather::dated(&[2025.0, 7.0, 20.0, 23.0, 59.0, 0.0]);
    assert!(last.is_ok(), "{last:?}");
    for u in [[2025.0, 7.0, 21.0, 0.0, 0.0, 0.0], [2025.0, 8.0, 15.0, 12.0, 0.0, 0.0], [2026.0, 3.0, 1.0, 0.0, 0.0, 0.0]] {
        match spaceweather::dated(&u) {
            Err(SwError::Refused(m)) => assert!(m.starts_with("dated_past_observed_end"), "{m}"),
            x => panic!("{u:?}: {x:?}"),
        }
    }
    for u in [[2020.0, 1.0, 1.0, 12.0, 0.0, 0.0], [2019.0, 6.0, 1.0, 0.0, 0.0, 0.0]] {
        match spaceweather::dated(&u) {
            Err(SwError::Refused(m)) => assert!(m.starts_with("dated_before_table"), "{m}"),
            x => panic!("{u:?}: {x:?}"),
        }
    }
    assert!(spaceweather::dated(&[2020.0, 1.0, 2.0, 0.0, 0.0, 0.0]).is_ok());
    // a world on the dated table refuses in the drag, by name, not by the manual values
    let mut w = world([2025.0, 8.0, 1.0, 0.0, 0.0, 0.0]);
    w.set_sw_source(swi::SWSOURCE_DATED);
    let e = w.accel(0.0, &[6.928e6, 0.0, 0.0], &[0.0, 1.9e3, 7.3e3]).unwrap_err();
    assert!(format!("{e:?}").contains("dated_past_observed_end"), "{e:?}");
    // the run's span is checked by env's sw_source_status: the dated table holds a span only if it holds both ends
    let ok = swi::sw_source_status(swi::SWSOURCE_DATED, [2025.0, 7.0, 20.0, 0.0, 0.0, 0.0], [2025.0, 7.0, 20.0, 23.0, 0.0, 0.0]);
    let cut = swi::sw_source_status(swi::SWSOURCE_DATED, [2025.0, 7.0, 20.0, 0.0, 0.0, 0.0], [2025.0, 7.0, 21.0, 1.0, 0.0, 0.0]);
    assert_eq!((ok, cut), (swi::SWSTATUS_SW_OK, swi::SWSTATUS_DATED_PAST_OBSERVED_END));
    assert_eq!(swi::sw_source_status(swi::SWSOURCE_MANUAL, [2040.0, 1.0, 1.0, 0.0, 0.0, 0.0], [2040.0, 1.0, 2.0, 0.0, 0.0, 0.0]), swi::SWSTATUS_SW_OK);
    assert_eq!(swi::sw_source_status(swi::SWSOURCE_JB2008, [2026.0, 5.0, 16.0, 0.0, 0.0, 0.0], [2026.0, 5.0, 17.0, 22.0, 0.0, 0.0]), swi::SWSTATUS_SW_OK);
    assert_eq!(swi::sw_source_status(swi::SWSOURCE_JB2008, [2026.0, 5.0, 16.0, 0.0, 0.0, 0.0], [2026.0, 5.0, 18.0, 0.0, 0.0, 0.0]), swi::SWSTATUS_JB_PAST_INDICES);
}

// ------------------------------------------------------------------------------------------------------------------ the twin

/// The density a drag-only World on the gmst build gives at a state, for each source: the fixture the MATLAB twin's test
/// (matlab_sils/tests/run_all_tests.m t_sw_source) holds its asils.orbit.accel to, so the twin takes the sources as the engine does.
/// The twin's DE440 slice (1 Dec 2026 to 1 Feb 2028) is past both tables, so a full twin run cannot be dated: the force is.
/// Written again with `SW_SOURCE_WRITE=1 cargo test -p adcs-pop --test space_weather_loop`.
#[test]
fn the_twins_densities_are_the_engines() {
    let cases: [(&str, i64, [f64; 6]); 6] = [
        ("manual 2025-01-10 12 h", swi::SWSOURCE_MANUAL, [2025.0, 1.0, 10.0, 12.0, 0.0, 0.0]),
        ("dated 2025-01-10 12 h", swi::SWSOURCE_DATED, [2025.0, 1.0, 10.0, 12.0, 0.0, 0.0]),
        ("dated 2024-05-11 12 h (storm)", swi::SWSOURCE_DATED, [2024.0, 5.0, 11.0, 12.0, 0.0, 0.0]),
        ("dated 2025-07-20 23 h 59 min (last observed day)", swi::SWSOURCE_DATED, [2025.0, 7.0, 20.0, 23.0, 59.0, 0.0]),
        ("jb2008 2025-01-10 12 h", swi::SWSOURCE_JB2008, [2025.0, 1.0, 10.0, 12.0, 0.0, 0.0]),
        ("jb2008 2010-03-14 12 h 17 min", swi::SWSOURCE_JB2008, [2010.0, 3.0, 14.0, 12.0, 17.0, 28.2]),
    ];
    let (r, v) = ([6.9e6, 1.2e6, 0.8e6], [-1.1e3, 7.3e3, 1.4e3]);
    let mut text = String::from("# name | source | epoch | r [m] | v [m/s] | rho [kg/m^3] (the engine's, written by this test; the twin's t_sw_source reads it)\n");
    for (name, source, epoch) in cases {
        let mut w = world(epoch);
        w.set_sw_source(source);
        let (_, _, _, info) = w.accel(0.0, &r, &v).unwrap();
        text += &format!("{name} | {source} | {:?} | {:?} | {:?} | {:e}\n", epoch, r, v, info.unwrap().rho);
    }
    let path = format!("{ROOT}/tests/data/sw_source_density.txt");
    if std::env::var("SW_SOURCE_WRITE").is_ok() {
        std::fs::write(&path, &text).unwrap();
    }
    assert_eq!(std::fs::read_to_string(&path).unwrap(), text, "tests/data/sw_source_density.txt is the engine's densities");
}
