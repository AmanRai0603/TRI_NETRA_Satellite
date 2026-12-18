//! What a campaign must show and what it may fly: the level and interpretation a requirement is read by (the case's, else the
//! design's `kpi_default_claim`), the runs that needs (the success-run theorem), the refusals before any run is flown (a stream two
//! campaigns share, a flight shorter than the requirement it judges). As tools/engine_campaigns.py.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::draw::{dispersion_list, is_edge};
use adcs_sim::case::Case;
use adcs_sim::schema::METRIC_KINDS;
use adcs_sim::Error;
use serde_json::Value;
use std::collections::BTreeMap;

const INTERPRETATIONS: [&str; 4] = ["each_run", "temporal", "ensemble", "mixed"];      // kpimetrics' ClaimInterpretation, in its order

/// The probability a level column states: a percentage, a plain number from 0 to 100 (A11); refused by name otherwise.
/// kpistats' p is a fraction in 0 .. 1.
pub fn parse_level(text: &str, wher: &str) -> Result<f64, Error> {
    let t = text.trim();
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    let plain = match t.split_once('.') { None => digits(t), Some((a, b)) => (digits(a) || a.is_empty()) && (digits(b) || (b.is_empty() && !a.is_empty())) };
    let x = if plain { t.parse::<f64>().unwrap_or(f64::NAN) } else { f64::NAN };
    if !(0.0..=100.0).contains(&x) {
        return Err(Error::refused(format!("{wher}: the level '{t}' is not a percentage: a plain number from 0 to 100 (for example 99.73), no comma, sign or percent sign")));
    }
    // round(x / 100, 12) as Python rounds: the decimal expansion of the double, to 12 places, half even
    Ok(format!("{:.12}", x / 100.0).parse().unwrap())
}

/// Every level the case states is a percentage (the case reader of the tools refuses the others whenever it reads the case).
pub fn check_levels(case: &Case) -> Result<(), Error> {
    for (k, l) in &case.levels { parse_level(l, &format!("case {} ({k})", case.file))?; }
    Ok(())
}

/// (the probability, the interpretation) the requirement a scenario's metric is judged against is read by: the level the case
/// states for it, else the design's default for the metric's kind; the interpretation the case states (a row
/// meta.interpretation.<key>), else the design's. (None, "none") for a metric with no requirement: nothing is judged.
pub fn level_for(case: &Case, metric: &Value) -> Result<(Option<f64>, &'static str), Error> {
    let req = match metric.get("requirement").and_then(Value::as_str).filter(|r| !r.is_empty()) { Some(r) => r, None => return Ok((None, "none")) };
    let kind = metric.get("kind").and_then(Value::as_str).unwrap_or("none");
    let ix = METRIC_KINDS.iter().position(|k| *k == kind).unwrap_or(METRIC_KINDS.len());      // "none" is the one after the last
    let (ci, cl) = adcs_sim::gen::kpimetrics::kpi_default_claim(ix as i64);
    let (mut interp, mut p) = (INTERPRETATIONS[ci as usize], cl);
    if let Some(stated) = case.levels.get(req) {
        p = parse_level(stated, &format!("case row {req} level"))?;
        if interp == "each_run" { interp = "temporal"; }
    }
    if let Some(word) = case.meta.get(&format!("meta.interpretation.{req}")).filter(|w| !w.is_empty()) {
        interp = INTERPRETATIONS.iter().find(|i| *i == word)
            .ok_or_else(|| Error::refused(format!("case row meta.interpretation.{req} = '{word}': the interpretation is one of {}", INTERPRETATIONS.join(", "))))?;
    }
    if interp == "each_run" { p = 0.0; }
    Ok((Some(p), interp))
}

/// {metric id: level} of the metrics a campaign's scenario judges against a requirement.
pub fn levels_of(case: &Case, scen: &Value) -> Result<BTreeMap<String, Option<f64>>, Error> {
    let mut out = BTreeMap::new();
    for m in scen.get("metrics").and_then(Value::as_array).into_iter().flatten() {
        if m.get("requirement").and_then(Value::as_str).is_some_and(|r| !r.is_empty()) {
            out.insert(m.get("id").and_then(Value::as_str).unwrap_or("").to_string(), level_for(case, m)?.0);
        }
    }
    Ok(out)
}

/// Runs with no failure that show a probability of at least p at the confidence: ceil(ln(1 - confidence) / ln(p)).
pub fn success_runs(p: f64, confidence: f64) -> usize { ((1.0 - confidence).ln() / p.ln()).ceil() as usize }

/// The probability the campaign must show (the strictest level any judged requirement is read by) and the runs that needs at the
/// campaign's confidence; (None, runs) when the campaign states no confidence or no judged requirement has a level.
pub fn claim(c: &Value, case: &Case, scen: &Value) -> Result<(Option<f64>, usize), Error> {
    let runs = c.get("runs").and_then(Value::as_u64).unwrap_or(1) as usize;
    let conf = match c.get("confidence").and_then(Value::as_f64) { Some(x) => x, None => return Ok((None, runs)) };
    let mut ps = vec![];
    for m in scen.get("metrics").and_then(Value::as_array).into_iter().flatten() {
        if let Some(p) = level_for(case, m)?.0.filter(|p| *p != 0.0) { ps.push(p); }
    }
    match ps.iter().cloned().reduce(f64::max) {
        None => Ok((None, runs)),
        Some(p) => Ok((Some(p), runs.max(success_runs(p, conf)))),
    }
}

/// No two campaigns share a seed (A16): a stream seed + 7919 k two campaigns meet at is refused by name; so is a search seed that
/// is another's stream or another search's seed (DR-vv-006). `campaigns` are (campaign, the runs it flies).
pub fn check_seeds(campaigns: &[(Value, usize)]) -> Result<(), Error> {
    let id = |c: &Value| c.get("id").and_then(Value::as_str).unwrap_or("?").to_string();
    let mut seen: BTreeMap<u64, String> = BTreeMap::new();
    for (c, runs) in campaigns {
        let seed = c.get("seed").and_then(Value::as_u64).unwrap_or(0);
        for k in 1..=*runs as u64 {
            let st = seed + 7919 * k;
            if let Some(o) = seen.get(&st).filter(|o| **o != id(c)) {
                return Err(Error::refused(format!("campaigns {o} and {} fly the same random stream (seed {seed}, run {k}): every campaign has a seed of its own", id(c))));
            }
            seen.insert(st, id(c));
        }
    }
    for (c, _) in campaigns {
        let Some(sd) = c.get("search").and_then(|s| s.get("seed")).and_then(Value::as_u64) else { continue };
        if let Some(o) = seen.get(&sd) {
            return Err(Error::refused(format!("campaign {}'s search seed {sd} is a stream of {o}: a search has a seed of its own (DR-vv-006)", id(c))));
        }
        seen.insert(sd, id(c));
    }
    Ok(())
}

/// The factor of a unit of time to seconds; any other unit is refused by name.
fn seconds(unit: &str, wher: &str) -> Result<f64, Error> {
    Ok(match unit { "" | "Second" | "s" => 1.0, "Minute" | "min" => 60.0, "Hour" => 3600.0, "Day" => 86400.0, "Year" => 365.25 * 86400.0,
        _ => return Err(Error::refused(format!("{wher}: the unit '{unit}' is not a unit of time this check converts; the value is refused, not left out"))) })
}

/// A campaign that judges a time to reach a rate against a requirement flies at least that long (A14): a shorter flight can only
/// say 'not reached'.
pub fn check_duration(c: &Value, case: &Case, scen: &Value) -> Result<(), Error> {
    let id = c.get("id").and_then(Value::as_str).unwrap_or("?");
    let cid = c.get("case").and_then(Value::as_str).unwrap_or("?");
    let flown = c.get("duration_s").and_then(Value::as_f64).or_else(|| scen.get("time").and_then(|t| t.get("duration_s")).and_then(Value::as_f64)).unwrap_or(f64::NAN);
    for m in scen.get("metrics").and_then(Value::as_array).into_iter().flatten() {
        let Some(req) = m.get("requirement").and_then(Value::as_str).filter(|r| !r.is_empty()) else { continue };
        let v = case.get(req);
        if m.get("kind").and_then(Value::as_str) == Some("time_to_rate") && v.is_finite() {
            let need = v * seconds(case.units.get(req).map(String::as_str).unwrap_or(""), &format!("case {cid} {req}"))?;
            if flown < need {
                return Err(Error::refused(format!("campaign {id} flies {} s, short of {req} = {} s of case {cid}: a time to reach a rate cannot be shown in less than the requirement",
                    crate::pynum::py_repr(flown), crate::pynum::py_repr(need))));
            }
        }
    }
    Ok(())
}

/// An edge campaign states the runs its dispersions and searched corners make (A9).
pub fn check_edge_runs(c: &Value) -> Result<(), Error> {
    if c.get("type").and_then(Value::as_str) == Some("edge") && is_edge(c) {
        let (r, e) = (c.get("runs").and_then(Value::as_u64).unwrap_or(0) as usize, crate::draw::edge_runs(c));
        if r != e {
            return Err(Error::refused(format!("edge campaign {} states {r} runs; its dispersions and searched corners make {e}", c.get("id").and_then(Value::as_str).unwrap_or("?"))));
        }
    }
    let _ = dispersion_list;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_level_is_a_percentage_or_refused() {
        assert_eq!(parse_level("99.73", "x").unwrap(), 0.9973);
        assert_eq!(parse_level(" 95 ", "x").unwrap(), 0.95);
        assert_eq!(parse_level("0", "x").unwrap(), 0.0);
        for bad in ["", "99,7", "-1", "101", "95%", "abc", ".", "1e2"] { assert!(parse_level(bad, "case").is_err(), "{bad}"); }
        assert_eq!(parse_level(".5", "x").unwrap(), 0.005);
        assert_eq!(parse_level("5.", "x").unwrap(), 0.05);
    }
    #[test]
    fn the_success_run_theorem() { assert_eq!(success_runs(0.9973, 0.95), 1109); }
    #[test]
    fn a_shared_stream_is_refused_by_both_names() {
        let c = |id: &str, seed: u64| serde_json::json!({"id": id, "seed": seed});
        let e = check_seeds(&[(c("a", 100), 3), (c("b", 100), 2)]).unwrap_err();
        assert!(e.message().contains("campaigns a and b fly the same random stream (seed 100, run 1)"));
        assert!(check_seeds(&[(c("a", 100), 3), (c("b", 101), 2)]).is_ok());
    }
}
