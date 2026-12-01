//! env_de440 against an outside referent (S12.14, V1; docs/references.toml row env_de440): jplephem 2.24 (PyPI), an independent
//! reader and evaluator of JPL SPK kernels, on the DE440 kernel the repository ships. The values are in tests/data/de440_reference.txt
//! (made by tests/data/de440_reference_make.py, which names the package and what it does and does not check). The kernel's numbers are
//! JPL's: this holds the engine's SPK reader, its Chebyshev evaluation and its design slice (1 Dec 2026 to 1 Feb 2028 TDB) to an
//! independent reader of the same file, not DE440 to the sky.
use adcs_pop::ephem::Ephem;

const REF: &str = include_str!("../../../../tests/data/de440_reference.txt");

struct Row {
    jd: f64,
    center: i32,
    target: i32,
    p: [f64; 3],
    v: [f64; 3],
}

fn rows() -> Vec<Row> {
    REF.lines()
        .filter(|l| !l.starts_with('#') && !l.trim().is_empty())
        .map(|l| {
            let t: Vec<&str> = l.split_whitespace().collect();
            let f = |i: usize| t[i].parse::<f64>().unwrap();
            Row { jd: f(0), center: t[1].parse().unwrap(), target: t[2].parse().unwrap(), p: [f(3), f(4), f(5)], v: [f(6), f(7), f(8)] }
        })
        .collect()
}

fn worst(got: [f64; 3], want: [f64; 3]) -> f64 {
    (0..3).map(|i| (got[i] - want[i]).abs()).fold(0.0, f64::max)
}

#[test]
fn the_kernel_segments_equal_an_independent_reader_of_the_same_file() {
    let e = Ephem::open_default().expect("de440s.bsp");
    let (mut wp, mut wv, mut n) = (0.0f64, 0.0f64, 0);
    for r in rows().iter().filter(|r| r.center >= 0) {
        let (p, v) = e.state(r.center, r.target, r.jd).expect("segment");
        wp = wp.max(worst(p, r.p));
        wv = wv.max(worst(v, r.v));
        n += 1;
    }
    assert!(n >= 40, "{n} rows");
    // the same Chebyshev records through two readers; what remains is the time argument: a Julian date is a double of ulp 4.7e-10 d (40 us),
    // and the two readers turn it into seconds past J2000 in different orders (an ulp of 1.2e-7 s at 30 km/s is 4 mm; 1.1e-5 km measured, 2e-12 km/s)
    assert!(wp < 1e-4, "position worst {wp:e} km");
    assert!(wv < 1e-10, "velocity worst {wv:e} km/s");
}

#[test]
fn the_geocentric_sun_and_moon_inside_and_outside_the_design_slice() {
    let e = Ephem::open_default().expect("de440s.bsp");
    let (mut wp, mut wv, mut n, mut inside) = (0.0f64, 0.0f64, 0, 0);
    for r in rows().iter().filter(|r| r.center == -1) {
        let (p, v) = if r.target == 10 { e.sun(r.jd) } else { e.moon(r.jd) };
        let k = |a: [f64; 3]| [a[0] / 1000.0, a[1] / 1000.0, a[2] / 1000.0]; // m, m/s -> km, km/s
        wp = wp.max(worst(k(p), r.p));
        wv = wv.max(worst(k(v), r.v));
        n += 1;
        if Ephem::in_design(r.jd) { inside += 1; }
    }
    assert!(n >= 20 && inside >= 6, "{n} rows, {inside} inside the slice");
    assert!(wp < 1e-4, "position worst {wp:e} km");
    assert!(wv < 1e-10, "velocity worst {wv:e} km/s");
}
