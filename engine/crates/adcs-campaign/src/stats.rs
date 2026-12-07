//! A campaign's per-metric statistics (asils.campaign.collect, tools/engine_campaigns.py `summarise`) from the runs' manifests.
//! The mean and the standard deviation are Python's own (`statistics.fmean`, `statistics.stdev`: exactly rounded), ported in
//! pynum; the reliability the runs show is the design's (kpistats `kpi_cp_lower`, S13.2), not a re-derivation.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::pynum::{fmean, stdev};
use serde_json::{Map, Value};
use std::collections::BTreeMap;

fn finite(v: &Value) -> Option<f64> { if v.is_boolean() { None } else { v.as_f64().filter(|x| x.is_finite()) } }

fn metric<'a>(run: &'a Value, id: &str) -> Option<&'a Value> {
    run["metrics"].as_array()?.iter().find(|m| m["id"].as_str() == Some(id))
}

fn truthy(v: &Value) -> bool {
    match v { Value::Null => false, Value::Bool(b) => *b, Value::Number(n) => n.as_f64() != Some(0.0), Value::String(s) => !s.is_empty(),
              Value::Array(a) => !a.is_empty(), Value::Object(o) => !o.is_empty() }
}

/// adcs-campaign-result/1 stats from per-run manifests. `levels` is {metric id: the probability the requirement it is judged
/// against must be met with} and `confidence` the campaign's: a metric with a level above zero also carries the reliability its
/// runs show (the lower bound at that confidence) and whether that meets it; a metric with none carries no claim (A18).
pub fn summarise(runs: &[Value], levels: &BTreeMap<String, Option<f64>>, confidence: Option<f64>) -> Vec<Value> {
    let (mut ids, mut meta): (Vec<String>, BTreeMap<String, &Value>) = (vec![], BTreeMap::new());
    for r in runs {
        for m in r["metrics"].as_array().into_iter().flatten() {
            let id = m["id"].as_str().unwrap_or("").to_string();
            if !meta.contains_key(&id) { ids.push(id.clone()); meta.insert(id, m); }
        }
    }
    let n_failed = runs.iter().filter(|r| truthy(&r["failed"])).count();
    let mut stats = vec![];
    for i in &ids {
        let vals: Vec<Value> = runs.iter().map(|r| metric(r, i).map(|m| m["value"].clone()).unwrap_or(Value::Null)).collect();
        let fin: Vec<(f64, &Value)> = vals.iter().filter_map(|v| finite(v).map(|x| (x, v))).collect();
        let xs: Vec<f64> = fin.iter().map(|p| p.0).collect();
        let m0 = meta[i];
        // a run that failed to fly is a failed run for every judged requirement, never left out
        let judged_metric = !m0["req"].is_null();
        let judged: Vec<i64> = runs.iter().filter_map(|r| {
            let v = metric(r, i).map(|m| m["pass"].clone()).unwrap_or(Value::Null);
            if truthy(&r["failed"]) && judged_metric { Some(0) } else { v.as_i64().or_else(|| v.as_bool().map(i64::from)) }
        }).collect();
        let pick = |better: &dyn Fn(f64, f64) -> bool| fin.iter().skip(1).fold(fin.first().copied(), |acc, p| acc.map(|a| if better(p.0, a.0) { *p } else { a })).map(|p| p.1.clone());
        let mut s = Map::new();
        s.insert("id".into(), i.clone().into());
        s.insert("unit".into(), m0.get("unit").cloned().unwrap_or_else(|| "".into()));
        s.insert("req".into(), m0["req"].clone());
        s.insert("values".into(), Value::Array(vals.clone()));
        s.insert("mean".into(), if xs.is_empty() { Value::Null } else { Value::from(fmean(&xs)) });
        s.insert("std".into(), Value::from(if xs.len() > 1 { stdev(&xs) } else { 0.0 }));
        s.insert("min".into(), pick(&|a, b| a < b).unwrap_or(Value::Null));
        s.insert("max".into(), pick(&|a, b| a > b).unwrap_or(Value::Null));
        s.insert("n_valid".into(), xs.len().into());
        s.insert("n_failed_runs".into(), n_failed.into());
        let sum: i64 = judged.iter().sum();
        s.insert("pass_rate".into(), if judged.is_empty() { Value::Null } else { Value::from(sum as f64 / judged.len() as f64) });
        s.insert("pass".into(), if judged.is_empty() { Value::Null } else { Value::from(judged.iter().all(|v| *v != 0)) });
        let p = levels.get(i).copied().flatten();
        s.insert("level".into(), p.map(Value::from).unwrap_or(Value::Null));
        if let (Some(p), Some(conf)) = (p.filter(|p| *p != 0.0), confidence.filter(|c| *c != 0.0)) {
            if !judged.is_empty() {
                // the design's lower bound of the probability of passing: k successes in n runs at the confidence
                let shown = adcs_sim::gen::kpistats::kpi_cp_lower(judged.len() as i64, sum, conf);
                s.insert("reliability_shown".into(), Value::from(shown));
                s.insert("claim_met".into(), Value::from(shown >= p));
            }
        }
        stats.push(Value::Object(s));
    }
    stats
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn the_statistics_of_two_runs_one_failed() {
        let runs = vec![
            json!({"k": 1, "metrics": [{"id": "a", "value": 1.5, "unit": "deg", "req": 2.0, "pass": 1}]}),
            json!({"k": 2, "metrics": [{"id": "a", "value": 2.5, "unit": "deg", "req": 2.0, "pass": 0}]}),
            json!({"k": 3, "failed": true, "metrics": []}),
        ];
        let st = summarise(&runs, &BTreeMap::from([("a".to_string(), Some(0.9))]), Some(0.95));
        let a = &st[0];
        assert_eq!(a["mean"], 2.0);
        assert_eq!(a["n_valid"], 2);
        assert_eq!(a["pass_rate"], 1.0 / 3.0);
        assert_eq!(a["pass"], false);
        assert_eq!(a["n_failed_runs"], 1);
        assert_eq!(a["claim_met"], false);
    }
}
