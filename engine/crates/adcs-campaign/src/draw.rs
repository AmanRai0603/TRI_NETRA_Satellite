//! The dispersions of a run: `asils.campaign.draw` as the Python campaign (tools/engine_campaigns.py `draw`) takes them, the
//! generator, the order of the draws, the distributions and the seeds the same, so the run k of a campaign is the same run.
//! Monte Carlo: every dispersion from the run's own stream (seed + 7919 k). Edge: run 2j-1 / 2j puts dispersion j at its low
//! / high bound, every other one nominal; run 2n + j puts every dispersion at the bound the searched corner for the campaign's
//! j-th judged requirement states (`adverse`, searched by tools/sensitivity.py, never assumed). What is physical is the
//! design's (the realisable inertia and the Kp to ap table are its generated relations); only the draw is here.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::pynum::{py_repr, py_sum, Rng};
use adcs_sim::case::Case;
use adcs_sim::Error;
use serde_json::{Map, Value};

/// the distribution these kinds draw by their definition (frac is the half width, resp. the sigma)
const FIXED_DIST: [(&str, &str); 2] = [("inertia", "uniform"), ("mass", "normal")];

fn fixed(kind: &str) -> Option<&'static str> { FIXED_DIST.iter().find(|(k, _)| *k == kind).map(|(_, d)| *d) }

fn refuse(m: impl Into<String>) -> Error { Error::refused(m) }

/// Python's `repr` of a str (single quotes unless the text holds one and no double quote).
fn q(s: &str) -> String {
    if s.contains('\'') && !s.contains('"') { format!("\"{s}\"") } else { format!("'{}'", s.replace('\\', "\\\\").replace('\'', "\\'")) }
}

/// Python's `repr` of a JSON value, for a message.
fn vrepr(v: Option<&Value>) -> String {
    match v {
        None | Some(Value::Null) => "None".into(),
        Some(Value::String(s)) => q(s),
        Some(Value::Bool(b)) => if *b { "True".into() } else { "False".into() },
        Some(Value::Number(n)) => if let Some(i) = n.as_i64() { i.to_string() } else { py_repr(n.as_f64().unwrap_or(f64::NAN)) },
        Some(o) => o.to_string(),
    }
}

pub fn dispersion_list(c: &Value) -> Vec<Value> {
    match c.get("dispersions") { Some(Value::Array(a)) => a.clone(), Some(o) => vec![o.clone()], None => vec![] }
}

fn kind_of(s: &Value) -> &str { s.get("kind").and_then(Value::as_str).unwrap_or("") }

fn is_num(v: Option<&Value>) -> bool { v.map(|x| x.is_number()).unwrap_or(false) }

/// A dispersion's distribution (DR-vv-008, A15): its `dist` field, uniform when none is stated. A kind that fixes its own
/// distribution (inertia is uniform, mass normal) cannot be given another; a word that is neither uniform nor normal is refused by
/// name; a normal dispersion states its mean and a sigma above zero (they are not guessed from the bounds).
pub fn dist_of(s: &Value) -> Result<&'static str, Error> {
    let kind = kind_of(s);
    let dist = match s.get("dist") {
        None => fixed(kind).unwrap_or("uniform").to_string(),
        Some(Value::String(d)) => d.clone(),
        Some(o) => return Err(refuse(format!("dispersion {kind}: dist {} is not one of uniform, normal", vrepr(Some(o))))),
    };
    let d = match dist.as_str() { "uniform" => "uniform", "normal" => "normal",
        _ => return Err(refuse(format!("dispersion {kind}: dist {} is not one of uniform, normal", q(&dist)))) };
    if let Some(f) = fixed(kind) {
        if d != f { return Err(refuse(format!("dispersion {kind}: it is drawn {f} by its definition; dist {} is refused", q(&dist)))); }
    }
    if d == "normal" && fixed(kind).is_none() {
        let (m, g) = (s.get("mean"), s.get("sigma"));
        let ok = is_num(m) && is_num(g) && m.and_then(Value::as_f64).is_some_and(f64::is_finite) && g.and_then(Value::as_f64).is_some_and(|g| g.is_finite() && g > 0.0);
        if !ok { return Err(refuse(format!("dispersion {kind}: a normal dispersion states its mean and a sigma above zero (mean {}, sigma {})", vrepr(m), vrepr(g)))); }
    }
    Ok(d)
}

/// [{kind, dist, source}] of a campaign's dispersions, the source null where none is stated (DR-vv-008, A15). It refuses a
/// dispersion whose distribution is not stated sensibly and a normal one of an edge campaign that states no bounds.
pub fn pedigree(c: &Value) -> Result<Vec<Value>, Error> {
    let edge = is_edge(c);
    let mut out = vec![];
    for s in dispersion_list(c) {
        let d = dist_of(&s)?;
        if edge && d == "normal" && fixed(kind_of(&s)).is_none() && !(s.get("lo").is_some() && s.get("hi").is_some()) {
            return Err(refuse(format!("dispersion {}: an edge campaign puts a dispersion at its bounds; a normal one states lo and hi as well", kind_of(&s))));
        }
        let src = s.get("source").and_then(Value::as_str).map(str::trim).filter(|x| !x.is_empty());
        let mut m = Map::new();
        m.insert("kind".into(), s.get("kind").cloned().unwrap_or(Value::Null));
        m.insert("dist".into(), d.into());
        m.insert("source".into(), src.map(Value::from).unwrap_or(Value::Null));
        out.push(Value::Object(m));
    }
    Ok(out)
}

/// The kinds of dispersion a campaign states no source for (reported, never refused: DR-vv-008).
pub fn unsourced(c: &Value) -> Result<Vec<Value>, Error> {
    Ok(pedigree(c)?.into_iter().filter(|p| p["source"].is_null()).map(|p| p["kind"].clone()).collect())
}

pub fn is_edge(c: &Value) -> bool { c.get("type").and_then(Value::as_str).unwrap_or("mc") == "edge" }

/// The runs of an edge campaign: each dispersion at its low and its high bound (2n), then one adverse run for each
/// requirement it states a searched corner for (A9, DR-vv-006).
pub fn edge_runs(c: &Value) -> usize {
    2 * dispersion_list(c).len() + c.get("adverse").and_then(Value::as_array).map(Vec::len).unwrap_or(0)
}

fn adverse_corner(c: &Value, j: i64) -> Result<Vec<f64>, Error> {
    let ds = dispersion_list(c);
    let adv = c.get("adverse").and_then(Value::as_array).cloned().unwrap_or_default();
    let n = ds.len() as i64;
    let id = c.get("id").and_then(Value::as_str).unwrap_or("?");
    if j < 1 || j > adv.len() as i64 {
        return Err(refuse(format!("edge campaign {id}: run {} is an adverse run and the campaign states no searched corner for it (adverse): the adverse corner is searched (tools/sensitivity.py), never assumed from the bounds (DR-vv-006)", 2 * n + j)));
    }
    let a = &adv[(j - 1) as usize];
    let mut u = vec![];
    for s in &ds {
        let side = a.get("corner").and_then(|c| c.get(kind_of(s)));
        match side.and_then(Value::as_str) {
            Some("hi") => u.push(1.0),
            Some("lo") => u.push(0.0),
            _ => return Err(refuse(format!("edge campaign {id}: the adverse corner for {} puts {} at {}: every dispersion at lo or hi (DR-vv-006)",
                vrepr(a.get("metric")), kind_of(s), vrepr(side)))),
        }
    }
    Ok(u)
}

/// What a draw reads of the case: its stated numbers and the span of a line.
pub struct CaseView<'a> { pub case: &'a Case, pub id: &'a str }

impl CaseView<'_> {
    fn get(&self, k: &str) -> Result<f64, Error> {
        let v = self.case.get(k);
        if v.is_finite() { Ok(v) } else { Err(refuse(format!("case {}: {k} is not stated; the draw needs it", self.id))) }
    }
    /// The range a person states on a case line (lo and hi), else the developer's proposal's.
    fn span(&self, k: &str) -> Result<(f64, f64), Error> {
        let (lo, hi) = self.case.span(k);
        if lo.is_finite() && hi.is_finite() { return Ok((lo, hi)); }
        if let Some(p) = self.case.proposals.get(k) { if p.1.is_finite() && p.2.is_finite() { return Ok((p.1, p.2)); } }
        Err(refuse(format!("case {}: {k} states no range (lo and hi), and no proposal for it does", self.id)))
    }
    fn principal_moments(&self) -> Result<[[f64; 3]; 3], Error> {
        Ok(adcs_sim::gen::truthplant::principal_inertia(self.get("mass.imin")?, self.get("mass.iint")?, self.get("mass.imax")?))
    }
}

/// A draw that is not a body (inertia_realisable) is drawn again, from a stream of its own derived from the run's seed and the attempt,
/// so no other dispersion of the run moves and a draw that was a body is unchanged.
fn redraw_inertia(j: [[f64; 3]; 3], mut f: [f64; 3], frac: f64, stream: u64) -> Result<[f64; 3], Error> {
    for n in 1..=1000u64 {
        if adcs_sim::gen::truthplant::inertia_realisable(j, f) { return Ok(f); }
        let mut r = Rng::new(stream + 104729 * n);
        f = [1.0 + frac * (2.0 * r.random() - 1.0), 1.0 + frac * (2.0 * r.random() - 1.0), 1.0 + frac * (2.0 * r.random() - 1.0)];
    }
    Err(Error::run(format!("campaign draw: no realisable inertia in 1000 draws (frac {}, case inertia {:?})", py_repr(frac), j)))
}

/// How a dispersion's U(a, b) is taken.
enum Pick { Uniform, Normal { mean: f64, sigma: f64 }, Bound { hi: bool }, Point(f64) }

fn f(v: &Value) -> f64 { v.as_f64().unwrap_or(f64::NAN) }

fn jn(x: f64) -> Value { Value::from(x) }

/// The run's draw, one run of the campaign: the `engine.*` / `initial.*` settings as `key=json` text (as the Python writes them,
/// repr of its floats) and the named draws it records.
pub struct Draw { pub sets: Vec<String>, pub draws: Map<String, Value> }

/// The JSON text of a setting's value as Python's json.dumps writes it: an int as it is, a float as its repr, a list of numbers
/// with ", " between.
fn dumps(v: &Value) -> String {
    match v {
        Value::Number(n) => match n.as_i64() { Some(i) => i.to_string(), None => py_repr(n.as_f64().unwrap_or(f64::NAN)) },
        Value::Array(a) => format!("[{}]", a.iter().map(dumps).collect::<Vec<_>>().join(", ")),
        o => o.to_string(),
    }
}

pub fn draw(c: &Value, k: u64, cv: &CaseView) -> Result<Draw, Error> {
    let seed = c.get("seed").and_then(Value::as_u64).ok_or_else(|| refuse("campaign: no integer seed"))?;
    let stream = seed + 7919 * k;
    let mut rng = Rng::new(stream);
    let ds = dispersion_list(c);
    let edge = is_edge(c);
    pedigree(c)?;                 // a dispersion's distribution is checked before anything is drawn (A15)
    let n = ds.len() as u64;
    let (mut which, mut hi, mut pos) = (0u64, true, None::<Vec<f64>>);
    if edge && k <= 2 * n {
        which = k.div_ceil(2) as u64;
        hi = k % 2 == 0;
    } else if edge {
        pos = Some(adverse_corner(c, (k - 2 * n) as i64)?);
    }
    let mut sets: Vec<(String, Value)> = vec![];
    let mut d = Map::new();
    if edge && which == 0 {
        let adv = c.get("adverse").and_then(Value::as_array).cloned().unwrap_or_default();
        d.insert("adverse_for".into(), adv[(k - 2 * n - 1) as usize].get("metric").cloned().unwrap_or(Value::Null));
    }
    if let Some(x) = c.get("duration_s") { sets.push(("engine.duration_s".into(), x.clone())); }
    macro_rules! unit { () => {{
        let u = [rng.gauss(), rng.gauss(), rng.gauss()];
        let nrm = py_sum(u.iter().map(|y| y * y)).sqrt();
        [u[0] / nrm, u[1] / nrm, u[2] / nrm]
    }}; }
    for (i0, s0) in ds.iter().enumerate() {
        let i = i0 as u64 + 1;
        let mut s = s0.clone();
        let mut pick = Pick::Uniform;
        if edge {
            if which > 0 && i != which { continue; }
            pick = if which > 0 { Pick::Bound { hi } } else { Pick::Point(pos.as_ref().unwrap()[i0]) };
            d.insert("edge_case".into(), (which as i64).into());
            d.insert("edge_high".into(), (hi as i64).into());
        } else if dist_of(&s)? == "normal" && fixed(kind_of(&s)).is_none() {
            pick = Pick::Normal { mean: f(&s["mean"]), sigma: f(&s["sigma"]) };
            let m = s["mean"].clone();
            let o = s.as_object_mut().unwrap();
            if !o.contains_key("lo") { o.insert("lo".into(), m.clone()); }
            if !o.contains_key("hi") { o.insert("hi".into(), m); }
        }
        let kind = kind_of(&s).to_string();
        // U(a, b): a draw between the bounds, a bound, a point of the way between them, or about the mean
        macro_rules! u { ($a:expr, $b:expr) => {{
            let (a, b): (Value, Value) = ($a, $b);
            match &pick {
                Pick::Uniform => jn(f(&a) + (f(&b) - f(&a)) * rng.random()),
                Pick::Normal { mean, sigma } => jn(mean + sigma * rng.gauss()),
                Pick::Bound { hi } => if *hi { b } else { a },
                Pick::Point(x) => if *x == 1.0 { b } else if *x == 0.0 { a } else { jn(f(&a) + (f(&b) - f(&a)) * x) },
            }
        }}; }
        let bound = |key: &str| -> Result<Value, Error> {
            s.get(key).filter(|v| v.is_number()).cloned().ok_or_else(|| refuse(format!("dispersion {kind}: it states no {key}")))
        };
        let frac = || -> Result<f64, Error> { s.get("frac").and_then(Value::as_f64).ok_or_else(|| refuse(format!("dispersion {kind}: it states no frac"))) };
        let before = sets.len();
        match kind.as_str() {
            "inertia" => {
                let fr = frac()?;
                let mut fv = [1.0 + fr * (2.0 * rng.random() - 1.0), 1.0 + fr * (2.0 * rng.random() - 1.0), 1.0 + fr * (2.0 * rng.random() - 1.0)];
                let j = cv.principal_moments()?;
                if edge {
                    let g = 1.0 + fr * (2.0 * f(&u!(Value::from(0), Value::from(1))) - 1.0);
                    fv = adcs_sim::gen::truthplant::realisable_scale(j, [g, 2.0 - g, g]);
                } else {
                    fv = redraw_inertia(j, fv, fr, stream)?;
                }
                sets.push(("engine.inertia_scale".into(), Value::Array(fv.iter().map(|x| jn(*x)).collect())));
                d.insert("inertia_scale_x".into(), jn(fv[0]));
                d.insert("inertia_scale_y".into(), jn(fv[1]));
                d.insert("inertia_scale_z".into(), jn(fv[2]));
            }
            "mass" => {
                let v = cv.get("mass.m")? * (1.0 + frac()? * rng.gauss());
                sets.push(("engine.mass_kg".into(), jn(v)));
                d.insert("mass_kg".into(), jn(v));
            }
            "cm_offset" => {
                let uu = unit!();
                let m = cv.get("surface.cpa")? * f(&u!(bound("lo")?, bound("hi")?));
                sets.push(("engine.cm_offset_m".into(), Value::Array(uu.iter().map(|x| jn(m * x)).collect())));
                d.insert("cm_offset_mm".into(), jn(m * 1000.0));
            }
            "residual_dipole" => {
                let uu = unit!();
                let m = cv.get("magnetic.dres")? * f(&u!(bound("lo")?, bound("hi")?));
                sets.push(("engine.m_res".into(), Value::Array(uu.iter().map(|x| jn(m * x)).collect())));
                d.insert("residual_dipole_Am2".into(), jn(m));
            }
            "solar_flux" => {
                let v = u!(bound("lo")?, bound("hi")?);
                sets.push(("engine.f107".into(), v.clone()));
                sets.push(("engine.f107a".into(), v.clone()));
                d.insert("F107".into(), v);
            }
            "kp" => {
                let v = u!(bound("lo")?, bound("hi")?);
                sets.push(("engine.kp".into(), v.clone()));
                sets.push(("engine.ap".into(), Value::from(adcs_pop::gen::swindex::kp2ap(f(&v)) as i64)));
                d.insert("Kp".into(), v);
            }
            "accommodation" => { let v = u!(bound("lo")?, bound("hi")?); sets.push(("engine.accommodation".into(), v.clone())); d.insert("sigma_accom".into(), v); }
            "reflectivity" => { let v = u!(bound("lo")?, bound("hi")?); sets.push(("engine.refl".into(), v.clone())); d.insert("reflectivity".into(), v); }
            "wind_scale" => { let v = u!(bound("lo")?, bound("hi")?); sets.push(("engine.wind_scale".into(), v.clone())); d.insert("wind_scale".into(), v); }
            "initial_error_deg" => {
                let uu = unit!();
                let v = u!(bound("lo")?, bound("hi")?);
                sets.push(("initial.attitude.axis_body".into(), Value::Array(uu.iter().map(|x| jn(*x)).collect())));
                sets.push(("initial.attitude.angle_deg".into(), v.clone()));
                d.insert("initial_error_deg".into(), v);
            }
            "initial_rate_deg_s" => {
                let (lo, hi_) = match s.get("from_case").and_then(Value::as_str) {
                    Some(key) => cv.span(key)?,
                    None => (f(&bound("lo")?), f(&bound("hi")?)),
                };
                let v = u!(jn(lo), jn(hi_));
                sets.push(("initial.rate.magnitude_deg_s".into(), v.clone()));
                d.insert("initial_rate_deg_s".into(), v);
            }
            "epoch_days" => { let v = u!(bound("lo")?, bound("hi")?); sets.push(("engine.epoch_days".into(), v.clone())); d.insert("epoch_days".into(), v); }
            "ltan_h" => { let v = u!(bound("lo")?, bound("hi")?); sets.push(("engine.ltan_h".into(), v.clone())); d.insert("ltan_h".into(), v); }
            "alt_km" => { let v = u!(bound("lo")?, bound("hi")?); sets.push(("engine.alt_km".into(), v.clone())); d.insert("alt_km".into(), v); }
            "inertia_products" => {
                let (lo, hi_) = (bound("lo")?, bound("hi")?);
                let fv = [u!(lo.clone(), hi_.clone()), u!(lo.clone(), hi_.clone()), u!(lo, hi_)];
                sets.push(("engine.inertia_products".into(), Value::Array(fv.to_vec())));
                d.insert("product_xy".into(), fv[0].clone());
                d.insert("product_xz".into(), fv[1].clone());
                d.insert("product_yz".into(), fv[2].clone());
            }
            "arg_lat_deg" => { let v = u!(Value::from(0), Value::from(360)); sets.push(("initial.arg_lat_deg".into(), v.clone())); d.insert("arg_lat_deg".into(), v); }
            other => return Err(refuse(format!("unknown dispersion {other}"))),
        }
        let _ = before;
    }
    Ok(Draw { sets: sets.iter().map(|(a, b)| format!("{a}={}", dumps(b))).collect(), draws: d })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_dispersion_is_refused_by_name() {
        let bad = |s: &str| dist_of(&serde_json::from_str(s).unwrap()).unwrap_err().message().to_string();
        assert!(bad(r#"{"kind":"mass","dist":"uniform"}"#).contains("it is drawn normal by its definition; dist 'uniform' is refused"));
        assert!(bad(r#"{"kind":"kp","dist":"cauchy"}"#).contains("dist 'cauchy' is not one of uniform, normal"));
        assert!(bad(r#"{"kind":"kp","dist":"normal","mean":3}"#).contains("states its mean and a sigma above zero (mean 3, sigma None)"));
        assert_eq!(dist_of(&serde_json::from_str(r#"{"kind":"kp"}"#).unwrap()).unwrap(), "uniform");
    }

    #[test]
    fn settings_are_written_as_python_writes_them() {
        assert_eq!(dumps(&serde_json::from_str("[1.0, 2e-7, 560]").unwrap()), "[1.0, 2e-07, 560]");
        assert_eq!(dumps(&Value::from(1e16)), "1e+16");
    }
}
