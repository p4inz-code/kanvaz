//! The logic of the Kanvaz setup window, with no window in it, so it can be tested
//! without a screen. The window itself is `main.rs` behind the `gui` feature.

pub mod args;
pub mod ipc;
pub mod payload;
pub mod progress;
pub mod safety;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
