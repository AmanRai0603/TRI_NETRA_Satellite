//! ECSS-E-ST-60-10C statistical interpretations of each error metric over a campaign (one value each, in the metric's unit), as
//! tools/engine_campaigns.py `interpretations` takes them from the runs' kept channels (interp.csv):
//!   temporal  the statistic within each run, then the worst run
//!   ensemble  the quantile across runs at each instant, then the worst instant (runs aligned by time, A17)
//!   mixed     the quantile over every sample of every run, pooled
//! For ape/ape_los/ake/ake_los metrics with a percentile or max statistic; the runs share one time grid. The window of a
//! metric (kpi_window) and every statistic (kpi_statistic: the ceil(q n)-th smallest finite value) are the design's.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use adcs_sim::gen::{kpistats as ks};
use adcs_sim::Error;
use serde_json::{json, Map, Value};
use std::path::Path;

/// the error channels the interpretations read, by metric kind
pub const CHANNEL: [(&str, &str); 4] = [("ape", "ape_3ax_deg"), ("ape_los", "ape_los_deg"), ("ake", "ake_3ax_deg"), ("ake_los", "ake_los_deg")];

fn statistic_of(word: &str) -> Option<i64> {
    match word { "p99.73" => Some(ks::METRICSTAT_P9973), "p95" => Some(ks::METRICSTAT_P95), "max" => Some(ks::METRICSTAT_MAX), _ => None }
}

/// One run's kept channels: the header and the rows (parsed once), and the orbit's period from its manifest.
pub struct RunData { head: Vec<String>, cols: Vec<Vec<f64>>, period: f64 }

pub fn read_run(dir: &Path) -> Result<Option<RunData>, Error> {
    let f = ["interp.csv", "channels.csv"].iter().map(|n| dir.join(n)).find(|p| p.exists());
    let man = dir.join("manifest.json");
    let Some(f) = f.filter(|_| man.exists()) else { return Ok(None) };
    let txt = std::fs::read_to_string(&f).map_err(|e| Error::io(&f, e))?;
    let mut lines = txt.lines();
    let head: Vec<String> = lines.next().unwrap_or("").trim().split(',').map(String::from).collect();
    let mut cols = vec![vec![]; head.len()];
    for (n, l) in lines.enumerate() {
        if l.trim().is_empty() { continue; }
        let f_: Vec<&str> = l.split(',').collect();
        if f_.len() != head.len() { return Err(Error::malformed(format!("{}: line {} has {} fields, the header {}", f.display(), n + 2, f_.len(), head.len()))); }
        for (c, x) in cols.iter_mut().zip(f_) {
            c.push(x.trim().parse::<f64>().map_err(|_| Error::malformed(format!("{}: line {}: {x:?} is not a number", f.display(), n + 2)))?);
        }
    }
    let m = adcs_sim::json::read(&man)?;
    Ok(Some(RunData { head, cols, period: m["orbit"]["period_s"].as_f64().unwrap_or(f64::NAN) }))
}

impl RunData {
    fn col(&self, name: &str) -> Option<&Vec<f64>> { self.head.iter().position(|h| h == name).map(|i| &self.cols[i]) }
}

/// The samples a metric's window (the scenario's word: all, last_orbit, last_half_orbit, pointing, after_s:<s> or
/// eclipse_s:<half width, s>) takes: the design's kpi_window. 'pointing' needs the mode channel and 'eclipse_s' the shadow factor.
fn window_index(t: &[f64], spec: &str, period: f64, mode: Option<&Vec<f64>>, nu: Option<&Vec<f64>>) -> Result<Vec<usize>, Error> {
    let words = [("all", 0), ("last_orbit", 1), ("last_half_orbit", 2), ("pointing", 3)];
    let (w, after) = if let Some(s) = spec.strip_prefix("after_s:") { (4, s.parse::<f64>().unwrap_or(f64::NAN)) }
        else if let Some(s) = spec.strip_prefix("eclipse_s:") { (5, s.parse::<f64>().unwrap_or(f64::NAN)) }
        else if let Some((_, i)) = words.iter().find(|(n, _)| *n == spec) { (*i, 0.0) }
        else { return Err(Error::refused(format!("window '{spec}': one of all, last_orbit, last_half_orbit, pointing, after_s:<seconds> or eclipse_s:<half width, seconds>"))) };
    if w == 5 && nu.is_none() { return Err(Error::refused(format!("window '{spec}' needs the shadow factor (shadow_nu), which this run's channels do not carry"))); }
    if w == 3 && mode.is_none() { return Err(Error::refused("window 'pointing' needs the mode channel, which this run's channels do not carry")); }
    let n = t.len();
    let (mut tt, mut md, mut nn, mut idx) = (t.to_vec(), mode.map(|m| m.iter().map(|x| *x as i64).collect()).unwrap_or_else(|| vec![0i64; n]), nu.cloned().unwrap_or_else(|| vec![1.0; n]), vec![0i64; n]);
    let ni = ks::kpi_window(w, after, &mut tt, &mut md, &mut nn, n as i64, period, &mut idx);
    Ok(idx[..ni as usize].iter().map(|j| *j as usize).collect())
}

/// the statistic st of the finite values of x, the design's (None when there is none)
fn stat(x: &[f64], st: i64) -> Option<f64> {
    let n = x.len();
    let (mut xx, mut w, mut tmp) = (x.to_vec(), vec![0.0; n.max(1)], vec![0.0; n.max(1)]);
    let v = ks::kpi_statistic(&mut xx, n as i64, st, &mut w, &mut tmp);
    if v.is_nan() { None } else { Some(v) }
}

/// numpy's `round(x, 9)`: multiplied, rounded half to even, divided
fn round9(x: f64) -> f64 { (x * 1e9).round_ties_even() / 1e9 }

pub fn interpretations(runs: &[RunData], metrics: &[Value]) -> Result<Vec<Value>, Error> {
    let mut out = vec![];
    if runs.is_empty() { return Ok(out); }
    for m in metrics {
        let kind = m.get("kind").and_then(Value::as_str).unwrap_or("");
        let word = m.get("statistic").and_then(Value::as_str).unwrap_or("max");
        let (Some(col), Some(st)) = (CHANNEL.iter().find(|(k, _)| *k == kind).map(|c| c.1), statistic_of(word)) else { continue };
        let id = m.get("id").and_then(Value::as_str).unwrap_or("");
        let (mut per_run, mut instants): (Vec<Vec<f64>>, Vec<Vec<f64>>) = (vec![], vec![]);
        for r in runs {
            let Some(c) = r.col(col) else { continue };
            let t = r.col("t_s").ok_or_else(|| Error::malformed("the kept channels carry no t_s"))?;
            let idx = window_index(t, m.get("window").and_then(Value::as_str).unwrap_or("all"), r.period, r.col("mode"), r.col("shadow_nu"))?;
            per_run.push(idx.iter().map(|j| c[*j]).collect());
            instants.push(idx.iter().map(|j| round9(t[*j])).collect());
        }
        if per_run.is_empty() { continue; }
        let temporal = per_run.iter().filter_map(|x| stat(x, st)).reduce(f64::max);
        // the ensemble is across runs at ONE instant (A17): the runs are aligned by their times, never by the place of a sample in
        // its run; only the instants every run has are in it. Runs that share none have no ensemble: that interpretation is refused
        // by name (ensemble null, ensemble_refused the reason), never the campaign; temporal and mixed stand
        let key = |x: f64| (x + 0.0).to_bits();             // -0 and 0 are one instant
        let mut at: Vec<std::collections::HashMap<u64, usize>> = vec![];
        for x in &instants {
            let mut h = std::collections::HashMap::with_capacity(x.len());
            for (j, t) in x.iter().enumerate() {
                if h.insert(key(*t), j).is_some() {
                    return Err(Error::refused(format!("interpretations {id}: a run holds one instant twice, so its samples cannot be aligned by time")));
                }
            }
            at.push(h);
        }
        let mut common: Vec<f64> = instants[0].iter().copied().filter(|t| at[1..].iter().all(|h| h.contains_key(&key(*t)))).collect();
        common.sort_by(|a, b| a.total_cmp(b));
        let (mut ensemble, mut refused) = (None, None);
        if common.is_empty() {
            refused = Some("the runs' time grids share no instant in the window (their samples are offset, or the window moves with the run), so there is no ensemble across runs at one instant; the runs are not aligned by place");
        } else {
            let mut worst: Option<f64> = None;
            for c in &common {
                let colv: Vec<f64> = per_run.iter().zip(&at).map(|(x, h)| x[h[&key(*c)]]).collect();
                if let Some(v) = stat(&colv, st) { worst = Some(worst.map_or(v, |w: f64| w.max(v))); }
            }
            ensemble = worst;
        }
        let pooled: Vec<f64> = per_run.iter().flatten().copied().collect();
        let mixed = stat(&pooled, st);
        let mut row = Map::new();
        row.insert("id".into(), id.into());
        row.insert("statistic".into(), word.into());
        row.insert("runs".into(), per_run.len().into());
        row.insert("instants".into(), common.len().into());
        row.insert("temporal".into(), temporal.map(Value::from).unwrap_or(Value::Null));
        row.insert("ensemble".into(), ensemble.map(Value::from).unwrap_or(Value::Null));
        row.insert("mixed".into(), mixed.map(Value::from).unwrap_or(Value::Null));
        if let Some(r) = refused { row.insert("ensemble_refused".into(), json!(r)); }
        out.push(Value::Object(row));
    }
    Ok(out)
}
