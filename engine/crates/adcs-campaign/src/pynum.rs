//! Python's own arithmetic, ported so a campaign's numbers are the Python campaign's bit for bit: the Mersenne Twister
//! behind `random.Random` (seeding by `init_by_array`, `random()`, `gauss()`), `sum()` of floats (compensated since 3.12),
//! `math.fsum`, `statistics.fmean` and `statistics.stdev` (exact, correctly rounded), and `repr(float)`.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

/// `random.Random(seed)`: MT19937 seeded as CPython seeds it (the seed's 32-bit words, least first, `init_by_array`).
pub struct Rng { mt: [u32; 624], idx: usize, gauss_next: Option<f64> }

const TWOPI: f64 = 6.283185307179586;

impl Rng {
    pub fn new(seed: u64) -> Rng {
        let mut key = vec![seed as u32];
        if seed >> 32 != 0 { key.push((seed >> 32) as u32); }
        let mut mt = [0u32; 624];
        mt[0] = 19650218;
        for i in 1..624 { mt[i] = 1812433253u32.wrapping_mul(mt[i - 1] ^ (mt[i - 1] >> 30)).wrapping_add(i as u32); }
        let (mut i, mut j) = (1usize, 0usize);
        for _ in 0..624.max(key.len()) {
            mt[i] = (mt[i] ^ (mt[i - 1] ^ (mt[i - 1] >> 30)).wrapping_mul(1664525)).wrapping_add(key[j]).wrapping_add(j as u32);
            i += 1; j += 1;
            if i >= 624 { mt[0] = mt[623]; i = 1; }
            if j >= key.len() { j = 0; }
        }
        for _ in 0..623 {
            mt[i] = (mt[i] ^ (mt[i - 1] ^ (mt[i - 1] >> 30)).wrapping_mul(1566083941)).wrapping_sub(i as u32);
            i += 1;
            if i >= 624 { mt[0] = mt[623]; i = 1; }
        }
        mt[0] = 0x80000000;
        Rng { mt, idx: 624, gauss_next: None }
    }
    fn genrand(&mut self) -> u32 {
        if self.idx >= 624 {
            for k in 0..624 {
                let y = (self.mt[k] & 0x80000000) | (self.mt[(k + 1) % 624] & 0x7fffffff);
                let mut v = self.mt[(k + 397) % 624] ^ (y >> 1);
                if y & 1 != 0 { v ^= 0x9908b0df; }
                self.mt[k] = v;
            }
            self.idx = 0;
        }
        let mut y = self.mt[self.idx];
        self.idx += 1;
        y ^= y >> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >> 18;
        y
    }
    /// `random()`: a double in [0, 1) from 53 bits.
    pub fn random(&mut self) -> f64 {
        let (a, b) = ((self.genrand() >> 5) as f64, (self.genrand() >> 6) as f64);
        (a * 67108864.0 + b) * (1.0 / 9007199254740992.0)
    }
    /// `gauss(0, 1)`: the pair's second value is kept for the next call, as the Python's is.
    pub fn gauss(&mut self) -> f64 {
        let z = match self.gauss_next.take() {
            Some(z) => z,
            None => {
                let x2pi = self.random() * TWOPI;
                let g2rad = (-2.0 * (1.0 - self.random()).ln()).sqrt();
                self.gauss_next = Some(x2pi.sin() * g2rad);
                x2pi.cos() * g2rad
            }
        };
        0.0 + z * 1.0
    }
}

/// `sum()` of floats as CPython 3.12 and later add them (Neumaier's compensation, kept in `c`).
pub fn py_sum(xs: impl IntoIterator<Item = f64>) -> f64 {
    let (mut f, mut c) = (0.0f64, 0.0f64);
    for x in xs {
        let t = f + x;
        if f.abs() >= x.abs() { c += (f - t) + x; } else { c += (x - t) + f; }
        f = t;
    }
    if c != 0.0 && c.is_finite() { f += c; }
    f
}

/// `math.fsum`: the sum of finite floats, exactly rounded (Shewchuk's partials, CPython's final rounding).
pub fn fsum(xs: &[f64]) -> f64 {
    let mut p: Vec<f64> = vec![];
    for &x0 in xs {
        let mut x = x0;
        let mut i = 0;
        for j in 0..p.len() {
            let mut y = p[j];
            if x.abs() < y.abs() { std::mem::swap(&mut x, &mut y); }
            let hi = x + y;
            let lo = y - (hi - x);
            if lo != 0.0 { p[i] = lo; i += 1; }
            x = hi;
        }
        p.truncate(i);
        if x != 0.0 { p.push(x); }
    }
    let mut n = p.len();
    let mut hi = 0.0;
    if n > 0 {
        n -= 1;
        hi = p[n];
        let mut lo = 0.0;
        while n > 0 {
            let x = hi;
            n -= 1;
            let y = p[n];
            hi = x + y;
            lo = y - (hi - x);
            if lo != 0.0 { break; }
        }
        if n > 0 && ((lo < 0.0 && p[n - 1] < 0.0) || (lo > 0.0 && p[n - 1] > 0.0)) {
            let y = lo * 2.0;
            let x = hi + y;
            if y == x - hi { hi = x; }
        }
    }
    hi
}

/// `statistics.fmean`.
pub fn fmean(xs: &[f64]) -> f64 { fsum(xs) / xs.len() as f64 }

// ---- exact integers, enough for statistics.stdev ----
#[derive(Clone, Debug, PartialEq, Eq)]
struct U(Vec<u32>);        // little-endian limbs, no leading zero limb

impl U {
    fn zero() -> U { U(vec![]) }
    fn from_u128(mut x: u128) -> U { let mut v = vec![]; while x != 0 { v.push(x as u32); x >>= 32; } U(v) }
    fn is_zero(&self) -> bool { self.0.is_empty() }
    fn bits(&self) -> usize { match self.0.last() { None => 0, Some(t) => self.0.len() * 32 - t.leading_zeros() as usize } }
    fn trim(mut self) -> U { while self.0.last() == Some(&0) { self.0.pop(); } self }
    fn shl(&self, n: usize) -> U {
        if self.is_zero() { return U::zero(); }
        let (w, b) = (n / 32, n % 32);
        let mut v = vec![0u32; w];
        let mut carry = 0u32;
        for &l in &self.0 {
            v.push(if b == 0 { l } else { (l << b) | carry });
            carry = if b == 0 { 0 } else { l >> (32 - b) };
        }
        if carry != 0 { v.push(carry); }
        U(v)
    }
    fn add(&self, o: &U) -> U {
        let mut v = vec![];
        let mut c = 0u64;
        for i in 0..self.0.len().max(o.0.len()) {
            let s = *self.0.get(i).unwrap_or(&0) as u64 + *o.0.get(i).unwrap_or(&0) as u64 + c;
            v.push(s as u32);
            c = s >> 32;
        }
        if c != 0 { v.push(c as u32); }
        U(v)
    }
    fn cmp(&self, o: &U) -> std::cmp::Ordering {
        self.0.len().cmp(&o.0.len()).then_with(|| self.0.iter().rev().cmp(o.0.iter().rev()))
    }
    /// self - o, with self >= o
    fn sub(&self, o: &U) -> U {
        let mut v = vec![];
        let mut b = 0i64;
        for i in 0..self.0.len() {
            let mut d = self.0[i] as i64 - *o.0.get(i).unwrap_or(&0) as i64 - b;
            if d < 0 { d += 1 << 32; b = 1; } else { b = 0; }
            v.push(d as u32);
        }
        U(v).trim()
    }
    fn mul(&self, o: &U) -> U {
        if self.is_zero() || o.is_zero() { return U::zero(); }
        let mut v = vec![0u32; self.0.len() + o.0.len()];
        for (i, &a) in self.0.iter().enumerate() {
            let mut c = 0u64;
            for (j, &b) in o.0.iter().enumerate() {
                let t = a as u64 * b as u64 + v[i + j] as u64 + c;
                v[i + j] = t as u32;
                c = t >> 32;
            }
            v[i + o.0.len()] = c as u32;
        }
        U(v).trim()
    }
    /// floor(self / d), which must have at most 127 bits
    fn div_u128(&self, d: &U) -> u128 {
        let (mut r, mut q) = (self.clone(), 0u128);
        let top = self.bits().saturating_sub(d.bits()) + 1;
        assert!(top <= 127, "the quotient is wider than 127 bits");
        for i in (0..top).rev() {
            let s = d.shl(i);
            if r.cmp(&s) != std::cmp::Ordering::Less { r = r.sub(&s); q |= 1u128 << i; }
        }
        q
    }
}

fn isqrt_u128(n: u128) -> u128 {
    if n == 0 { return 0; }
    let (mut x, mut bit) = (0u128, 1u128 << ((127 - n.leading_zeros()) & !1));
    let mut r = n;
    while bit != 0 {
        if r >= x + bit { r -= x + bit; x = (x >> 1) + bit; } else { x >>= 1; }
        bit >>= 2;
    }
    x
}

/// A finite double as (negative, mantissa, exponent): |x| = mantissa * 2^exponent.
fn parts(x: f64) -> (bool, u64, i32) {
    let b = x.to_bits();
    let (neg, e, m) = (b >> 63 != 0, ((b >> 52) & 0x7ff) as i32, b & ((1u64 << 52) - 1));
    if e == 0 { (neg, m, -1074) } else { (neg, m | (1u64 << 52), e - 1075) }
}

/// `statistics.stdev` of at least two finite floats: the exact sample variance's square root, correctly rounded.
pub fn stdev(xs: &[f64]) -> f64 {
    let n = xs.len();
    assert!(n >= 2);
    let ps: Vec<_> = xs.iter().map(|&x| parts(x)).collect();
    let e0 = ps.iter().map(|p| p.2).min().unwrap().min(0);
    let (mut pos, mut neg, mut sxx) = (U::zero(), U::zero(), U::zero());
    for &(ng, m, e) in &ps {
        let v = U::from_u128(m as u128).shl((e - e0) as usize);
        sxx = sxx.add(&v.mul(&v));
        if ng { neg = neg.add(&v); } else { pos = pos.add(&v); }
    }
    let sx = if pos.cmp(&neg) != std::cmp::Ordering::Less { pos.sub(&neg) } else { neg.sub(&pos) };
    let nn = U::from_u128(n as u128);
    // the variance is P / (n (n - 1) 4^s) with s = -e0 and P = n sum(N^2) - (sum N)^2, every value x = N 2^e0
    let p = nn.mul(&sxx).sub(&sx.mul(&sx));
    if p.is_zero() { return 0.0; }
    let q = U::from_u128(n as u128 * (n as u128 - 1));
    // sqrt(p/q) to 61 bits: a = isqrt(floor(p 4^k / q)), rounded to odd (the sticky bit), then scaled by 2^-k 2^e0
    let k = (122 - (p.bits() as i64 - q.bits() as i64)).div_euclid(2);
    let (num, den) = if k >= 0 { (p.shl(2 * k as usize), q.clone()) } else { (p.clone(), q.shl(2 * (-k) as usize)) };
    let a = isqrt_u128(num.div_u128(&den));
    let exact = U::from_u128(a * a).mul(&den) == num;
    let odd = a | (!exact) as u128;
    let mut r = odd as f64;
    let mut sh = -k + e0 as i64;
    while sh != 0 {
        let s = sh.clamp(-1000, 1000);
        r *= 2f64.powi(s as i32);
        sh -= s;
    }
    r
}

/// `repr(float)` as Python writes it (and `json.dumps` after it).
pub fn py_repr(x: f64) -> String {
    if x.is_nan() { return "NaN".into(); }
    if x.is_infinite() { return if x > 0.0 { "Infinity".into() } else { "-Infinity".into() }; }
    let s = format!("{:e}", x.abs());
    let (m, e) = s.split_once('e').unwrap();
    let e: i32 = e.parse().unwrap();
    let digits: String = m.chars().filter(|c| *c != '.').collect();
    let decpt = e + 1;
    let sign = if x.is_sign_negative() { "-" } else { "" };
    let body = if decpt > 16 || decpt < -3 {
        let frac = if digits.len() > 1 { format!(".{}", &digits[1..]) } else { String::new() };
        format!("{}{}e{}{:02}", &digits[..1], frac, if e < 0 { '-' } else { '+' }, e.abs())
    } else if decpt <= 0 {
        format!("0.{}{}", "0".repeat((-decpt) as usize), digits)
    } else if decpt as usize >= digits.len() {
        format!("{}{}.0", digits, "0".repeat(decpt as usize - digits.len()))
    } else {
        format!("{}.{}", &digits[..decpt as usize], &digits[decpt as usize..])
    };
    format!("{sign}{body}")
}

#[cfg(test)]
mod tests {
    use super::*;
    // fixtures written by CPython 3.13 (random.Random, sum, statistics, repr)
    #[test]
    fn the_generator_is_pythons() {
        let mut r = Rng::new(20260927 + 7919 * 3);
        assert_eq!([r.random(), r.random(), r.random()], [0.3747431617311302, 0.13379375519740566, 0.9680906640750564]);
        let g: Vec<f64> = (0..5).map(|_| r.gauss()).collect();
        assert_eq!(g, [0.7567404531767135, 0.766721522729517, -0.2019995767448352, 0.06185885781894118, 0.31425208283956985]);
        assert_eq!(Rng::new(0).random(), 0.8444218515250481);
        assert_eq!(Rng::new((1u64 << 40) + 5).random(), 0.5043802970418443);
    }
    #[test]
    fn sum_is_compensated_and_fsum_is_exact() {
        assert_eq!(py_sum([0.1, 0.2, 0.3]), 0.6);
        assert_eq!(fsum(&[0.1, 0.2, 0.3]), 0.6);
        assert_eq!(fsum(&[1e100, 1.0, -1e100]), 1.0);
        assert_eq!(fsum(&[0.1; 10]), 1.0);
    }
    #[test]
    fn stdev_is_the_exact_one() {
        assert_eq!(stdev(&[1.5, 2.5, 2.5, 2.75, 3.25, 4.75]), 1.0810874155219827);
        assert_eq!(stdev(&[1.0, 1.0]), 0.0);
        assert_eq!(stdev(&[0.1, 0.2, 0.3, 0.7]), 0.26299556396765833);
        assert_eq!(stdev(&[-1e-300, 3e-300, 1e-300]), 2e-300);
    }
    #[test]
    fn repr_is_pythons() {
        for (x, s) in [(1e-5, "1e-05"), (1e16, "1e+16"), (1.2345678901234568e17, "1.2345678901234568e+17"), (1.5e-7, "1.5e-07"),
                       (0.0001, "0.0001"), (-0.0, "-0.0"), (1e22, "1e+22"), (5e-324, "5e-324"), (560.0, "560.0"), (123456789.0, "123456789.0"),
                       (0.1, "0.1"), (-2.5, "-2.5"), (1e15, "1000000000000000.0")] {
            assert_eq!(py_repr(x), s);
        }
    }
}
