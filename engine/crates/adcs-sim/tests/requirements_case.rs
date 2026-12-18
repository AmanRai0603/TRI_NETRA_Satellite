//! S12.12 (Y14, Y15; DR-design-004, DR-gdn-002, owner questions 18, 19 and 24, the developer's proposals, unsigned). A requirement value
//! from the developer's UNCONFIRMED reference is a `proposal.<key>` row of the case: not a stated value (`get` reads it as blank, so no
//! sizing takes it), but the value a run is flown with and judged against, marked unconfirmed (`flown`). A scenario that reads a case
//! line that is neither stated nor proposed is refused by name.
use adcs_sim::case::Case;
use adcs_sim::config::Config;
use std::path::PathBuf;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils") }

/// The shipped ais_3u with its rows for `keys` removed and `rows` appended.
fn case_text(drop: &[&str], rows: &[&str]) -> String {
    let t = std::fs::read_to_string(root().join("cases/ais_3u.csv")).unwrap();
    let mut out: Vec<String> = t.lines().filter(|l| !drop.iter().any(|k| { let key = l.split(',').nth(1).unwrap_or(""); key == *k || key == format!("proposal.{k}") })).map(String::from).collect();
    out.extend(rows.iter().map(|r| r.to_string()));
    out.join("\n") + "\n"
}

fn file(name: &str, text: &str) -> PathBuf {
    let p = std::env::temp_dir().join(format!("adcs-s1212-case-{}-{name}.csv", std::process::id()));
    std::fs::write(&p, text).unwrap();
    p
}

#[test]
fn a_proposal_is_not_stated_but_is_flown_marked_unconfirmed() {
    let p = file("a", &case_text(&["mission.w0"], &["mission,mission.w0,Tip-off,DegreePerSecond,,,,,not stated", "proposal,proposal.mission.w0,Tip-off proposed,DegreePerSecond,10.0,0,30,,the developer's"]));
    let c = Case::read(&p).unwrap();
    assert!(c.get("mission.w0").is_nan(), "a proposal is not a stated value: the sizing reads it as blank");
    assert_eq!(c.flown("mission.w0"), Some((10.0, true)));
    assert_eq!(c.flown("orbit.alt"), Some((550.0, false)), "a stated value is flown as stated, not marked");
    assert_eq!(c.flown("req.nothing_here"), None);
}

#[test]
fn a_stated_value_wins_over_its_proposal() {
    let p = file("b", &case_text(&["mission.w0"], &["mission,mission.w0,Tip-off,DegreePerSecond,12.0,,,,stated", "proposal,proposal.mission.w0,Tip-off proposed,DegreePerSecond,10.0,0,30,,the developer's"]));
    assert_eq!(Case::read(&p).unwrap().flown("mission.w0"), Some((12.0, false)));
}

#[test]
fn a_scenario_reading_a_line_the_case_neither_states_nor_proposes_is_refused_by_name() {
    let p = file("c", &case_text(&["mission.w0"], &["mission,mission.w0,Tip-off,DegreePerSecond,,,,,not stated"]));
    let e = Config::build(&root(), "detumble_ais", &p, 1, &[]).err().expect("refused");
    assert!(e.message().contains("mission.w0"), "{}", e.message());
}

#[test]
fn a_scenario_reading_a_proposed_line_is_built() {
    let p = file("d", &case_text(&["mission.w0"], &["mission,mission.w0,Tip-off,DegreePerSecond,,,,,not stated", "proposal,proposal.mission.w0,Tip-off proposed,DegreePerSecond,10.0,0,30,,the developer's"]));
    Config::build(&root(), "detumble_ais", &p, 1, &[]).unwrap();
}

#[test]
fn a_metric_is_judged_against_the_proposal_and_says_so() {
    let p = file("e", &case_text(&["req.ake"], &["req,req.ake,AKE,Degree,,,,,not stated", "proposal,proposal.req.ake,AKE proposed,Degree,5.0,,,,the developer's"]));
    let c = Case::read(&p).unwrap();
    assert_eq!(adcs_sim::metrics::requirement(&c, "req.ake"), (5.0, true));
    assert_eq!(adcs_sim::metrics::requirement(&c, "req.ape"), (10.0, false));
    assert!(adcs_sim::metrics::requirement(&c, "req.rpe").0.is_nan(), "blank and not proposed: no requirement, nothing judged");
}
