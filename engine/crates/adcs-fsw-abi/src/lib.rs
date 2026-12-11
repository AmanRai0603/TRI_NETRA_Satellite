//! The flight-software boundary of the engine (spec §9.6).
//!
//! [`Bus`] is the emulated hardware: the device emulators put bytes on it
//! (I2C register blocks, the SPI gyro response, UART frames, CAN telemetry) and
//! the flight software's writes (PWM, CAN commands) land on it. It implements
//! the `adcs_fsw::Hal` trait for the Rust flight software and the extern "C"
//! `adcs_hal_*` symbols for the C flight software, so both builds read and
//! write exactly the same bytes.
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use adcs_fsw::hal::{CanFrame, Hal, Status};
use std::cell::Cell;
use std::collections::VecDeque;
use std::sync::{Mutex, MutexGuard};

pub use adcs_fsw::devices as proto;
pub mod link;

/// The emulated buses between the device emulators and the flight software.
#[derive(Default, Clone)]
pub struct Bus {
    pub now_ns: u64,
    pub mag: Option<[u8; 7]>,
    pub gyro: Option<[u8; 13]>,
    pub sun: Option<[u8; 7]>,
    pub es: Option<[u8; 7]>,
    pub uart: [VecDeque<u8>; 3],
    pub can_rx: VecDeque<CanFrame>,
    pub can_tx: Vec<CanFrame>,
    pub pwm: [i16; 8],
    pub tm: Vec<(u16, Vec<u8>)>,
    /// Bus faults of the rig on the output and CAN side (O11): the PWM writes and the CAN sends fail with Status::Bus (the word is
    /// not stored, not sent), and the CAN controller sees an error frame: nothing is received, a receive returns Status::Bus.
    pub pwm_fail: bool, pub can_tx_fail: bool, pub can_error: bool,
}

impl Bus {
    pub fn push_uart(&mut self, port: u8, b: &[u8]) { self.uart[port as usize].extend(b.iter().copied()); }
    pub fn push_can(&mut self, id: u32, data: [u8; 8]) { self.can_rx.push_back(CanFrame { id, extended: 0, dlc: 8, data }); }
}

impl Hal for Bus {
    fn time_ns(&mut self) -> u64 { self.now_ns }
    fn uart_read(&mut self, port: u8, buf: &mut [u8]) -> Result<usize, Status> {
        let q = self.uart.get_mut(port as usize).ok_or(Status::Arg)?;
        let n = q.len().min(buf.len());
        if n == 0 { return Err(Status::Timeout); }
        for (i, b) in q.drain(..n).enumerate() { buf[i] = b; }
        Ok(n)
    }
    fn uart_write(&mut self, _: u8, _: &[u8]) -> Status { Status::Ok }
    fn i2c_xfer(&mut self, bus: u8, addr: u8, _tx: &[u8], rx: &mut [u8]) -> Status {
        let src = match (bus, addr) {
            (proto::MAG_BUS, proto::MAG_ADDR) => self.mag,
            (proto::SUN_BUS, proto::SUN_ADDR) => self.sun,
            (proto::ES_BUS, proto::ES_ADDR) => self.es,
            _ => return Status::Arg,
        };
        match src {
            Some(s) => { let n = rx.len().min(7); rx[..n].copy_from_slice(&s[..n]); Status::Ok }
            None => Status::NoDev,
        }
    }
    fn spi_xfer(&mut self, bus: u8, cs: u8, _tx: &[u8], rx: &mut [u8]) -> Status {
        if bus != proto::GYRO_BUS || cs != proto::GYRO_CS { return Status::Arg; }
        match self.gyro { Some(g) => { let n = rx.len().min(13); rx[..n].copy_from_slice(&g[..n]); Status::Ok } None => Status::NoDev }
    }
    fn can_send(&mut self, _: u8, f: &CanFrame) -> Status { if self.can_tx_fail { return Status::Bus; } self.can_tx.push(*f); Status::Ok }
    fn can_recv(&mut self, _: u8) -> Result<CanFrame, Status> {
        if self.can_error { return Err(Status::Bus); }
        self.can_rx.pop_front().ok_or(Status::Timeout)
    }
    fn pwm_set(&mut self, ch: u8, d: i16) -> Status {
        if (ch as usize) >= 8 { return Status::Arg; }
        if self.pwm_fail { return Status::Bus; }
        self.pwm[ch as usize] = d; Status::Ok
    }
    fn tm_emit(&mut self, apid: u16, p: &[u8]) -> Status { self.tm.push((apid, p.to_vec())); Status::Ok }
}

// ---------------- extern "C" adcs_hal_* for the C flight software ----------------
thread_local! { static CUR: Cell<*mut Bus> = const { Cell::new(std::ptr::null_mut()) }; }

fn with_bus<R>(f: impl FnOnce(&mut Bus) -> R, dflt: R) -> R {
    let p = CUR.with(|c| c.get());
    if p.is_null() { dflt } else { f(unsafe { &mut *p }) }
}
fn code(s: Status) -> i32 { s as i32 }

#[no_mangle] pub extern "C" fn adcs_hal_time_ns() -> u64 { with_bus(|b| b.now_ns, 0) }
#[no_mangle] pub extern "C" fn adcs_hal_uart_write(_port: u8, _buf: *const u8, _len: usize) -> i32 { 0 }
#[no_mangle] pub unsafe extern "C" fn adcs_hal_uart_read(port: u8, buf: *mut u8, cap: usize, got: *mut usize) -> i32 {
    let s = std::slice::from_raw_parts_mut(buf, cap);
    let r = with_bus(|b| b.uart_read(port, s), Err(Status::NoDev));
    match r { Ok(n) => { *got = n; 0 } Err(e) => { *got = 0; code(e) } }
}
#[no_mangle] pub unsafe extern "C" fn adcs_hal_i2c_xfer(bus: u8, addr: u8, tx: *const u8, tx_len: usize, rx: *mut u8, rx_len: usize) -> i32 {
    let (t, r) = (std::slice::from_raw_parts(tx, tx_len), std::slice::from_raw_parts_mut(rx, rx_len));
    code(with_bus(|b| b.i2c_xfer(bus, addr, t, r), Status::NoDev))
}
#[no_mangle] pub unsafe extern "C" fn adcs_hal_spi_xfer(bus: u8, cs: u8, tx: *const u8, rx: *mut u8, len: usize) -> i32 {
    let (t, r) = (std::slice::from_raw_parts(tx, len), std::slice::from_raw_parts_mut(rx, len));
    code(with_bus(|b| b.spi_xfer(bus, cs, t, r), Status::NoDev))
}
#[no_mangle] pub unsafe extern "C" fn adcs_hal_can_send(port: u8, f: *const CanFrame) -> i32 { code(with_bus(|b| b.can_send(port, &*f), Status::NoDev)) }
#[no_mangle] pub unsafe extern "C" fn adcs_hal_can_recv(port: u8, f: *mut CanFrame) -> i32 {
    match with_bus(|b| b.can_recv(port), Err(Status::NoDev)) { Ok(x) => { *f = x; 0 } Err(e) => code(e) }
}
#[no_mangle] pub extern "C" fn adcs_hal_pwm_set(ch: u8, d: i16) -> i32 { code(with_bus(|b| b.pwm_set(ch, d), Status::NoDev)) }
#[no_mangle] pub extern "C" fn adcs_hal_gpio_write(_pin: u16, _l: u8) -> i32 { 0 }
#[no_mangle] pub unsafe extern "C" fn adcs_hal_gpio_read(_pin: u16, l: *mut u8) -> i32 { *l = 0; 0 }
#[no_mangle] pub unsafe extern "C" fn adcs_hal_adc_read(_ch: u8, raw: *mut u16) -> i32 { *raw = 0; 0 }
#[no_mangle] pub unsafe extern "C" fn adcs_hal_tm_emit(apid: u16, p: *const u8, n: usize) -> i32 {
    let s = std::slice::from_raw_parts(p, n);
    code(with_bus(|b| b.tm_emit(apid, s), Status::NoDev))
}

// ---------------- the C flight software ----------------
#[repr(C)]
struct CInit { abi_version: u32, config_blob: *const u8, config_len: usize, start_ns: u64 }

#[cfg(not(target_arch = "wasm32"))]
extern "C" {
    fn adcs_fsw_init(init: *const CInit) -> i32;
    fn adcs_fsw_step(now_ns: u64) -> i32;
    fn adcs_fsw_command(tc: *const u8, len: usize) -> i32;
    fn adcs_fsw_peek(out: *mut adcs_fsw::State) -> i32;
    fn adcs_fsw_build_id() -> *const std::os::raw::c_char;
    fn adcs_fsw_debug(out: *mut f64, n: i32) -> i32;
}

/// Built for WebAssembly (the page's engine, engine/crates/adcs-web; S8.14) the C flight software is not compiled in (build.rs):
/// a C instance is refused by name at init, so these are never called.
#[cfg(target_arch = "wasm32")]
#[allow(clippy::missing_safety_doc)]
mod c_absent {
    pub unsafe fn adcs_fsw_init(_: *const super::CInit) -> i32 { unreachable!("{}", super::C_NOT_IN_WASM) }
    pub unsafe fn adcs_fsw_step(_: u64) -> i32 { unreachable!("{}", super::C_NOT_IN_WASM) }
    pub unsafe fn adcs_fsw_command(_: *const u8, _: usize) -> i32 { unreachable!("{}", super::C_NOT_IN_WASM) }
    pub unsafe fn adcs_fsw_peek(_: *mut adcs_fsw::State) -> i32 { unreachable!("{}", super::C_NOT_IN_WASM) }
    pub unsafe fn adcs_fsw_build_id() -> *const std::os::raw::c_char { unreachable!("{}", super::C_NOT_IN_WASM) }
    pub unsafe fn adcs_fsw_debug(_: *mut f64, _: i32) -> i32 { unreachable!("{}", super::C_NOT_IN_WASM) }
}
#[cfg(target_arch = "wasm32")]
use c_absent::*;

/// Why the C flight software does not fly in the engine built for WebAssembly.
pub const C_NOT_IN_WASM: &str = "the C flight software is compiled C and is not in the engine built for WebAssembly: in a page only the Rust \
    flight software flies; fly the C one in the installed application (TRI-NETRA)";

/// The flight-software layer's error. `Refused`: the flight software, or this layer, will not take
/// what it was given (a configuration outside its rules, a mode the hardware cannot fly, an
/// unknown target). `Link`: talking to an OBC failed (gone, hung, a malformed reply).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FswError { Refused(String), Link(String) }

impl FswError {
    pub fn message(&self) -> &str { match self { FswError::Refused(m) | FswError::Link(m) => m } }
}
impl std::fmt::Display for FswError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result { f.write_str(self.message()) }
}
impl std::error::Error for FswError {}
/// A link failure described in text (link.rs builds its messages this way).
impl From<String> for FswError { fn from(s: String) -> Self { FswError::Link(s) } }
impl From<&str> for FswError { fn from(s: &str) -> Self { FswError::Link(s.to_string()) } }

/// Which flight software runs behind the bus.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Impl {
    /// the C flight software linked into the engine process
    C,
    /// the Rust flight software linked into the engine process
    Rust,
    /// a virtual or real OBC on adcs-link/1 (process, QEMU Cortex-M4, TCP)
    Obc(link::Target),
}

/// The repository root ($ADCS_REPO, else the ancestor of the working directory holding fsw/).
pub fn repo_root() -> std::path::PathBuf {
    if let Some(r) = std::env::var_os("ADCS_REPO").filter(|r| !r.is_empty()) { return r.into(); }
    let mut d = std::env::current_dir().unwrap_or_default();
    loop {
        if d.join("fsw/include/adcs_fsw.h").is_file() { return d; }
        if !d.pop() { return ".".into(); }
    }
}

impl Impl {
    /// Where soft OILS takes a step's execution time from: the QEMU plugin's exact instruction
    /// count, the host's clock (a process OBC), or nowhere (in-process builds).
    pub fn time_base(&self) -> &'static str {
        match self {
            Impl::Obc(link::Target::Spawn(c)) if c.first().map(|a| a.contains("qemu")).unwrap_or(false) =>
                if c.iter().any(|a| a == "-plugin") { "qemu insn_count plugin (exact guest instructions)" } else { "qemu without the instruction-count plugin" },
            Impl::Obc(link::Target::Spawn(_)) => "host clock of a process OBC",
            Impl::Obc(link::Target::Tcp(_)) => "the OBC's own counter (link timing trailer)",
            _ => "none (in-process)",
        }
    }

    /// Soft OILS on QEMU is judged on the plugin's instruction count. Without the plugin the
    /// time base would silently change (exec max 0.69 ms instead of 5.13 ms, still passing), so
    /// the run is refused, naming the missing file.
    pub fn require_insn_counter(&self) -> Result<(), FswError> {
        if self.time_base().starts_with("qemu without") {
            return Err(FswError::Refused(format!("soft OILS on QEMU needs the instruction-count plugin {}; it is missing: run `make -C fsw obc`",
                repo_root().join("fsw/build/insn_count.so").display())));
        }
        Ok(())
    }
}

impl std::str::FromStr for Impl {
    type Err = FswError;
    fn from_str(s: &str) -> Result<Impl, FswError> {
        let repo = repo_root();
        let fsw = |f: &str| repo.join("fsw/build").join(f).display().to_string();
        let plugin = repo.join("fsw/build/insn_count.so");
        let qemu = |elf: String| {
            // -icount shift=0: the virtual clock advances one nanosecond per instruction, so the
            // firmware's counter (the link's timing trailer) is exact and repeatable (adcs_link.h)
            let mut v: Vec<String> = vec!["qemu-system-arm".into(), "-M".into(), "mps2-an386".into(), "-cpu".into(), "cortex-m4".into(),
                "-icount".into(), "shift=0,sleep=off".into(),
                "-display".into(), "none".into(), "-monitor".into(), "none".into(), "-serial".into(), "stdio".into(), "-semihosting".into()];
            // soft OILS: the exact instruction count of every step (fsw/targets/qemu-mps2/insn_count.c);
            // {COUNTS} becomes a per-run file the link reads (link.rs)
            if plugin.is_file() { v.extend(["-plugin".into(), format!("{},out={{COUNTS}}", plugin.display())]); }
            v.extend(["-kernel".into(), elf]);
            v
        };
        match s {
            "c" | "C" => Ok(Impl::C),
            "rust" | "rs" | "Rust" => Ok(Impl::Rust),
            "obc-posix" => Ok(Impl::Obc(link::Target::Spawn(vec![fsw("obc_posix")]))),
            "obc-posix-rs" => Ok(Impl::Obc(link::Target::Spawn(vec![fsw("obc_posix_rs")]))),
            "qemu" => Ok(Impl::Obc(link::Target::Spawn(qemu(fsw("obc_qemu.elf"))))),
            "qemu-rs" => Ok(Impl::Obc(link::Target::Spawn(qemu(fsw("obc_qemu_rs.elf"))))),
            x if x.starts_with("spawn:") => Ok(Impl::Obc(link::Target::Spawn(x[6..].split_whitespace().map(String::from).collect()))),
            x if x.starts_with("tcp:") => Ok(Impl::Obc(link::Target::Tcp(x[4..].to_string()))),
            _ => Err(FswError::Refused(format!("unknown flight software '{s}' (c | rust | obc-posix | obc-posix-rs | qemu | qemu-rs | spawn:<cmd> | tcp:<host:port>)"))),
        }
    }
}

/// What adcs_fsw_init's refusal codes mean (adcs_fsw.c).
pub fn init_refusal(rc: i32) -> &'static str {
    match rc {
        -10 => "the ABI version differs",
        -11 => "the configuration blob does not decode (size or CRC)",
        -12 => "a parameter is outside its rule in fsw/params/params.toml",
        -13 => "a mode in the start, next or schedule needs hardware the configuration does not fit",
        _ => "an unknown refusal",
    }
}

/// One flight-software instance. The C build keeps its state in statics, so one
/// C instance exists per process at a time (a lock enforces it; spec §9.6).
pub enum Fsw {
    C(MutexGuard<'static, ()>),
    Rust(Box<adcs_fsw::Fsw>),
    Obc(Box<link::Link>),
}

static C_LOCK: Mutex<()> = Mutex::new(());

pub const DEBUG_LEN: usize = 42;

impl Fsw {
    pub fn init(which: Impl, blob: &[u8], start_ns: u64, bus: &mut Bus) -> Result<Fsw, FswError> {
        match which {
            Impl::C => {
                if cfg!(target_arch = "wasm32") { return Err(FswError::Refused(C_NOT_IN_WASM.into())); }
                let g = C_LOCK.lock().unwrap_or_else(|e| e.into_inner());
                let a = CInit { abi_version: adcs_fsw::ABI_VERSION, config_blob: blob.as_ptr(), config_len: blob.len(), start_ns };
                let rc = Self::with(bus, || unsafe { adcs_fsw_init(&a) });
                if rc != 0 { return Err(FswError::Refused(format!("adcs_fsw_init (C) refused the configuration: {rc} ({})", init_refusal(rc)))); }
                Ok(Fsw::C(g))
            }
            Impl::Rust => {
                let mut f = Box::new(adcs_fsw::Fsw::new());
                f.init(adcs_fsw::ABI_VERSION, blob, start_ns).map_err(|e| FswError::Refused(format!("adcs-fsw (Rust) refused the configuration: {e:?}")))?;
                Ok(Fsw::Rust(f))
            }
            Impl::Obc(t) => {
                let mut l = Box::new(link::Link::open(&t)?);
                let rc = l.config(blob, start_ns)?;
                if rc != 0 { return Err(FswError::Refused(format!("the OBC refused the configuration: {rc} ({})", init_refusal(rc)))); }
                Ok(Fsw::Obc(l))
            }
        }
    }
    /// A warm reset: the flight software's state is initialised again from the same blob, its start at `start_ns` of the clock it
    /// reads (which goes on). The same instance, so the C build keeps its one lock.
    pub fn reinit(&mut self, blob: &[u8], start_ns: u64, bus: &mut Bus) -> Result<(), FswError> {
        match self {
            Fsw::C(_) => {
                let a = CInit { abi_version: adcs_fsw::ABI_VERSION, config_blob: blob.as_ptr(), config_len: blob.len(), start_ns };
                let rc = Self::with(bus, || unsafe { adcs_fsw_init(&a) });
                if rc != 0 { return Err(FswError::Refused(format!("adcs_fsw_init (C) refused the configuration at the reset: {rc} ({})", init_refusal(rc)))); }
            }
            Fsw::Rust(f) => f.init(adcs_fsw::ABI_VERSION, blob, start_ns).map_err(|e| FswError::Refused(format!("adcs-fsw (Rust) refused the configuration at the reset: {e:?}")))?,
            Fsw::Obc(l) => {
                let rc = l.config(blob, start_ns)?;
                if rc != 0 { return Err(FswError::Refused(format!("the OBC refused the configuration at the reset: {rc} ({})", init_refusal(rc)))); }
            }
        }
        Ok(())
    }
    fn with<R>(bus: &mut Bus, f: impl FnOnce() -> R) -> R {
        CUR.with(|c| c.set(bus as *mut Bus));
        let r = f();
        CUR.with(|c| c.set(std::ptr::null_mut()));
        r
    }
    pub fn step(&mut self, bus: &mut Bus, now_ns: u64) -> i32 {
        match self {
            Fsw::C(_) => Self::with(bus, || unsafe { adcs_fsw_step(now_ns) }),
            Fsw::Rust(f) => f.step(bus, now_ns),
            Fsw::Obc(l) => l.tick(bus, now_ns).unwrap_or_else(|e| { l.error = Some(e.to_string()); -100 }),
        }
    }
    pub fn command(&mut self, tc: &[u8]) -> i32 {
        match self { Fsw::C(_) => unsafe { adcs_fsw_command(tc.as_ptr(), tc.len()) }, Fsw::Rust(f) => f.command(tc), Fsw::Obc(l) => l.command(tc).unwrap_or_else(|e| { l.error = Some(e.to_string()); -100 }) }
    }
    /// Why the OBC link failed, when a step or command returned -100 for it.
    pub fn link_error(&self) -> Option<&str> {
        match self { Fsw::Obc(l) => l.error.as_deref(), _ => None }
    }
    pub fn peek(&self) -> Option<adcs_fsw::State> {
        match self {
            Fsw::C(_) => { let mut s = adcs_fsw::State::default(); (unsafe { adcs_fsw_peek(&mut s) } == 0).then_some(s) }
            Fsw::Rust(f) => f.peek(),
            Fsw::Obc(l) => {
                // the faults and the attitude are what the debug vector carries (its last value is the fault word)
                let d = &l.debug;
                if d.len() < 7 { return None; }
                Some(adcs_fsw::State { mode: d[1] as u16, q_est: [d[6] as f32, d[3] as f32, d[4] as f32, d[5] as f32],
                    faults: d.get(DEBUG_LEN - 1).map(|x| *x as u16).unwrap_or(0), ..Default::default() })
            }
        }
    }
    /// t, mode, ad_ok, q[4], b[3], w_est[3], q_ref[4], tau_req[3], m[3], cmd_r[8], cmd_g[4], duty[6]
    pub fn debug(&self) -> [f64; DEBUG_LEN] {
        let mut v = [0.0; DEBUG_LEN];
        match self {
            Fsw::C(_) => { unsafe { adcs_fsw_debug(v.as_mut_ptr(), DEBUG_LEN as i32) }; }
            Fsw::Rust(f) => { f.debug(&mut v); }
            Fsw::Obc(l) => { for (i, x) in l.debug.iter().take(DEBUG_LEN).enumerate() { v[i] = *x; } }
        }
        v
    }
    /// The last step's execution on a virtual/real OBC: (seconds by its counter, exact instructions).
    pub fn obc_exec(&self) -> Option<(f64, Option<f64>)> {
        match self { Fsw::Obc(l) => l.exec(), _ => None }
    }
    pub fn build_id(&self) -> String {
        match self {
            Fsw::C(_) => unsafe { std::ffi::CStr::from_ptr(adcs_fsw_build_id()) }.to_string_lossy().into_owned(),
            Fsw::Rust(_) => adcs_fsw::BUILD_ID.to_string(),
            Fsw::Obc(l) => format!("{} via adcs-link/1", l.build_id),
        }
    }
}

#[cfg(test)]
mod time_base_tests {
    use super::*;

    #[test]
    fn oils_on_qemu_without_the_plugin_is_refused_by_name() {
        let bare = Impl::Obc(link::Target::Spawn(vec!["qemu-system-arm".into(), "-kernel".into(), "x.elf".into()]));
        let e = bare.require_insn_counter().unwrap_err().to_string();
        assert!(e.contains("insn_count.so"), "{e}");
        let with = Impl::Obc(link::Target::Spawn(vec!["qemu-system-arm".into(), "-plugin".into(), "p.so,out=f".into()]));
        assert!(with.require_insn_counter().is_ok());
        assert!(with.time_base().contains("insn_count"));
        assert!(Impl::Obc(link::Target::Spawn(vec!["fsw/build/obc_posix".into()])).require_insn_counter().is_ok());
    }
}
