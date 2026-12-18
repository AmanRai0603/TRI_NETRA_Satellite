//! S12.13 (Y3; DR-design-003, owner question 22, the default, the developer's proposal, unsigned). The coil's mass comes from the
//! copper bound, not from an invented anchor; the budget carries a growth allowance by maturity (AIAA S-120A, a sized in-house
//! part counted as new design); the electronics, harness and brackets line was refused as "not stated" unless a datasheet gave it; S13.16 replaces that by the owner's 20 % allowance.
//! Expected values are written by hand here (the bound's algebra, the table's percentages), never read from the code under test.
use adcs_design::{mtq, size_all, sizebudget as gb, sizemtq as gm, Demand, Knobs};
use std::collections::BTreeMap;
use std::path::PathBuf;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../matlab_sils") }
fn stated_case() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/data/ais_3u_stated.csv") }

/// The air-core coil's copper bound: wire of length L = N 4a around a square of side a (area A = a^2) carries I with N I A = m;
/// R = rho_e L / S, P = I^2 R, mass = rho_cu S L, so mass = rho_cu rho_e (4a)^2 (m/A)^2 / P. CRC Handbook of Chemistry and Physics:
/// copper 8.96 g/cm^3 and 1.678e-8 ohm m at 20 C (quoted from memory).
fn bound(a: f64, m: f64, p: f64) -> f64 { 8960.0 * 1.678e-8 * (4.0 * a).powi(2) * (m / (a * a)).powi(2) / p }

/// A 3U-class demand whose coil is sized by dumping a stated torque to the dipole `m` (m_dump = 2 tau / (0.5 b_min)).
fn demand_for(m: f64) -> Demand {
    let b_min = 3e-5;
    let mut req = BTreeMap::new();
    req.insert("detumble".to_string(), 284.0);
    Demand { case: "t".into(), tau_dist: m * 0.5 * b_min / 2.0, b_min, b_mean: 4e-5, period_s: 5740.0, h_secular: 0.0, h_detumble: 0.0, box_m: [0.34, 0.10, 0.10], req, ..Default::default() }
}

#[test]
fn the_coil_weighs_at_least_its_copper() {
    // the imaging case's coil: 0.08 A m^2, side 0.09 m (0.9 of the 3U's 0.10 m), 0.054 W: about 36 g, not the 5.3 g of the anchor
    let (p, _) = mtq(&demand_for(0.08), &Knobs::default());
    let n = &p["nominal"];
    let (m, pw, mass) = (n["dipole_max_Am2"].as_f64().unwrap(), n["power_at_max_W"].as_f64().unwrap(), n["mass_kg"].as_f64().unwrap());
    assert!((m - 0.08).abs() < 1e-12, "{m}");
    assert!((pw - 0.0533).abs() < 1e-3, "{pw}");
    let want = bound(0.09, m, pw);
    assert!((mass / want - 1.0).abs() < 1e-9, "{mass} against the bound {want}");
    assert!(mass > 0.035 && mass < 0.037, "about 36 g: {mass}");
    assert!(mass > 5.3e-3 * 6.0, "the invented anchor gave 5.3 g");
    // and the dipole's linear in the bound at any size (the power is linear in the dipole, the bound's mass m^2 / P)
    for m0 in [0.05, 0.2, 1.0] {
        let (p, q) = mtq(&demand_for(m0), &Knobs::default());
        for c in [&p, &q] {
            let n = &c["nominal"];
            let (m, pw, mass) = (n["dipole_max_Am2"].as_f64().unwrap(), n["power_at_max_W"].as_f64().unwrap(), n["mass_kg"].as_f64().unwrap());
            assert!((mass / bound(0.09, m, pw) - 1.0).abs() < 1e-9, "{m}: {mass}");
        }
    }
}

#[test]
fn the_coil_side_is_nine_tenths_of_the_boxs_shortest_side() {
    assert!((gm::mtq_coil_side([0.34, 0.10, 0.10]) - 0.09).abs() < 1e-15);
    assert!((gm::mtq_coil_side([0.30, 0.20, 0.25]) - 0.18).abs() < 1e-15);
    // the copper's constants are named values of the design
    assert_eq!((gm::mtq_copper_density(), gm::mtq_copper_resistivity()), (8960.0, 1.678e-8));
    // a bigger side is a lighter coil at the same dipole and power (the bound goes as a^2 (m/a^2)^2 = m^2 / a^2)
    let w = |a: f64| gm::mtq_coil(0.08, a).5;
    assert!((w(0.09) / w(0.18) - 4.0).abs() < 1e-9);
}

#[test]
fn the_growth_allowance_is_the_tables_by_maturity() {
    // AIAA S-120A-2015 mass growth allowance, from memory, for the owner to check: new design 30 %, existing off-the-shelf 5 %
    assert_eq!(gb::budget_growth_allowance(gb::MATURITY_NEW_DESIGN), 0.30);
    assert_eq!(gb::budget_growth_allowance(gb::MATURITY_EXISTING), 0.05);
    // the allowance is on the dry mass: a propellant is not grown
    assert!((gb::budget_growth(1.0, f64::NAN, gb::MATURITY_NEW_DESIGN) - 0.30).abs() < 1e-15);
    assert!((gb::budget_growth(1.0, 0.4, gb::MATURITY_NEW_DESIGN) - 0.18).abs() < 1e-15);
    assert!((gb::budget_growth(0.115, f64::NAN, gb::MATURITY_EXISTING) - 0.00575).abs() < 1e-15);
}

#[test]
fn the_electronics_line_is_a_datasheets_else_the_owners_20_percent_of_the_lines_mass() {
    // S13.16 (stated by the owner in session, 7 Dec 2026): the electronics, harness and brackets of a family are 20 % of the summed
    // parts' mass (cbe) of the family; a part's datasheet value, where it states one, still wins
    assert_eq!(gb::budget_electronics_fraction(), 0.20);
    assert!((gb::budget_electronics(3.0, 0.01, 0.9) - 0.03).abs() < 1e-15, "a stated datasheet value wins");
    assert!((gb::budget_electronics(3.0, f64::NAN, 0.9) - 0.18).abs() < 1e-15, "else 20 % of the line's mass");
    assert_eq!(gb::budget_electronics(1.0, f64::NAN, 0.0), 0.0);
    let (mut g, mut e) = (vec![0.1, 0.2], vec![0.01, 0.18]);
    let (growth, elec) = gb::budget_growth_total(&mut g, &mut e, 2);
    assert!((growth - 0.3).abs() < 1e-15);
    assert!((elec - 0.19).abs() < 1e-15);
    // gb_0: the parts, their growth, and the electronics
    assert!((gb::budget_mass(1.0, 0.2, 0.2) - 1.4).abs() < 1e-15);
    assert!((gb::budget_mass(1.0, 0.2, 0.05) - 1.25).abs() < 1e-15);
}

fn part(root: &PathBuf, sizing: &serde_json::Value, pn: &str) -> serde_json::Value {
    for p in sizing["parts"].as_object().unwrap().values() { if p["part_number"] == pn { return p.clone(); } }
    let f = root.join("data/parts").join(format!("{pn}.json"));
    serde_json::from_str(&std::fs::read_to_string(&f).unwrap_or_else(|e| panic!("{pn}: {e}"))).unwrap()
}

#[test]
fn every_family_budget_carries_its_growth_and_the_owners_electronics_allowance() {
    let out = std::env::temp_dir().join(format!("adcs-s1213-{}", std::process::id()));
    let z = size_all(&root(), &stated_case(), &Knobs::default(), &out).unwrap();
    let _ = std::fs::remove_dir_all(&out);
    let table = |made: &str| match made { "in-house" => 0.30, "bought" => 0.05, o => panic!("made {o}") };
    for (id, f) in z["families"].as_object().unwrap() {
        let (mut cbe, mut grow) = (0.0, 0.0);
        for it in f["items"].as_array().unwrap() {
            let pt = part(&root(), &z, it["part"].as_str().unwrap());
            let nm = &pt["nominal"];
            let (n, m) = (it["n"].as_f64().unwrap(), nm["mass_kg"].as_f64().unwrap_or(0.0));
            let prop = nm["propellant_kg"].as_f64().unwrap_or(0.0);
            let want = n * (m - prop) * table(pt["made"].as_str().unwrap());
            let got = it["growth_kg"].as_f64().unwrap();
            assert!((got - want).abs() < 1e-12, "{id} {}: growth {got} against {want}", it["slot"]);
            cbe += it["mass_kg"].as_f64().unwrap(); grow += got;
        }
        assert!(grow > 0.0, "{id}: a growth allowance above 0");
        assert!((f["mass_cbe_kg"].as_f64().unwrap() - cbe).abs() < 1e-12, "{id}");
        assert!((f["growth_kg"].as_f64().unwrap() - grow).abs() < 1e-12, "{id}");
        // no datasheet of the catalogue states the electronics, harness and brackets: the owner's 20 % of the family's summed parts' mass
        // (stated in session, 7 Dec 2026), and the budget says it is the owner's allowance
        let elec = f["electronics_harness_kg"].as_f64().unwrap();
        assert!((elec - 0.20 * cbe).abs() < 1e-12, "{id}: {elec} against 20 % of {cbe}");
        assert!(f["electronics_harness"].as_str().unwrap().starts_with("the owner's allowance"), "{id}: {}", f["electronics_harness"]);
        assert!((f["mass_kg"].as_f64().unwrap() - (cbe + grow + elec)).abs() < 1e-12, "{id}: gb_0 is the parts, their growth and the allowance");
    }
}

#[test]
fn the_imaging_case_budget_closes_with_the_owners_allowance_and_is_held_to_its_mass_ceiling() {
    // ais_img_3u with the lines the sizing needs stated (tests/data/ais_img_3u_stated.csv): the 1.85 kg ceiling is req.mass. It read
    // "feasible" at 1.794 kg on a coil of 5.3 g, no growth and no electronics: now the coil is its copper, the parts carry their growth,
    // and the electronics line is the owner's 20 % allowance (S13.16), so the budget closes: stated, and held to the ceiling
    let case = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/data/ais_img_3u_stated.csv");
    let out = std::env::temp_dir().join(format!("adcs-s1213-img-{}", std::process::id()));
    let z = size_all(&root(), &case, &Knobs::default(), &out).unwrap();
    let _ = std::fs::remove_dir_all(&out);
    assert_eq!(z["demand"]["req"]["mass"].as_f64(), Some(1.85));
    let coil = z["parts"]["mtq"]["nominal"]["mass_kg"].as_f64().unwrap();
    assert!(coil > 0.03, "the coil is at least its copper, not the anchor's few grams: {coil}");
    for (id, f) in z["families"].as_object().unwrap() {
        let (cbe, grow, mass) = (f["mass_cbe_kg"].as_f64().unwrap(), f["growth_kg"].as_f64().unwrap(), f["mass_kg"].as_f64().unwrap());
        eprintln!("{id}: parts {cbe:.4} kg, growth {grow:.4} kg, gb_0 {mass:.4} kg of 1.85 (electronics {})", f["electronics_harness_kg"]);
        assert!(grow > 0.05 * cbe * 0.99 && mass > cbe, "{id}");
        let elec = f["electronics_harness_kg"].as_f64().expect("stated by the owner's allowance, so the budget closes");
        assert!((elec - 0.20 * cbe).abs() < 1e-12, "{id}");
        assert!((mass - (cbe + grow + elec)).abs() < 1e-12, "{id}");
    }
}
