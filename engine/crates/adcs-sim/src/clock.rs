//! The wall clock a run reads for its own timing (how long it took, its progress line, real-time pacing): the system's
//! monotonic clock; built for WebAssembly (the page's engine, S8.14), where wasm32-unknown-unknown has no clock, one that
//! reads zero (the page times the flight itself). Nothing a run computes reads it.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
#[cfg(not(target_arch = "wasm32"))]
pub use std::time::Instant;

#[cfg(target_arch = "wasm32")]
#[derive(Clone, Copy, Debug)]
pub struct Instant;

#[cfg(target_arch = "wasm32")]
impl Instant {
    pub fn now() -> Instant { Instant }
    pub fn elapsed(&self) -> std::time::Duration { std::time::Duration::ZERO }
}
