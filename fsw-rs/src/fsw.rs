//! The reference flight software over the Hal trait, the shell; twin of fsw/src/adcs_fsw.c.
//! Tick order: fsw/pseudocode/08_mode_manager.md, one branch per controller state as
//! asils.fsw.step (MATLAB) and adcs_fsw.c (C). The shell owns the tick, the state and the HAL;
//! guidance is guid.rs, the mode manager modes.rs, FDIR fdir.rs.
use crate::alg::{clocktime, navorbit};
use crate::alg::steplaws::{self as laws, CtlParams, CtlState};
use crate::alloc::{self, A38};
use crate::ctl::{self, Gains};
use crate::guid::{self, Guid};
use crate::drv::{self, Drv, Meas};
use crate::env;
use crate::est::{self, Mekf};
use crate::hal::Hal;
use crate::m::*;
use crate::math::*;
use crate::params::{Mode, Params, MAX_COUPLES as NC, MAX_GIMBALS as NG, MAX_ROTORS as NR, MODE_NONE};

#[path = "modes.rs"]
mod modes;
#[path = "fdir.rs"]
mod fdir;
use modes::feasible;

/// bang-bang B-dot boundary layer: proportional gain inside it = BDOT_BL_GAIN x the B-dot gain
const BDOT_BL_GAIN: f64 = 4.0;

pub const ABI_VERSION: u32 = 1;
/// The build id: the crate's version, the parameter blob's format, and the algorithms' identity (tools/flight_build.py).
pub const BUILD_ID: &str = concat!("trinetra-fsw-rs/", env!("CARGO_PKG_VERSION"), " (adcs-fswcfg/1) alg ", adcs_alg_id!());
const MODE_COUNT: u8 = 11;

#[derive(Debug, PartialEq, Eq)]
pub enum InitError { Abi, Config, Invalid(&'static str), Infeasible(u8) }

/// What adcs_fsw_peek reports (floats, quaternion scalar first).
#[derive(Clone, Copy, Debug, Default, PartialEq)]
#[repr(C)]
pub struct State {
    pub t_ns: u64, pub q_est: [f32; 4], pub w_est: [f32; 3], pub b_est: [f32; 3], pub h_int: [f32; 3],
    pub m_cmd: [f32; 3], pub u_cmd: [f32; 8], pub mode: u16, pub faults: u16,
}

#[derive(Clone, Copy, Default)]
pub struct Fsw {
    pub p: Params,
    ready: bool,
    start_ns: u64,
    // the onboard clock (clocktime, DR-fsw-001): the time since the blob's date in ns, the previous reading, the tick and the forward
    // bound in ns, and the counts of steps held (back), refused (beyond the bound) and of GNSS dates adopted
    clk_ns: i64, dt_ns: i64, max_ns: i64, last_ns: u64, have_clk: bool, clk_held: u32, clk_refused: u32, clk_adopted: u32,
    t: f64, jd: f64,
    // the rate groups: one integer tick counter each (docs/CHANGING.md, DR-ctl-001); the group lengths and the coil-cycle marks in
    // ticks, worked out once at init from the periods; the ticks of the latest runs, -1: not yet
    tick: u64, n_mtq: u64, meas_i: u64, meas_c: u64, n_rcs: u64, n_rw: u64, n_bref: u64, k_bref: i64, k_es: i64, k_ctrl: i64,
    mode: u8,
    t_mode: f64, hold: f64,
    z: Meas,
    drv: Drv,
    clean: bool,
    // sensor health: seconds since the last good sample, the last good field
    mag_age: f64, gyro_age: f64, mag_seen: bool, b_good: V3,
    // the gyro chain (DR-fdir-002, DR-gdn-003): the last sample, the ticks it has stayed the same, quiet (stale); the B-dot rate estimate of the coil cycle
    w_prev: V3, gyro_same: i64, gyro_quiet: bool, wbd: Option<f64>,
    q_prev: Option<Q>,       // the filter's attitude of the last tick: with a quiet gyro its change is the controllers' rate
    have_r: bool, r: V3, v: V3,
    k: Mekf, ad_ok: bool, t_st: f64, mag_done: bool, n_rej: f64, gh_jd: f64,
    // F4/G1 (S11.6): star-tracker readings refused as implausible (a frame of valid head whose quaternion is not unit); the filter's re-starts after one sensor
    // was rejected mekf_rej_max times in a row; the ticks each vector sensor (Sun, field, Earth) has been rejected in a row
    st_refused: u32, reinits: u32, rej: [f64; 4],
    es_n: V3,
    w_est: V3,
    gh: Option<[f64; 195]>, bref: Option<V3>,
    bsum: V3, bsum_raw: V3, bn: u32,
    b1: Option<V3>, b1raw: Option<V3>,
    m_hold: V3, b_dump: V3,
    sigma: f64, sz_sum: f64, sz_n: u32, sz_t0: f64,
    s_prop: Option<V3>, acq_hold: f64,
    ho: bool, ho_t: f64,
    gd: Guid, g_rw: Gains, g_mtq: Gains,
    q_ref: Q, w_ref: V3, tau_req: V3, i_q: V3, capturing: bool,
    h_prev: Option<[f64; NR]>, cmd_r_prev: [f64; NR], rot_failed: [bool; NR], fd_count: [f64; NR],
    fw_e: [f64; NR], fw_h0: [f64; NR], fw_t0: f64, fw_last: f64, fw_on: bool, fw_bad: [u32; NR],   // windowed rotor FDIR
    h_t_rot: [f64; NR], h_t: V3, cap: V3, hcap: V3, dump_hi: f64, dump_lo: f64,
    has_rcs_dump: bool, rcs_dumping: bool, rcs_left: Option<[f64; NC]>,
    sched_i: usize,
    out_m: V3, out_r: [f64; NR], out_g: [f64; NG], out_duty: [f64; NC],
    faults: u16,
}

#[allow(clippy::too_many_arguments)]
fn gains(law: u8, kp: &V3, kd: &V3, ki: &V3, klqr: &M3, lambda: f64, phi: f64, gs: &V3, err_max: f64, int_max: f64) -> Gains {
    Gains { law, kp: *kp, kd: *kd, ki: *ki, klqr: *klqr, lambda, phi, gs: *gs, err_max, int_max }
}

const DETUMBLE: u8 = Mode::Detumble as u8;
const NADIR_MTQ: u8 = Mode::NadirMtq as u8;
const NADIR_FINE: u8 = Mode::NadirFine as u8;
const TARGET_FINE: u8 = Mode::TargetFine as u8;
const SLEW_FINE: u8 = Mode::SlewFine as u8;
const SPINUP: u8 = Mode::Spinup as u8;
const SUN_SPIN: u8 = Mode::SunSpin as u8;
const DETUMBLE_RCS: u8 = Mode::DetumbleRcs as u8;
const SUN_ACQ_ROTOR: u8 = Mode::SunAcqRotor as u8;
const SUN_MTQ: u8 = Mode::SunMtq as u8;
const SUN_FINE: u8 = Mode::SunFine as u8;

impl Fsw {
    pub fn new() -> Fsw { Fsw::default() }

    pub fn init(&mut self, abi_version: u32, blob: &[u8], start_ns: u64) -> Result<(), InitError> {
        *self = Fsw::default();
        if abi_version != ABI_VERSION { return Err(InitError::Abi); }
        let p = Params::decode(blob).map_err(|_| InitError::Config)?;
        p.validate().map_err(InitError::Invalid)?;   // a value outside its rule (params.toml)
        for m in [p.start_mode].into_iter().chain((p.auto_next != MODE_NONE).then_some(p.auto_next)).chain(p.sched_mode[..p.n_sched as usize].iter().copied()) {
            if !feasible(&p, m) { return Err(InitError::Infeasible(m)); }
        }
        self.p = p;
        self.start_ns = start_ns; self.last_ns = start_ns;
        self.dt_ns = (p.dt*1e9 + 0.5) as i64; self.max_ns = (p.clock_step_max_s*1e9 + 0.5) as i64;
        self.mode = p.start_mode;
        self.t_st = -1e9; self.k_bref = -1; self.k_ctrl = -1; self.k_es = -1;
        self.n_mtq = ticks_of(p.mtq_period, p.dt); self.n_rcs = ticks_of(p.rcsd_period_s, p.dt); self.n_rw = ticks_of(p.rw_dt, p.dt);
        self.meas_i = (p.mtq_meas/p.dt + 0.5) as u64; self.meas_c = ceil_ticks(p.mtq_meas/p.dt - 1e-9);
        self.n_bref = ticks_of(BREF_REFRESH_S, p.dt); if (self.n_bref as f64)*p.dt < BREF_REFRESH_S - 1e-9 { self.n_bref += 1; }
        self.sigma = p.ss_sigma0;
        self.clean = true;
        self.gd = Guid {
            q_off: p.gd_q_off, roll_deg: p.gd_roll_deg, t0: p.gd_t0, t_slew: p.gd_T, axis: p.gd_axis,
            q_inertial: p.gd_q_inertial, sun_axis: p.sun_axis, roll_axis: p.roll_axis, sun_eci: env::sun_model(p.jd0), flip: false,
        };
        self.g_rw = gains(p.rw_law, &p.rw_Kp, &p.rw_Kd, &p.rw_Ki, &p.rw_Klqr, p.rw_lambda, p.rw_phi, &p.rw_Gs, p.rw_err_max, p.rw_int_max);
        let ml = if p.mtq_law == 1 { 1 } else if p.mtq_law == 2 { 2 } else { 0 };
        self.g_mtq = gains(ml, &p.mtq_Kp, &p.mtq_Kd, &p.mtq_Ki, &p.mtq_Klqr, p.mtq_lambda, p.mtq_phi, &p.mtq_Gs, p.mtq_err_max, p.mtq_int_max);
        let nr = p.nr as usize;
        for i in 0..nr {
            if p.rot_kind[i] == 0 {
                self.h_t_rot[i] = if p.h_bias < 0.25*p.rot_hmax[i] { p.h_bias } else { 0.25*p.rot_hmax[i] };
            } else if p.rot_kind[i] >= 2 {
                self.h_t_rot[i] = p.rot_h0[i];
            }
            if p.rot_gi[i] == 0 {
                for k in 0..3 {
                    self.cap[k] += fabs(p.rot_a0[i][k])*p.rot_tmax[i];
                    self.hcap[k] += fabs(p.rot_a0[i][k])*p.rot_hmax[i];
                    self.h_t[k] += p.rot_a0[i][k]*self.h_t_rot[i];
                }
            }
        }
        if p.ng > 0 {
            let mut h0: f64 = 0.0;
            for i in 0..nr { if p.rot_h0[i] > h0 { h0 = p.rot_h0[i]; } }
            for k in 0..3 { self.cap[k] += 2.0*h0*p.gim_rate_max; self.hcap[k] += 2.5*h0; }
        }
        self.dump_hi = p.rcs_dump_hi;
        self.dump_lo = p.rcs_dump_lo;
        if nr > 0 {
            let mut hmin = 1e300;
            for k in 0..3 { if self.hcap[k] < hmin { hmin = self.hcap[k]; } }
            if 0.5*hmin < self.dump_hi { self.dump_hi = 0.5*hmin; }
            if 0.15*hmin < self.dump_lo { self.dump_lo = 0.15*hmin; }
        }
        self.has_rcs_dump = p.nc > 0 && p.rcs_dump != 0;
        self.ready = true;
        Ok(())
    }

    /// The part of the state the step laws read and write, as the design's record.
    fn ctl_state(&self) -> CtlState {
        CtlState {
            q: self.k.q, w_est: self.w_est, q_ref: self.q_ref, w_ref: self.w_ref, i_q: self.i_q, tau_req: self.tau_req,
            mode: self.mode as i64, s_prop: self.s_prop.unwrap_or([0.0; 3]), s_prop_ok: self.s_prop.is_some(), cap: self.cap, hcap: self.hcap,
        }
    }

    fn set_ctl_state(&mut self, s: CtlState) {
        self.k.q = s.q; self.w_est = s.w_est; self.q_ref = s.q_ref; self.w_ref = s.w_ref; self.i_q = s.i_q; self.tau_req = s.tau_req;
        self.mode = s.mode as u8; self.s_prop = s.s_prop_ok.then_some(s.s_prop); self.cap = s.cap; self.hcap = s.hcap;
    }

    /// The parameters the step laws read, the magnetic gains (g_mtq) among them.
    fn ctl_params(&self) -> CtlParams {
        let (p, g) = (&self.p, &self.g_mtq);
        CtlParams {
            mtq_law: p.mtq_law as i64, mtq_eps: p.mtq_eps, mtq_k1: p.mtq_k1, mtq_k2: p.mtq_k2, mtq_k16: p.mtq_k16, mtq_lam16: p.mtq_lam16,
            sb_kp: p.sb_kp, sb_kd: p.sb_kd, sb_kroll: p.sb_kroll, sb_kdroll: p.sb_kdroll, sb_roll_gate: p.sb_roll_gate,
            sun_axis: p.sun_axis, roll_axis: p.roll_axis, mtq_pth: p.mtq_Pth, mtq_pw: p.mtq_Pw, mtq_period: p.mtq_period, j: p.J,
            capture_deg: p.capture_deg, capture_rate_deg_s: p.capture_rate_deg_s, sa_w_max_deg_s: p.sa_w_max_deg_s, sa_kd: p.sa_kd,
            g_law: g.law as i64, g_kp: g.kp, g_kd: g.kd, g_ki: g.ki, g_klqr: g.klqr, g_lambda: g.lambda, g_phi: g.phi, g_gs: g.gs,
            g_err_max: g.err_max, g_int_max: g.int_max,
        }
    }

    /// The magnetic pointing law the registry selected (mtq_law).
    /// Written from the design: steplaws::ctl_mtq (src/alg).
    fn mtq_law(&mut self) { self.set_ctl_state(laws::ctl_mtq(self.ctl_state(), self.ctl_params())); }

    /// The large-error capture of the fine states; whether it ran.
    /// Written from the design: steplaws::ctl_capture (src/alg).
    fn capture_law(&mut self, hdev: &V3) -> bool {
        let (s, on) = laws::ctl_capture(self.ctl_state(), self.ctl_params(), *hdev);
        self.set_ctl_state(s);
        on
    }

    /// The rotor Sun acquisition's rate loop.
    /// Written from the design: steplaws::ctl_sun_acq (src/alg).
    fn sun_acq_law(&mut self, hdev: &V3) { self.set_ctl_state(laws::ctl_sun_acq(self.ctl_state(), self.ctl_params(), *hdev)); }

    /// The rotor commands for a torque (fixed rotors still working, gimbals by SR steering).
    /// Written from the design: steplaws::alloc_rotors (src/alg).
    fn allocate(&self, tau_rot: &V3, a: &A38, cmd_r: &mut [f64; NR], cmd_g: &mut [f64; NG]) {
        let p = &self.p;
        (*cmd_r, *cmd_g) = laws::alloc_rotors(*tau_rot, *a, *cmd_r, *cmd_g, p.nr as i64, p.ng as i64, ints(&p.rot_gi), ints(&p.rot_kind),
                                              self.rot_failed, self.z.h, p.gim_axis, p.gim_rate_max, p.cmg_lam0, p.cmg_mu, p.cmg_k_null, p.rot_h0, p.rot_tmax, p.rot_hmax);
    }

    /// The rotor command outside the fine states.
    /// Written from the design: steplaws::alloc_idle (src/alg).
    fn idle_rotors(&self, cmd_r: &mut [f64; NR], zero_cmg: bool) {
        let p = &self.p;
        *cmd_r = laws::alloc_idle(*cmd_r, p.nr as i64, self.z.h, self.h_t_rot, ints(&p.rot_gi), ints(&p.rot_kind), zero_cmg);
    }

    /// One flight-software tick at now_ns (adcs_fsw_step).
    pub fn step<H: Hal>(&mut self, hal: &mut H, now_ns: u64) -> i32 {
        if !self.ready { return -1; }
        let p = self.p;
        let dt = p.dt;
        let nr = p.nr as usize;
        let mut z = self.z;
        self.drv.read(hal, &p, &mut z);
        // 0 the onboard clock (clocktime): the time since the blob's date is the clock's step, held when it goes back and refused when
        // it jumps past the bound (the first reading is the baseline, taken as it comes), then the fix's date when it holds one; the
        // schedule entries a restored date has passed are done
        let (adv, kind) = clocktime::clock_advance(now_ns.wrapping_sub(self.last_ns) as i64, self.dt_ns, if self.have_clk { self.max_ns } else { i64::MAX });
        self.last_ns = now_ns; self.have_clk = true;
        if kind == 1 { self.clk_held += 1; } else if kind == 2 { self.clk_refused += 1; }
        self.clk_ns += adv;
        let (t_new, adopted) = clocktime::clock_adopt(self.clk_ns, z.gps_t_ok, z.gps_jd, p.jd0);
        if adopted {
            let forward = t_new > self.clk_ns;
            self.clk_ns = t_new; self.clk_adopted += 1;
            if forward { self.sched_i = clocktime::clock_sched_skip(self.clk_ns as f64*1e-9, self.sched_i as i64, p.n_sched as i64, p.sched_t) as usize; }
        }
        self.t = self.clk_ns as f64*1e-9;
        self.jd = p.jd0 + self.t/86400.0;
        self.fdir_sensors(&mut z, dt);
        self.z = z;
        let eop = [self.p.eop_dut1, self.p.eop_xp, self.p.eop_yp];       // the Earth orientation the ground uplinked (TC 0x02), at this tick

        // 1 onboard orbit (02): nav's (navorbit::onboard_orbit, src/alg): the GNSS fix (a fix inside the Earth is none; one
        // in ECEF taken to J2000 at its epoch; a late one carried forward by its age), else two-body + J2 by velocity Verlet
        (self.r, self.v, self.have_r) = navorbit::onboard_orbit(self.r, self.v, self.have_r, z.gps_ok, z.r, z.v, p.gnss_ecef != 0,
                                                                p.gps_latency, self.jd, dt, p.mu, eop);

        // 2 estimation
        self.gd.sun_eci = env::sun_model(self.jd);
        if p.gd_yaw_flip != 0 && self.have_r { guid::yaw_flip(&mut self.gd, &self.r, &self.v, p.gd_flip_hyst); }
        let mi = self.tick % self.n_mtq;                       // the tick's place in the coil cycle: an integer, whatever the clock says
        let first = mi == 0;
        if first { self.mag_done = false; }
        if z.es_ok { self.es_n = z.nadir; self.k_es = self.tick as i64; }
        if first && self.have_r && (self.k_bref < 0 || self.tick as i64 - self.k_bref >= self.n_bref as i64) {
            if self.gh.is_none() || fabs(self.jd - self.gh_jd) > 1.0 { self.gh = Some(env::igrf_gh(env::decyear(self.jd))); self.gh_jd = self.jd; }
            let gh = self.gh.as_ref().unwrap();
            self.bref = Some(env::field_eci(&self.r, self.jd, &eop, gh, p.igrf_nmax as i32));
            self.k_bref = self.tick as i64;
        }
        let m = self.mode;
        if !(m == DETUMBLE || m == DETUMBLE_RCS || m == SPINUP || m == SUN_SPIN) {
            if !self.ad_ok {
                let (mut h, mut found) = (0usize, false);
                if p.has_st != 0 && z.st_ok {
                    // estimation::st_head (src/alg): the first configured head whose reading is plausible, and how many valid frames were not
                    let (hh, f, refused) = crate::alg::estimation::st_head(z.q_st, z.st_valid, p.n_heads as i64, p.st_norm_tol);
                    h = hh as usize; found = f; self.st_refused += refused as u32;
                }
                self.rej = [0.0; 4];
                if found {
                    // the aberration of starlight out of the tracker's attitude (estimation::st_corrected, E2, DR-nav-001)
                    let qa = crate::alg::estimation::st_corrected(z.q_st[h], p.st_bs[h], self.jd, self.have_r, self.v, p.aberration_source as i64);
                    let q0 = est::latency(&qa, &z.w, p.st_latency);
                    self.k = Mekf::new(&q0, 1e-3, 2e-4, p.gyro_arw, p.gyro_rrw);
                    self.ad_ok = true;
                    self.t_st = self.t;
                } else if z.sun_ok && z.mag_ok && self.clean && self.bref.is_some() {
                    // the Sun and the field far enough apart
                    if let Some(q0) = est::triad(&z.sun, &z.b, &self.gd.sun_eci, self.bref.as_ref().unwrap(), p.triad_sin_min) {
                        // the start's covariance is the geometry's (Shuster and Oh 1981): the Sun's noise and the field's, as the updates use them
                        let bn = norm3(&z.b);
                        let e = p.mekf_mag_err_T/(if bn > 1e-9 { bn } else { 1e-9 });
                        let pa = crate::alg::estimation::triad_cov(z.sun, z.b, p.mekf_sig_sun, sqrt(p.mekf_sig_mag*p.mekf_sig_mag + e*e));
                        self.k = Mekf::with_cov(&q0, &pa, 2e-4, p.gyro_arw, p.gyro_rrw);
                        self.ad_ok = true;
                    }
                }
            } else {
                self.k.predict(&z.w, dt, self.gyro_quiet);
                if p.has_st != 0 && z.st_ok {
                    for h in 0..p.n_heads as usize {
                        let plausible = crate::alg::estimation::st_plausible(z.q_st[h], z.st_valid[h], h as i64, p.n_heads as i64, p.st_norm_tol);
                        if z.st_valid[h] && !plausible { self.st_refused += 1; }     // counted, not taken
                        if plausible {                                              // a unit quaternion, or no reading
                            let wb = sub3(&z.w, &self.k.b);
                            let qa = crate::alg::estimation::st_corrected(z.q_st[h], p.st_bs[h], self.jd, self.have_r, self.v, p.aberration_source as i64);
                            let ql = est::latency(&qa, &wb, p.st_latency);
                            // S6 (DR-nav-002): gated on its own innovation (chi-square, 3 dof); mekf_rej_max refusals in a row start the filter again
                            if self.k.quat(&ql, p.st_noise_cross*p.mekf_meas_scale, p.st_noise_roll*p.mekf_meas_scale, &p.st_bs[h], p.mekf_gate_st) { self.rej[3] = 0.0; } else { self.rej[3] += 1.0; }
                        }
                    }
                    if p.mekf_rej_max > 0.0 && self.rej[3] >= p.mekf_rej_max { self.ad_ok = false; self.rej[3] = 0.0; self.reinits += 1; }
                    self.t_st = self.t;
                } else if p.has_st != 0 && crate::alg::estimation::st_coasting(self.t, self.t_st, p.st_coast_s, self.gyro_quiet) {
                    // short star-tracker outage: coast on the gyro (a quiet gyro ends it: estimation::st_coasting)
                } else {
                    // vector updates once per coil cycle; the field on the first clean tick of the cycle
                    let (mut tried, mut took) = (0.0, 0.0);
                    if z.sun_ok && first {
                        tried += 1.0;
                        if self.k.vector(&z.sun, &self.gd.sun_eci, p.mekf_sig_sun, p.mekf_gate) { took += 1.0; self.rej[0] = 0.0; } else { self.rej[0] += 1.0; }
                    }
                    if self.clean && !self.mag_done && z.mag_ok {
                        if let Some(br) = self.bref {
                            let bn = norm3(&z.b);
                            let e = p.mekf_mag_err_T/(if bn > 1e-9 { bn } else { 1e-9 });
                            self.mag_done = true; tried += 1.0;
                            if self.k.vector(&z.b, &br, sqrt(p.mekf_sig_mag*p.mekf_sig_mag + e*e), p.mekf_gate) { took += 1.0; self.rej[1] = 0.0; } else { self.rej[1] += 1.0; }
                        }
                    }
                    if first && self.have_r && self.k_es >= 0 && self.tick as i64 - self.k_es < self.n_mtq as i64 {
                        // latest Earth-sensor sample of the cycle
                        let sg = if p.es_noise > 1e-3 { p.es_noise } else { 1e-3 };
                        let esn = self.es_n;
                        tried += 1.0;
                        if self.k.vector(&esn, &scale3(&self.r, -1.0), 2.0*sg, p.mekf_gate) { took += 1.0; self.rej[2] = 0.0; } else { self.rej[2] += 1.0; }
                        self.k_es = -1;
                    }
                    // every update gated for mekf_rej_max in a row, or one sensor's alone (G1: each sensor counts its own rejections, and
                    // another sensor's accepted update does not reset them): the estimate has diverged, re-initialise
                    if tried > 0.0 { if took > 0.0 { self.n_rej = 0.0; } else { self.n_rej += tried; } }
                    if p.mekf_rej_max > 0.0 && (self.n_rej >= p.mekf_rej_max || self.rej.iter().any(|&r| r >= p.mekf_rej_max)) {
                        self.ad_ok = false; self.n_rej = 0.0; self.reinits += 1;
                    }
                }
            }
        }
        {
            let a = dt/(p.rate_lpf_s + dt);
            let wr = if self.ad_ok {
                // a quiet gyro gives no rate: the attitude's change does (estimation::att_rate), the loops need a damping term
                let w = match (self.gyro_quiet, self.q_prev) {
                    (true, Some(q0)) => crate::alg::estimation::att_rate(q0, self.k.q, dt),
                    _ => sub3(&z.w, &self.k.b),
                };
                self.q_prev = Some(self.k.q);
                w
            } else { self.q_prev = None; z.w };
            if p.rate_lpf_s <= 0.0 { self.w_est = wr; }
            else { for i in 0..3 { self.w_est[i] += a*(wr[i] - self.w_est[i]); } }
        }

        // 3 mode manager: commanded changes, safe mode, the transitions
        self.modes_schedule();
        self.fdir_safe();
        self.modes_step(&z, dt);

        // 4 guidance / control / commands
        let mut m_body = self.m_hold;
        let mut cmd_r = [0.0; NR];
        let mut cmd_g = [0.0; NG];
        let mut duty = [0.0; NC];
        match self.mode {
            DETUMBLE => {
                if mi <= self.meas_i {
                    m_body = [0.0; 3];
                    if first { self.bsum = [0.0; 3]; self.bsum_raw = [0.0; 3]; self.bn = 0; }
                    if z.mag_ok {
                        self.bsum = add3(&self.bsum, &unit(&z.b));
                        self.bsum_raw = add3(&self.bsum_raw, &z.b);
                        self.bn += 1;
                    }
                    // no field this cycle: no dipole, no rate across the gap
                    if mi == self.meas_i && self.bn == 0 { self.b1 = None; self.b1raw = None; self.wbd = None; }
                    else if mi == self.meas_i {
                        let b = unit(&scale3(&self.bsum, 1.0/self.bn as f64));
                        let mut law = p.bdot_law;
                        if law == 0 && (p.has_gyro == 0 || self.gyro_age > 0.0) { law = 1; }
                        if law == 0 {
                            let bd = scale3(&cross(&z.w, &b), -1.0);
                            m_body = ctl::bdot(&sub3(&b, &bd), &b, 1.0, norm3(&z.b), p.bdot_k, p.m_max);
                        } else if law == 1 {
                            if let Some(b1) = self.b1 { m_body = ctl::bdot(&b1, &b, p.mtq_period, norm3(&z.b), p.bdot_k, p.m_max); }
                        } else if law == 2 {
                            // bang-bang with a boundary layer (06_detumble_sunspin.md): full dipole
                            // outside it, BDOT_BL_GAIN x the B-dot gain inside it
                            let bl = p.m_max*norm3(&z.b)/(BDOT_BL_GAIN*p.bdot_k);
                            if let Some(b1) = self.b1 {
                                for i in 0..3 {
                                    let r = ((b[i] - b1[i])/p.mtq_period)/bl;
                                    m_body[i] = -p.m_max*(if r > 1.0 { 1.0 } else if r < -1.0 { -1.0 } else { r });
                                }
                            }
                        } else {
                            let bav = scale3(&self.bsum_raw, 1.0/self.bn as f64);
                            if let Some(b1r) = self.b1raw {
                                let mut bd = [0.0; 3];
                                for i in 0..3 { bd[i] = (bav[i] - b1r[i])/p.mtq_period; }
                                m_body = ctl::gen_bdot(&bav, &bd, &[0.0; 3], p.ss_k_l1);
                                let mut mx = maxabs3(&m_body);
                                if mx < 1e-30 { mx = 1e-30; }
                                m_body = scale3(&m_body, if p.m_max/mx < 1.0 { p.m_max/mx } else { 1.0 });
                            }
                            self.b1raw = Some(bav);
                        }
                        if !is_zero3(&m_body) { m_body = ctl::sat_dipole(&sub3(&m_body, &p.m_res_est), p.m_max); }
                        // the B-dot rate estimate of the cycle, the detumble exit's rate without a healthy gyro (DR-gdn-003: modes::bdot_rate)
                        self.wbd = self.b1.map(|b1| crate::alg::modes::bdot_rate(b, b1, p.mtq_period));
                        self.b1 = Some(b);
                    }
                }
                if nr > 0 { self.idle_rotors(&mut cmd_r, true); }
            }
            DETUMBLE_RCS => {
                let tc = p.rcsd_period_s;
                if p.nc > 0 && (self.rcs_left.is_none() || self.tick % self.n_rcs == 0) {
                    let mut left = [0.0; NC];
                    if norm3(&self.w_est) > p.rcsd_deadband_deg_s*D2R {
                        self.tau_req = mat3_vec(&p.J, &scale3(&self.w_est, -1.0/p.rcsd_T_damp_s));
                        let (dc, _) = alloc::rcs_duty(&self.tau_req, &p, tc);
                        for i in 0..NC { left[i] = dc[i]*tc; }
                    }
                    self.rcs_left = Some(left);
                }
                if p.nc > 0 {
                    let left = self.rcs_left.as_mut().unwrap();
                    for i in 0..NC {
                        duty[i] = left[i]/dt;
                        if duty[i] > 1.0 { duty[i] = 1.0; }
                        left[i] -= dt;
                        if left[i] < 0.0 { left[i] = 0.0; }
                    }
                }
                m_body = [0.0; 3];
                if nr > 0 { self.idle_rotors(&mut cmd_r, true); }
            }
            NADIR_MTQ | SUN_MTQ => {
                if first { m_body = [0.0; 3]; }
                else if mi == self.meas_i && self.ad_ok && self.have_r {
                    let rf = guid::guidance(guid::kind_of(self.mode), &self.r, &self.v, self.t, &self.gd);
                    self.q_ref = rf.q; self.w_ref = rf.w;
                    // hand-over (05_control.md): the rate error is damped first with the detumble gain (Avanzini & Giulietti 2012)
                    let qe = qmult(&qconj(&self.q_ref), &self.k.q);
                    let wr = mat3_vec(&dcm(&qe), &self.w_ref);
                    let we = sub3(&self.w_est, &wr);
                    let wen = norm3(&we);
                    if !self.ho && wen > p.ho_in_dps*D2R { self.ho = true; self.ho_t = 0.0; }
                    if self.ho {
                        if wen < p.ho_out_dps*D2R { self.ho_t += p.mtq_period; } else { self.ho_t = 0.0; }
                        if self.ho_t >= p.ho_hold_s { self.ho = false; }
                    }
                    let md = if self.ho {
                        self.tau_req = [0.0; 3];
                        scale3(&cross(&we, &unit(&z.b)), { let bn = norm3(&z.b); if bn > 1e-9 { p.bdot_k/bn } else { 0.0 } })
                    } else {
                        self.mtq_law();
                        if p.mtq_gg_ff & (if self.mode == SUN_MTQ { 1 } else { 2 }) != 0 {
                            let rb = mat3_vec(&dcm(&self.k.q), &self.r);
                            let rn = norm3(&rb);
                            let f = 3.0*p.mu/(rn*rn*rn*rn*rn);
                            let c = cross(&rb, &mat3_vec(&p.J, &rb));
                            for i in 0..3 { self.tau_req[i] -= f*c[i]; }
                        }
                        ctl::torque2dipole(&self.tau_req, &z.b, p.m_max)
                    };
                    m_body = ctl::sat_dipole(&sub3(&md, &p.m_res_est), p.m_max);
                } else if mi == self.meas_i && !self.ad_ok {
                    // no attitude: damp the rate (DR-fdir-002, G4: steplaws::damp_dipole)
                    m_body = ctl::sat_dipole(&sub3(&laws::damp_dipole(self.w_est, z.b, p.bdot_k), &p.m_res_est), p.m_max);
                } else if mi < self.meas_c { m_body = [0.0; 3]; }
            }
            NADIR_FINE | TARGET_FINE | SLEW_FINE | SUN_FINE | SUN_ACQ_ROTOR => {
                let acq = self.mode == SUN_ACQ_ROTOR;
                let damp = !acq && !self.ad_ok;       // no attitude: the rate is damped (G4)
                let ctl_ok = self.ad_ok || acq || damp;
                let a = alloc::rotor_axes(&p, &z.delta);
                let mut hdev = [0.0; 3];
                for i in 0..nr { hdev[0] += a[0][i]*z.h[i]; hdev[1] += a[1][i]*z.h[i]; hdev[2] += a[2][i]*z.h[i]; }
                self.fdir_rotors(&z, dt);
                // control law at the control rate
                if acq && (self.k_ctrl < 0 || self.tick as i64 - self.k_ctrl >= self.n_rw as i64) { self.sun_acq_law(&hdev); self.k_ctrl = self.tick as i64; }
                else if !acq && self.ad_ok && self.have_r && (self.k_ctrl < 0 || self.tick as i64 - self.k_ctrl >= self.n_rw as i64) {
                    let rf = guid::guidance(guid::kind_of(self.mode), &self.r, &self.v, self.t, &self.gd);
                    self.q_ref = rf.q; self.w_ref = rf.w;
                    self.capturing = self.capture_law(&hdev);
                    if self.capturing { self.i_q = [0.0; 3]; }
                    else {
                        self.tau_req = ctl::control_law(&self.k.q, &self.w_est, &self.q_ref, &self.w_ref, &mut self.i_q, p.rw_dt, &self.g_rw, &p.J, &hdev, &rf.wd);
                    }
                    self.k_ctrl = self.tick as i64;
                } else if damp && (self.k_ctrl < 0 || self.tick as i64 - self.k_ctrl >= self.n_rw as i64) {
                    self.tau_req = laws::damp_torque(self.g_rw.kd, self.w_est);      // DR-fdir-002, G4
                    self.i_q = [0.0; 3]; self.k_ctrl = self.tick as i64;
                }
                // momentum management
                let dh = sub3(&hdev, &self.h_t);
                if self.has_rcs_dump {
                    if norm3(&dh) > self.dump_hi { self.rcs_dumping = true; }
                    else if norm3(&dh) < self.dump_lo { self.rcs_dumping = false; }
                }
                if first { m_body = [0.0; 3]; }
                else if mi == self.meas_i {
                    let mut mm = [0.0; 3];
                    if !self.has_rcs_dump { mm = alloc::dump(&hdev, &self.h_t, &z.b, p.dump_k, p.m_max); }
                    if p.alloc == 1 && ctl_ok { mm = add3(&mm, &ctl::torque2dipole(&self.tau_req, &z.b, p.m_max)); }
                    if self.ad_ok {
                        let mut anyf = false;
                        let mut fx = [0usize; NR];
                        let mut nf = 0;
                        for i in 0..nr { if self.rot_failed[i] { anyf = true; } else if p.rot_gi[i] == 0 { fx[nf] = i; nf += 1; } }
                        if anyf {
                            let mut un = self.tau_req;
                            if nf > 0 {
                                let mut af = [[0.0; 8]; 3];
                                for i in 0..nf { for k in 0..3 { af[k][i] = a[k][fx[i]]; } }
                                let pi = pinv_rows(&af, nf);
                                let mut y = [0.0; 8];
                                for i in 0..nf { y[i] = pi[i][0]*self.tau_req[0] + pi[i][1]*self.tau_req[1] + pi[i][2]*self.tau_req[2]; }
                                for k in 0..3 { for i in 0..nf { un[k] -= af[k][i]*y[i]; } }
                            }
                            mm = add3(&mm, &ctl::torque2dipole(&un, &z.b, p.m_max));
                        }
                    }
                    m_body = ctl::sat_dipole(&sub3(&mm, &p.m_res_est), p.m_max);
                    self.b_dump = z.b;
                } else if mi < self.meas_c { m_body = [0.0; 3]; }
                // thrusters: assist and dumping
                let mut tau_rcs = [0.0; 3];
                if p.nc > 0 && ctl_ok {
                    let mut req = [0.0; 3];
                    if p.rcs_assist != 0 {
                        for i in 0..3 {
                            let ex = fabs(self.tau_req[i]) - p.rcs_assist_frac*self.cap[i];
                            req[i] = sign(self.tau_req[i])*(if ex > 0.0 { ex } else { 0.0 });
                            if fabs(hdev[i]) > p.rcs_assist_frac*self.hcap[i] && sign(-self.tau_req[i]) == sign(hdev[i]) { req[i] = self.tau_req[i]; }
                        }
                    }
                    if self.rcs_dumping { for i in 0..3 { req[i] -= p.rcs_dump_k*dh[i]; } }
                    let (d, t) = alloc::rcs_duty(&req, &p, dt);
                    duty = d;
                    tau_rcs = t;
                }
                // momentum devices deliver the rest (coil and thruster torques fed forward)
                let mut tau_coil = [0.0; 3];
                if !is_zero3(&m_body) { tau_coil = cross(&add3(&m_body, &p.m_res_est), &self.b_dump); }
                if ctl_ok && (self.have_r || acq || damp) && nr > 0 {
                    let mut tr = [0.0; 3];
                    for i in 0..3 { tr[i] = self.tau_req[i] - tau_coil[i] - tau_rcs[i]; }
                    self.allocate(&tr, &a, &mut cmd_r, &mut cmd_g);
                }
                let mut hp = [0.0; NR];
                hp[..nr].copy_from_slice(&z.h[..nr]);
                self.cmd_r_prev[..nr].copy_from_slice(&cmd_r[..nr]);
                if let Some(old) = self.h_prev { hp[nr..].copy_from_slice(&old[nr..]); }
                self.h_prev = Some(hp);
            }
            SPINUP | SUN_SPIN => {
                if mi <= self.meas_i {
                    m_body = [0.0; 3];
                    if first { self.bsum_raw = [0.0; 3]; self.bn = 0; }
                    if z.mag_ok { self.bsum_raw = add3(&self.bsum_raw, &z.b); self.bn += 1; }
                    if mi == self.meas_i && self.bn == 0 { self.b1raw = None; }
                    else if mi == self.meas_i {
                        let bav = scale3(&self.bsum_raw, 1.0/self.bn as f64);
                        let m0 = if self.mode == SPINUP {
                            let mut bd = [0.0; 3];
                            if let Some(b1r) = self.b1raw { for i in 0..3 { bd[i] = (bav[i] - b1r[i])/p.mtq_period; } }
                            ctl::gen_bdot(&bav, &bd, &[0.0, 0.0, self.sigma*p.ss_spin_dps*D2R], p.ss_k_l1)
                        } else {
                            let ecl = (!z.sun_ok && p.ss_eclipse == 1) || self.s_prop.is_none();
                            let s = self.s_prop.unwrap_or([0.0; 3]);
                            if p.ss_law == 1 {
                                ctl::sun_spin_deruiter(&bav, &self.w_est, &s, ecl, &p.J, p.ss_spin_dps, p.ss_dr_k, p.ss_dr_k1, p.ss_dr_k2)
                            } else {
                                ctl::sun_spin(&bav, &self.w_est, &s, ecl, &p.J, p.ss_spin_dps, p.ss_k1, p.ss_k2, p.ss_rz_floor)
                            }
                        };
                        // P8 Celani 2026: power face onto the Sun, no spin
                        let m0 = if p.ss_law == 2 {
                            let bs = dot(&bav, &bav);
                            match self.s_prop {
                                Some(sp) if bs >= 1e-18 => {
                                    let tau = ctl::mtq_boresight(&p.sun_axis, &unit(&sp), &self.w_est, p.sb_kp, p.sb_kd);
                                    let c = cross(&bav, &tau);
                                    [c[0]/bs, c[1]/bs, c[2]/bs]
                                }
                                _ => [0.0; 3],
                            }
                        } else { m0 };
                        self.b1raw = Some(bav);
                        if !is_zero3(&m0) { m_body = ctl::sat_dipole(&sub3(&m0, &p.m_res_est), p.m_max); }
                    }
                }
                if nr > 0 { self.idle_rotors(&mut cmd_r, false); }
            }
            _ => { m_body = [0.0; 3]; }     // no such state (refused at init and by command): coils off
        }
        if self.mag_seen && self.mag_age > MAG_HOLD_CYCLES*p.mtq_period { m_body = [0.0; 3]; }   // no field to act on
        self.m_hold = m_body;
        self.clean = is_zero3(&m_body);
        drv::write(hal, &p, &m_body, &cmd_r, &cmd_g, &duty);
        self.out_m = m_body;
        self.out_r = cmd_r;
        self.out_g = cmd_g;
        self.out_duty = duty;
        self.tick += 1;
        0
    }

    /// TC 0x01: set controller state (tc[1]).
    pub fn command(&mut self, tc: &[u8]) -> i32 {
        if !self.ready || tc.len() < 2 { return -1; }
        if tc[0] == 0x01 && tc[1] < MODE_COUNT { if !feasible(&self.p, tc[1]) { return -3; } self.enter(tc[1]); return 0; }
        // TC 0x02: the Earth orientation (UT1 - UTC [s], xp ["], yp ["]) of the onboard frame, three little-endian IEEE doubles after the
        // id; each inside the rule of its parameter in params.toml (Params::validate) or the whole command is refused (-4) and the
        // parameters stay as they were
        if tc[0] == 0x02 {
            if tc.len() < 1 + 3*8 { return -1; }
            let mut e = [0.0f64; 3];
            for i in 0..3 { let mut b = [0u8; 8]; b.copy_from_slice(&tc[1 + i*8..9 + i*8]); e[i] = f64::from_le_bytes(b); }
            let mut np = self.p;
            (np.eop_dut1, np.eop_xp, np.eop_yp) = (e[0], e[1], e[2]);
            if np.validate().is_err() { return -4; }
            self.p = np;
            return 0;
        }
        -2
    }

    pub fn peek(&self) -> Option<State> {
        if !self.ready { return None; }
        let q = self.k.q;
        let a = alloc::rotor_axes(&self.p, &self.z.delta);
        let mut h = [0.0f64; 3];
        for i in 0..self.p.nr as usize { h[0] += a[0][i]*self.z.h[i]; h[1] += a[1][i]*self.z.h[i]; h[2] += a[2][i]*self.z.h[i]; }
        let mut o = State { t_ns: (self.t*1e9 + 0.5) as u64, q_est: [q[3] as f32, q[0] as f32, q[1] as f32, q[2] as f32], ..State::default() };
        for i in 0..3 {
            o.w_est[i] = self.w_est[i] as f32; o.b_est[i] = self.k.b[i] as f32;
            o.m_cmd[i] = self.out_m[i] as f32; o.h_int[i] = h[i] as f32;
        }
        for i in 0..8 { o.u_cmd[i] = self.out_r[i] as f32; }
        o.mode = self.mode as u16;
        o.faults = self.faults;
        Some(o)
    }

    /// t, mode, ad_ok, q[4], b[3], w_est[3], q_ref[4], tau_req[3], m[3], cmd_r[8], cmd_g[4], duty[6], faults (= adcs_fsw_debug).
    pub fn debug(&self, out: &mut [f64]) -> usize {
        let mut v = [0.0f64; 48];
        let mut k = 0;
        let mut put = |x: f64| { v[k] = x; k += 1; };
        put(self.t); put(self.mode as f64); put(if self.ad_ok { 1.0 } else { 0.0 });
        for &x in &self.k.q { put(x); }
        for &x in &self.k.b { put(x); }
        for &x in &self.w_est { put(x); }
        for &x in &self.q_ref { put(x); }
        for &x in &self.tau_req { put(x); }
        for &x in &self.out_m { put(x); }
        for &x in &self.out_r { put(x); }
        for &x in &self.out_g { put(x); }
        for &x in &self.out_duty { put(x); }
        put(self.faults as f64);
        let n = out.len().min(k);
        out[..n].copy_from_slice(&v[..n]);
        k
    }

    pub fn mode(&self) -> u8 { self.mode }
    pub fn time(&self) -> f64 { self.t }
    /// The onboard clock's counts: steps held, steps refused, GNSS dates adopted.
    pub fn clock_counts(&self) -> (u32, u32, u32) { (self.clk_held, self.clk_refused, self.clk_adopted) }
    /// The estimator's counts: star-tracker readings refused as implausible, and re-starts of the filter after a sensor was rejected for good.
    pub fn est_counts(&self) -> (u32, u32) { (self.st_refused, self.reinits) }
}

/// The field model's refresh: at most once in this many seconds (a whole number of ticks, rounded up)
const BREF_REFRESH_S: f64 = 0.999;
/// A period in whole ticks (at least one): the rate groups count ticks, they do not compare times.
fn ticks_of(seconds: f64, dt: f64) -> u64 { let n = (seconds/dt + 0.5) as u64; if n < 1 { 1 } else { n } }
/// The smallest whole number of ticks not below x (0 for x <= 0).
fn ceil_ticks(x: f64) -> u64 { if x <= 0.0 { 0 } else { let n = x as u64; if (n as f64) < x { n + 1 } else { n } } }

/// The coils act on a held field for at most this many coil cycles (fdir.rs holds it).
const MAG_HOLD_CYCLES: f64 = 2.0;
/// Fault bits a sensor silent too long sets (fdir.rs); the mode manager reads them.
pub const FAULT_MAG_STALE: u16 = 1 << 8;
pub const FAULT_GYRO_STALE: u16 = 1 << 9;
/// A gyro quiet for fsw_param_gyro_stale_ticks ticks (bit 10; set and cleared by fdir_safe).
pub const FAULT_GYRO_QUIET: u16 = 1 << 10;
