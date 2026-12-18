//! S13.11, OEM (docs/S13_INVENTORY.md; DR-env-012): the CCSDS 502.0-B-3 Orbit Ephemeris Message writer, adcs-pop's `oem`.
//! Written to fail first (the module did not exist). The layout of the file is the standard's (KVN: the header
//! CCSDS_OEM_VERS = 3.0, CREATION_DATE, ORIGINATOR; a META_START..META_STOP block with OBJECT_NAME, OBJECT_ID,
//! CENTER_NAME, REF_FRAME, TIME_SYSTEM, START_TIME, STOP_TIME; then one line per state: epoch, x y z [km], x_dot y_dot
//! z_dot [km/s]); the expected text below is written by hand from that layout, not from the writer. The same bytes are
//! read by an independent parser in tests/test_oem.py (`oem` 1.0.0 from PyPI, and a hand-written reader of the keywords).
//! The standard's text itself could not be fetched here (only the package registries are reachable).
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use adcs_pop::oem::{self, OemMeta, OemState};

fn meta() -> OemMeta {
    OemMeta {
        originator: "TRI-NETRA".into(), creation_date: "2026-12-05T00:00:00".into(), object_name: "TRI-NETRA".into(),
        object_id: "2026-001A".into(), center_name: "EARTH".into(), ref_frame: "ICRF".into(), time_system: "UTC".into(),
    }
}

fn st(epoch: &str, r: [f64; 3], v: [f64; 3]) -> OemState { OemState { epoch: epoch.into(), r_km: r, v_kms: v } }

#[test]
fn the_layout_is_the_standards_kvn() {
    let states = [st("2026-01-01T00:00:00", [7000.0, 0.0, 0.0], [0.0, 7.5, 0.0]),
                  st("2026-01-01T00:01:00.5", [6990.123456789, 450.25, -12.5], [-0.46, 7.4, 0.001])];
    let got = oem::write(&meta(), &states).unwrap();
    let want = "CCSDS_OEM_VERS = 3.0\n\
CREATION_DATE = 2026-12-05T00:00:00\n\
ORIGINATOR = TRI-NETRA\n\
\n\
META_START\n\
OBJECT_NAME = TRI-NETRA\n\
OBJECT_ID = 2026-001A\n\
CENTER_NAME = EARTH\n\
REF_FRAME = ICRF\n\
TIME_SYSTEM = UTC\n\
START_TIME = 2026-01-01T00:00:00\n\
STOP_TIME = 2026-01-01T00:01:00.5\n\
META_STOP\n\
\n\
2026-01-01T00:00:00 7000.000000000 0.000000000 0.000000000 0.000000000000 7.500000000000 0.000000000000\n\
2026-01-01T00:01:00.5 6990.123456789 450.250000000 -12.500000000 -0.460000000000 7.400000000000 0.001000000000\n";
    assert_eq!(got, want);
}

#[test]
fn a_frame_other_than_the_stated_one_is_refused() {
    for f in ["EME2000", "TEME", "ITRF2014", "GCRF", "icrf", ""] {
        let mut m = meta();
        m.ref_frame = f.into();
        let e = oem::write(&m, &[st("2026-01-01T00:00:00", [7000.0, 0.0, 0.0], [0.0, 7.5, 0.0])]).unwrap_err();
        assert!(e.to_string().contains("ICRF"), "{f}: {e}");
    }
}

#[test]
fn epochs_must_increase_strictly() {
    let a = st("2026-01-01T00:00:10", [7000.0, 0.0, 0.0], [0.0, 7.5, 0.0]);
    for second in ["2026-01-01T00:00:10", "2026-01-01T00:00:09.999", "2025-12-31T23:59:59"] {
        let b = st(second, [7000.0, 1.0, 0.0], [0.0, 7.5, 0.0]);
        let e = oem::write(&meta(), &[a.clone(), b]).unwrap_err();
        assert!(e.to_string().contains("monotonic"), "{second}: {e}");
    }
    // a day later and a fraction later are fine
    assert!(oem::write(&meta(), &[a.clone(), st("2026-01-01T00:00:10.001", [7000.0, 1.0, 0.0], [0.0, 7.5, 0.0])]).is_ok());
    assert!(oem::write(&meta(), &[a, st("2026-01-02T00:00:00", [7000.0, 1.0, 0.0], [0.0, 7.5, 0.0])]).is_ok());
}

#[test]
fn other_refusals_are_named() {
    let ok = st("2026-01-01T00:00:00", [7000.0, 0.0, 0.0], [0.0, 7.5, 0.0]);
    assert!(oem::write(&meta(), &[]).unwrap_err().to_string().contains("no states"));
    let mut m = meta();
    m.time_system = "LOCAL".into();
    assert!(oem::write(&m, &[ok.clone()]).unwrap_err().to_string().contains("TIME_SYSTEM"));
    for ts in ["UTC", "TAI", "TT", "GPS", "TDB", "TCB", "TCG", "UT1", "GMST", "MET", "MRT", "SCLK"] {
        let mut m = meta();
        m.time_system = ts.into();
        assert!(oem::write(&m, &[ok.clone()]).is_ok(), "{ts} is a time system of the standard");
    }
    for bad in ["2026-13-01T00:00:00", "2026-01-01 00:00:00", "2026-01-01T24:00:00", "2026-01-01T00:00:00Z", "26-01-01T00:00:00", "2026-02-30T00:00:00", "2026-001T00:00:00x"] {
        let e = oem::write(&meta(), &[st(bad, [7000.0, 0.0, 0.0], [0.0, 7.5, 0.0])]).unwrap_err();
        assert!(e.to_string().contains("epoch"), "{bad}: {e}");
    }
    for bad in [[f64::NAN, 0.0, 0.0], [f64::INFINITY, 0.0, 0.0]] {
        let e = oem::write(&meta(), &[st("2026-01-01T00:00:00", bad, [0.0, 7.5, 0.0])]).unwrap_err();
        assert!(e.to_string().contains("finite"), "{e}");
    }
    let mut m = meta();
    m.object_name = "two\nlines".into();
    assert!(oem::write(&m, &[ok.clone()]).is_err());
    let mut m = meta();
    m.center_name = String::new();
    assert!(oem::write(&m, &[ok]).unwrap_err().to_string().contains("CENTER_NAME"));
}

#[test]
fn parse_epochs_of_the_csv() {
    let csv = "epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms\n2026-01-01T00:00:00,7000,0,0,0,7.5,0\n2026-01-01T00:00:30,6999.5,225,0,-0.0073,7.5,0\n";
    let s = oem::parse_states_csv(csv).unwrap();
    assert_eq!(s.len(), 2);
    assert_eq!(s[1].r_km, [6999.5, 225.0, 0.0]);
    assert_eq!(s[1].v_kms, [-0.0073, 7.5, 0.0]);
    assert!(oem::parse_states_csv("epoch,x,y,z,vx,vy,vz\n").is_err(), "the header names the units");
    assert!(oem::parse_states_csv("epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms\n2026-01-01T00:00:00,1,2,3\n").is_err());
    assert!(oem::parse_states_csv("epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms\n2026-01-01T00:00:00,1,2,3,4,5,x\n").is_err());
}
