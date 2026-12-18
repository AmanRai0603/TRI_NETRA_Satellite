//! The CCSDS Orbit Ephemeris Message writer (CCSDS 502.0-B-3, Orbit Data Messages, the OEM in its keyword-value (KVN)
//! form), S13.11, decision DR-env-012: the export comes first, with the frame written as ICRF; the import and the OPM
//! come later. This is the format's code, not a model: a state's epoch, position [km] and velocity [km/s] go in as they
//! are given and come out as the standard's lines. Nothing is guessed: a frame other than ICRF, a time system the
//! standard does not name, an epoch that is not `YYYY-MM-DDThh:mm:ss[.f]`, epochs that do not increase, a state that is not
//! a finite number and a header value that spans lines are each refused by name.
//!
//! The states are taken in the inertial frame they were made in; the writer does not rotate them (a run's orbit is in the
//! inertial frame of the design's environment, which the message states as ICRF).
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use std::fmt;

/// The one frame this export writes (DR-env-012). Anything else is refused, not converted.
pub const FRAME: &str = "ICRF";
/// The time systems CCSDS 502.0-B-3 names for TIME_SYSTEM (Annex A).
pub const TIME_SYSTEMS: [&str; 12] = ["GMST", "GPS", "MET", "MRT", "SCLK", "TAI", "TCB", "TCG", "TDB", "TT", "UT1", "UTC"];

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OemError {
    Refused(String),
}

impl fmt::Display for OemError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { match self { OemError::Refused(m) => f.write_str(m) } }
}

impl std::error::Error for OemError {}

fn refuse<T>(m: impl Into<String>) -> Result<T, OemError> { Err(OemError::Refused(m.into())) }

/// The message's header and metadata (one segment).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OemMeta {
    pub originator: String,
    /// CREATION_DATE, an epoch in the standard's form; given, never read from a clock (the same states give the same bytes)
    pub creation_date: String,
    pub object_name: String,
    pub object_id: String,
    pub center_name: String,
    pub ref_frame: String,
    pub time_system: String,
}

/// One ephemeris line: epoch (the text as given), position [km], velocity [km/s].
#[derive(Debug, Clone, PartialEq)]
pub struct OemState {
    pub epoch: String,
    pub r_km: [f64; 3],
    pub v_kms: [f64; 3],
}

fn leap(y: i64) -> bool { (y % 4 == 0 && y % 100 != 0) || y % 400 == 0 }

fn days_in_month(y: i64, m: i64) -> i64 { match m { 1 | 3 | 5 | 7 | 8 | 10 | 12 => 31, 4 | 6 | 9 | 11 => 30, _ => if leap(y) { 29 } else { 28 } } }

/// Days since 1970-01-01 of a proleptic Gregorian date (Howard Hinnant's civil-from-days inverse).
fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

/// An epoch `YYYY-MM-DDThh:mm:ss[.f]` (the standard's calendar form; 1 to 9 fraction digits) as a key that orders: whole
/// seconds since 1970-01-01T00:00:00 and the fraction in nanoseconds.
pub fn epoch_key(s: &str) -> Result<(i64, u32), OemError> {
    let bad = || OemError::Refused(format!("epoch {s:?} is not YYYY-MM-DDThh:mm:ss[.f] (the standard's calendar form)"));
    let b = s.as_bytes();
    if b.len() < 19 || b[4] != b'-' || b[7] != b'-' || b[10] != b'T' || b[13] != b':' || b[16] != b':' { return Err(bad()); }
    let num = |a: usize, z: usize| -> Result<i64, OemError> {
        let t = &s[a..z];
        if t.bytes().all(|c| c.is_ascii_digit()) { t.parse::<i64>().map_err(|_| bad()) } else { Err(bad()) }
    };
    let (y, mo, d, h, mi, sec) = (num(0, 4)?, num(5, 7)?, num(8, 10)?, num(11, 13)?, num(14, 16)?, num(17, 19)?);
    if !(1..=12).contains(&mo) || d < 1 || d > days_in_month(y, mo) || h > 23 || mi > 59 || sec > 59 { return Err(bad()); }
    let mut ns: u32 = 0;
    if b.len() > 19 {
        if b[19] != b'.' || b.len() == 20 || b.len() > 29 || !b[20..].iter().all(|c| c.is_ascii_digit()) { return Err(bad()); }
        let f = &s[20..];
        ns = format!("{f:0<9}").parse::<u32>().map_err(|_| bad())?;
    }
    Ok((days_from_civil(y, mo, d) * 86400 + h * 3600 + mi * 60 + sec, ns))
}

fn header_value(name: &str, v: &str) -> Result<(), OemError> {
    if v.is_empty() { return refuse(format!("{name} is empty")); }
    if v.contains(['\n', '\r']) { return refuse(format!("{name} spans lines")); }
    Ok(())
}

/// Write the message (one segment) in KVN. Positions are printed to 1e-9 km (a micrometre) and velocities to 1e-12 km/s.
pub fn write(meta: &OemMeta, states: &[OemState]) -> Result<String, OemError> {
    if meta.ref_frame != FRAME {
        return refuse(format!("REF_FRAME {:?} is refused: this export writes {FRAME} only (DR-env-012); it does not rotate states into another frame", meta.ref_frame));
    }
    if !TIME_SYSTEMS.contains(&meta.time_system.as_str()) {
        return refuse(format!("TIME_SYSTEM {:?} is not one of CCSDS 502.0-B-3's ({})", meta.time_system, TIME_SYSTEMS.join(", ")));
    }
    for (n, v) in [("ORIGINATOR", &meta.originator), ("OBJECT_NAME", &meta.object_name), ("OBJECT_ID", &meta.object_id), ("CENTER_NAME", &meta.center_name)] {
        header_value(n, v)?;
    }
    epoch_key(&meta.creation_date).map_err(|_| OemError::Refused(format!("CREATION_DATE {:?} is not YYYY-MM-DDThh:mm:ss[.f]", meta.creation_date)))?;
    if states.is_empty() { return refuse("no states to write"); }
    let mut prev: Option<(i64, u32)> = None;
    for (i, s) in states.iter().enumerate() {
        let k = epoch_key(&s.epoch)?;
        if let Some(p) = prev {
            if k <= p { return refuse(format!("epochs are not monotonic increasing: state {} ({}) does not follow state {}", i + 1, s.epoch, i)); }
        }
        prev = Some(k);
        if !s.r_km.iter().chain(s.v_kms.iter()).all(|x| x.is_finite()) { return refuse(format!("state {} ({}) is not finite", i + 1, s.epoch)); }
    }
    let mut o = String::new();
    o.push_str("CCSDS_OEM_VERS = 3.0\n");
    o.push_str(&format!("CREATION_DATE = {}\nORIGINATOR = {}\n\n", meta.creation_date, meta.originator));
    o.push_str("META_START\n");
    o.push_str(&format!("OBJECT_NAME = {}\nOBJECT_ID = {}\nCENTER_NAME = {}\nREF_FRAME = {}\nTIME_SYSTEM = {}\n",
        meta.object_name, meta.object_id, meta.center_name, meta.ref_frame, meta.time_system));
    o.push_str(&format!("START_TIME = {}\nSTOP_TIME = {}\nMETA_STOP\n\n", states[0].epoch, states[states.len() - 1].epoch));
    for s in states {
        o.push_str(&format!("{} {:.9} {:.9} {:.9} {:.12} {:.12} {:.12}\n", s.epoch, s.r_km[0], s.r_km[1], s.r_km[2], s.v_kms[0], s.v_kms[1], s.v_kms[2]));
    }
    Ok(o)
}

/// The states of a CSV `epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms` (the header names the units and is required).
pub fn parse_states_csv(text: &str) -> Result<Vec<OemState>, OemError> {
    let mut lines = text.lines().filter(|l| !l.trim().is_empty());
    match lines.next() {
        Some(h) if h.trim() == "epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms" => {}
        _ => return refuse("the states' header must be epoch,x_km,y_km,z_km,vx_kms,vy_kms,vz_kms (position in km, velocity in km/s)"),
    }
    let mut out = Vec::new();
    for (i, l) in lines.enumerate() {
        let f: Vec<&str> = l.split(',').map(str::trim).collect();
        if f.len() != 7 { return refuse(format!("state line {}: 7 fields expected, {} found", i + 1, f.len())); }
        let mut x = [0.0f64; 6];
        for (k, t) in f[1..].iter().enumerate() {
            x[k] = t.parse::<f64>().map_err(|_| OemError::Refused(format!("state line {}: {t:?} is not a number", i + 1)))?;
        }
        out.push(OemState { epoch: f[0].to_string(), r_km: [x[0], x[1], x[2]], v_kms: [x[3], x[4], x[5]] });
    }
    Ok(out)
}
