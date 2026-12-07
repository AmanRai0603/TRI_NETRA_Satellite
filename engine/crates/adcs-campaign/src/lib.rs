//! Monte Carlo and edge campaigns on the engine, without Python: the draws of every run (`draw`, the Python campaign's own
//! generator and order, so run k is the same run), the flights (in-process, on `jobs` workers), the store layout
//! (`<out>/<id>/run_NNNN`, run_0001 and every failing run kept, interp.csv in place of channels.csv) and the summary
//! (`summary.json`: statistics, per-run metrics and draws, the ECSS interpretations). A campaign's definition and its case and
//! scenario are read where the engine reads its inputs (the design database when `$TRINETRA_DESIGN` is set, else the data folder).
//! What is the design's is called, not repeated: the level and interpretation a requirement is read by, the metric windows and
//! statistics, the reliability a campaign shows, the realisable inertia, the Kp to ap table. The Python's own arithmetic that
//! its numbers rest on (random, sum, fmean, stdev, repr) is ported exactly in `pynum`.
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
pub mod claim;
pub mod draw;
pub mod interp;
pub mod pynum;
pub mod run;
pub mod stats;

pub use run::{campaign, list, Options};
