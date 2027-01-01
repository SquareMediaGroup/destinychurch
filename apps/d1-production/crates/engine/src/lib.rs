//! D1 Production's engine. No window and no Tauri in here, so all of it can be
//! tested on its own.
//!
//! - `model`       what the booth shares: plan, clock, cues, messages
//! - `booth`       the rules: what Go, Undo, Back, Jump and the rest do
//! - `cues`        the standard cues each station starts with
//! - `churchsuite` reads the plan and the rota (read-only)
//! - `plan_link`   reads the plan from its public page, with no API
//! - `wire`        what computers and phones say to each other
//! - `node`        one computer: either it runs the clock, or it follows
//! - `desk`        what a computer's own window can ask its node for
//! - `gear`        which computer has which gear, and what Go sends to it
//! - `store`       saved copies on disk

pub mod booth;
pub mod churchsuite;
pub mod cues;
pub mod desk;
pub mod gear;
pub mod model;
pub mod node;
pub mod plan_link;
pub mod store;
pub mod wire;

pub fn now_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}
