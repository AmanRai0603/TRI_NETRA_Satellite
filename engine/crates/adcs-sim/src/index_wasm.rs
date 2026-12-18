//! The results index where there is no SQLite and no folder: the engine built for WebAssembly (the page's engine,
//! engine/crates/adcs-web; S8.14). A page keeps no store, so nothing is listed or indexed there; the same names as index.rs,
//! so the store compiles, and a query is refused by name. Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use crate::error::Error;
use serde_json::Value;
use std::path::Path;

pub const FILE: &str = ".adcs-index.sqlite";

/// One run as the index keeps it.
pub struct Row { pub folder: String, pub stamp: String, pub summary: Value, pub pinned: bool, pub thinned: bool }

pub struct Index;

impl Index {
    pub fn open(_: &Path) -> Index { Index }
    pub fn known(&self) -> std::collections::HashMap<String, (String, Value)> { Default::default() }
    pub fn sync(&mut self, _: &[Row]) -> Result<(), Error> { Err(Error::refused("the engine built for WebAssembly keeps no results index")) }
}

pub fn query(_: &Path, _: &str) -> Result<(Vec<String>, Vec<Vec<String>>), Error> {
    Err(Error::refused("the engine built for WebAssembly keeps no results index: query the store in the installed application"))
}
