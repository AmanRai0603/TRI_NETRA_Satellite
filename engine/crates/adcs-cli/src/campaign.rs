//! `adcs campaign`: Monte Carlo and edge campaigns (adcs-campaign).
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::cli::CampaignArgs;
use adcs_sim::Error;

pub fn main(a: &CampaignArgs) -> Result<(), Error> {
    // a design named by $TRINETRA_DESIGN that cannot be read is refused here, by name, before any input is looked for
    adcs_sim::source::current()?;
    let fsw = a.fsw.parse().map_err(|e: adcs_fsw_abi::FswError| Error::refused(e.to_string()))?;
    let failed = adcs_campaign::campaign(&adcs_campaign::Options {
        ids: a.ids.clone(), fsw_name: a.fsw.clone(), fsw, jobs: a.jobs.max(1), runs: a.runs, out: a.out.clone(), keep_runs: a.keep_runs,
        draws_only: a.draws_only, worker: None,
    })?;
    if failed > 0 { return Err(Error::run(format!("{failed} run(s) failed to fly"))); }
    Ok(())
}
