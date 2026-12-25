/// The size of the stack that the module has in its own memory, beside that of JavaScript. A source that is nested too deeply
/// has to run out of the stack of JavaScript first, which gives a `RangeError`.
const WASM_STACK: usize = 64 * 1024 * 1024;

fn main() {
    // The target is that of the crate, and not of this script
    if std::env::var("CARGO_CFG_TARGET_ARCH").as_deref() == Ok("wasm32") {
        println!("cargo::rustc-link-arg-cdylib=-zstack-size={WASM_STACK}");
        println!("cargo::rerun-if-changed=build.rs");
    } else {
        napi_build::setup();
    }
}
