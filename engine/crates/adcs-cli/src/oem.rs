//! `adcs oem`: states written as a CCSDS 502.0-B-3 Orbit Ephemeris Message (adcs-pop's `oem`, DR-env-012).
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::cli::OemArgs;
use adcs_pop::oem::{self, OemMeta};
use adcs_sim::{fsio, Error};

pub fn main(a: &OemArgs) -> Result<(), Error> {
    if !a.states.is_file() { return Err(Error::refused(format!("{}: no such file", a.states.display()))); }
    let text = std::fs::read_to_string(&a.states).map_err(|e| Error::io(&a.states, e))?;
    let states = oem::parse_states_csv(&text).map_err(|e| Error::refused(format!("{}: {e}", a.states.display())))?;
    let meta = OemMeta {
        originator: a.originator.clone(), creation_date: a.creation_date.clone(), object_name: a.object_name.clone(),
        object_id: a.object_id.clone(), center_name: a.center.clone(), ref_frame: a.frame.clone(), time_system: a.time_system.clone(),
    };
    let msg = oem::write(&meta, &states).map_err(|e| Error::refused(e.to_string()))?;
    fsio::write(&a.out, msg.as_bytes())?;
    println!("{} ({} states, {} to {}, {})", a.out.display(), states.len(), states[0].epoch, states[states.len() - 1].epoch, meta.ref_frame);
    Ok(())
}
