//! whisper.cpp's graphics code asks "is this macOS new enough?" through a
//! helper in clang's own runtime, which Rust doesn't link by itself.

use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    let set = |k: &str| std::env::var(k).is_ok();
    if !set("CARGO_FEATURE_HEAR") || std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos") {
        return;
    }
    let out = Command::new("xcrun").args(["clang", "--print-resource-dir"]).output().expect("Xcode's command line tools are needed");
    let dir = String::from_utf8_lossy(&out.stdout).trim().to_string();
    println!("cargo:rustc-link-search=native={dir}/lib/darwin");
    println!("cargo:rustc-link-lib=static=clang_rt.osx");
}
